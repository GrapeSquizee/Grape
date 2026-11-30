import { test } from 'node:test';
import assert from 'node:assert/strict';
import { seeded } from '../js/core/rng.js';
import * as S from '../js/logic/stones.js';
import * as F from '../js/logic/flip.js';

const fixed = (over = {}) => ({ ...S.createStones({ players: 2, rng: seeded(1) }), ...over });

// ---------- 스톤 타워 ----------
test('stones: 시작 — 손패 3개씩, 주머니 24 − 6', () => {
  const s = S.createStones({ players: 3, rng: seeded(2) });
  assert.ok(s.hands.every((h) => h.length === S.HAND));
  assert.equal(s.bag.length, S.VALUES.length * S.COPIES - 9);
  assert.ok(s.limit >= 12 && s.limit <= 20);
});

test('stones: 한도 이하 → 탑에 쌓이고 손패 보충', () => {
  let s = fixed({ hands: [[3, 4, 5], [1, 1, 1]], bag: [8, 2], tower: [], limit: 15 });
  s = S.play(s, 1, seeded(1)); // 4
  assert.deepEqual(s.tower, [4]);
  assert.deepEqual(s.hands[0], [3, 5, 8]);
  assert.equal(s.turn, 1);
});

test('stones: 한도 초과 → 탑의 돌 개수만큼 벌점, 탑 초기화', () => {
  let s = fixed({ hands: [[9], [1]], bag: [], tower: [5, 4], limit: 15 });
  s = S.play(s, 0, seeded(1)); // 18 > 15
  assert.equal(s.penalties[0], 3);
  assert.deepEqual(s.tower, []);
  assert.equal(s.last.type, 'bust');
});

test('stones: 한도에 딱 → 퍼펙트 (벌점 −2)', () => {
  let s = fixed({ hands: [[6], [1]], bag: [], tower: [5, 4], limit: 15 });
  s = S.play(s, 0, seeded(1));
  assert.equal(s.penalties[0], -S.PERFECT_BONUS);
  assert.equal(s.perfects[0], 1);
  assert.equal(s.last.type, 'perfect');
});

test('stones: 손패가 바닥나면 종료, 벌점 최소가 승리', () => {
  let s = fixed({ hands: [[1], [2]], bag: [], tower: [], limit: 15, penalties: [3, 5] });
  s = S.play(s, 0, seeded(1));
  assert.equal(s.over, false);
  s = S.play(s, 0, seeded(1));
  assert.equal(s.over, true);
  assert.equal(S.winner(s), 0);
  assert.equal(S.winner({ ...s, penalties: [4, 4] }), null);
});

test('stones: AI — 퍼펙트 우선, 상대를 강제로 넘치게 만드는 수 선호(hard)', () => {
  const s = fixed({ hands: [[2, 5, 7], [6, 7, 8]], tower: [8], limit: 15, bag: [1] });
  assert.equal(s.hands[0][S.aiPick(s, 'normal', seeded(1))], 7, '퍼펙트');
  const s2 = fixed({ hands: [[1, 3, 9], [5, 6, 7]], tower: [8], limit: 15, bag: [1] });
  // 3을 두면 남은 칸 4 → 상대(5,6,7)는 반드시 넘침
  assert.equal(s2.hands[0][S.aiPick(s2, 'hard', seeded(1))], 3);
});

test('stones: AI끼리 끝까지 — 항상 종료, hard가 easy보다 벌점 적음', () => {
  const rng = seeded(5);
  let hardPen = 0;
  let easyPen = 0;
  for (let g = 0; g < 300; g++) {
    let s = S.createStones({ players: 2, rng });
    const lv = g % 2 ? ['hard', 'easy'] : ['easy', 'hard'];
    let guard = 0;
    while (!s.over && guard++ < 100) s = S.play(s, S.aiPick(s, lv[s.turn], rng), rng);
    assert.ok(s.over);
    s.penalties.forEach((p, i) => { if (lv[i] === 'hard') hardPen += p; else easyPen += p; });
  }
  assert.ok(hardPen < easyPen * 0.7, `hard ${hardPen} vs easy ${easyPen}`);
});

test('stones: 돌 교체 아이템', () => {
  const s = fixed({ hands: [[1, 2, 3], [4]], bag: [8, 7] });
  const n = S.swapStone(s, 0);
  assert.deepEqual(n.hands[0], [8, 2, 3]);
  assert.deepEqual(n.bag, [7, 1]);
  assert.throws(() => S.swapStone({ ...s, bag: [] }, 0));
});

// ---------- 플립 카운트 ----------
test('flip: 최소 뒤집기 분석은 완전 탐색과 일치', () => {
  const tiles = [{ front: 1, back: 5 }, { front: 2, back: 9 }, { front: 7, back: 3 }];
  const map = F.analyze(tiles);
  // 시작 합 10 (뒤집기 0), 5+2+7=14 (1), 1+9+7=17 (1), 1+2+3=6 (1), 5+9+3=17 (3) → 17 최소 1
  assert.equal(map.get(10).min, 0);
  assert.equal(map.get(14).min, 1);
  assert.equal(map.get(17).min, 1);
  assert.equal(map.get(17).ways.length, 1);
});

test('flip: 생성된 문제 — 최소 2~4, 정답 조합 검증', () => {
  const rng = seeded(3);
  for (let i = 0; i < 40; i++) {
    const p = F.createPuzzle(rng);
    assert.ok(p.min >= 2 && p.min <= 4);
    assert.ok(p.tiles.every((t) => t.front !== t.back));
    for (const mask of p.ways) assert.equal(F.judge(p, F.maskToSet(mask)), 'ok');
    // 더 적은 뒤집기로는 불가능
    for (let mask = 0; mask < 256; mask++) {
      const set = F.maskToSet(mask);
      if (set.size < p.min) assert.notEqual(F.sumWith(p.tiles, set), p.target);
    }
  }
});

test('flip: 판정 — 정답 / 최소 아님 / 오답', () => {
  const p = { tiles: [{ front: 1, back: 2 }, { front: 1, back: 2 }, { front: 1, back: 3 }], target: 5, min: 1, ways: [4] };
  assert.equal(F.judge(p, new Set([2])), 'ok'); // 1+1+3
  assert.equal(F.judge(p, new Set([0, 1])), 'notMin'); // 2+2+1=5: 합은 맞지만 2번 뒤집음
  assert.equal(F.judge(p, new Set([0])), 'wrong'); // 2+1+1=4
});

test('flip: 실마리는 최소 해에 속한 타일', () => {
  const rng = seeded(8);
  const p = F.createPuzzle(rng);
  const revealed = [];
  for (let i = 0; i < 8; i++) {
    const t = F.clueTile(p, revealed, rng);
    if (t === null) break;
    assert.ok(p.ways.some((m) => (m >> t) & 1));
    revealed.push(t);
  }
  assert.ok(revealed.length >= p.min);
});
