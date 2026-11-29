import { test } from 'node:test';
import assert from 'node:assert/strict';
import { seeded } from '../js/core/rng.js';
import * as P from '../js/logic/poker.js';
import * as R from '../js/logic/roulette.js';
import * as W from '../js/logic/walls.js';

// ---------- 너트 헌터: 족보 평가 ----------
const C = (s) => s.split(' ').map((t) => P.card(t.slice(0, -1), '♠♥♦♣'.indexOf(t.slice(-1))));
const name5 = (s) => P.handName(P.eval5(C(s)));

test('poker: 족보 판정', () => {
  assert.equal(name5('A♠ K♠ Q♠ J♠ 10♠'), '로열 스트레이트 플러시');
  assert.equal(name5('9♥ 8♥ 7♥ 6♥ 5♥'), '스트레이트 플러시');
  assert.equal(name5('9♥ 9♠ 9♦ 9♣ 5♥'), '포카드');
  assert.equal(name5('9♥ 9♠ 9♦ 5♣ 5♥'), '풀하우스');
  assert.equal(name5('2♦ 9♦ J♦ 4♦ K♦'), '플러시');
  assert.equal(name5('A♥ 2♠ 3♦ 4♣ 5♥'), '스트레이트');
  assert.equal(name5('7♥ 7♠ 7♦ K♣ 2♥'), '트리플');
  assert.equal(name5('7♥ 7♠ K♦ K♣ 2♥'), '투페어');
  assert.equal(name5('7♥ 7♠ A♦ K♣ 2♥'), '원페어');
  assert.equal(name5('7♥ 9♠ A♦ K♣ 2♥'), '하이카드');
});

test('poker: 같은 족보 내 비교 (키커, 휠 스트레이트, 풀하우스)', () => {
  const e = (s) => P.eval5(C(s));
  assert.ok(e('A♥ A♠ K♦ 9♣ 2♥') > e('A♦ A♣ Q♦ J♣ 10♥'), '키커');
  assert.ok(e('6♥ 5♠ 4♦ 3♣ 2♥') > e('5♥ 4♠ 3♦ 2♣ A♥'), '휠(A-5)은 가장 낮은 스트레이트');
  assert.ok(e('3♥ 3♠ 3♦ 2♣ 2♥') > e('2♦ 2♣ 2♠ A♣ A♥'), '풀하우스는 트리플 숫자 우선');
  assert.ok(e('K♥ K♠ 3♦ 3♣ 2♥') > e('Q♥ Q♠ J♦ J♣ A♥'), '투페어는 높은 페어 우선');
  assert.equal(e('A♥ K♥ Q♥ J♥ 9♥'), e('A♠ K♠ Q♠ J♠ 9♠'), '무늬는 순위에 영향 없음');
});

test('poker: 7장 중 최고 5장', () => {
  assert.equal(P.handName(P.eval7(C('2♥ 3♥ 4♥ 5♥ 9♠ 6♥ K♣'))), '스트레이트 플러시');
  assert.equal(P.handName(P.eval7(C('2♥ 2♠ 4♥ 4♠ 9♠ 9♦ K♣'))), '투페어');
});

test('poker: 알려진 보드의 너트', () => {
  // 보드 A♠ K♠ Q♠ 2♥ 7♦ → 너트는 J♠ 10♠ (로열)
  const all = P.rankAllHoles(C('A♠ K♠ Q♠ 2♥ 7♦'));
  assert.equal(P.handName(all[0].score), '로열 스트레이트 플러시');
  assert.deepEqual([...all[0].hole].sort((a, b) => a - b), C('10♠ J♠').sort((a, b) => a - b));
  assert.equal(all.length, 1081);
  // 보드 K♥ K♣ 7♦ 7♠ 2♣ (무지개, 페어 2개) → 너트는 K K로 만든 포카드
  const b2 = P.rankAllHoles(C('K♥ K♣ 7♦ 7♠ 2♣'));
  assert.equal(P.handName(b2[0].score), '포카드');
  assert.deepEqual(b2[0].hole.map(P.rankOf), [11, 11]);
});

test('poker: 생성된 문제 — 정답은 유일한 최고점, 오답은 모두 더 약함', () => {
  const rng = seeded(4);
  for (let i = 0; i < 25; i++) {
    const q = P.createQuestion(rng);
    assert.equal(q.options.length, 4);
    const scores = q.options.map((o) => P.eval7([...q.board, ...o.hole]));
    assert.equal(scores[q.answer], q.nutScore);
    scores.forEach((sc, k) => { if (k !== q.answer) assert.ok(sc < q.nutScore); });
    const used = new Set([...q.board, ...q.options.flatMap((o) => o.hole)]);
    assert.ok(q.options.every((o) => !o.hole.some((c) => q.board.includes(c))), '보기 카드는 보드와 겹치지 않음');
    assert.ok(used.size >= 5 + 2);
  }
});

test('poker: 자세한 족보 설명', () => {
  const d = (x) => P.describe(P.eval5(C(x)));
  assert.equal(d('A♦ Q♦ 9♦ 4♦ 2♦'), '플러시 (A·Q 하이)');
  assert.equal(d('K♥ K♠ K♦ 7♣ 7♥'), '풀하우스 (K 풀 7)');
  assert.equal(d('5♥ 4♠ 3♦ 2♣ A♥'), '스트레이트 (5 하이)');
  assert.equal(d('9♥ 9♠ 9♦ 9♣ 5♥'), '포카드 (9)');
  assert.equal(d('A♠ K♠ Q♠ J♠ 10♠'), '로열 스트레이트 플러시');
});

test('poker: 보기에는 다른 족보가 섞인다 (모두 같은 족보만 나오지 않음)', () => {
  const rng = seeded(11);
  let mixed = 0;
  for (let i = 0; i < 40; i++) {
    const q = P.createQuestion(rng);
    const cats = new Set(q.options.map((o) => P.categoryOf(o.score)));
    if (cats.size >= 2) mixed++;
    assert.equal(new Set(q.options.map((o) => o.score)).size, 4, '보기 점수는 모두 다름');
  }
  assert.ok(mixed >= 38, `족보가 섞인 문제 ${mixed}/40`);
});

test('poker: AI 정확도 차이와 오답 제거 아이템', () => {
  const rng = seeded(7);
  const q = P.createQuestion(rng);
  const acc = (lv) => { let ok = 0; for (let i = 0; i < 500; i++) ok += P.botAnswer(q, lv, rng).choice === q.answer ? 1 : 0; return ok / 500; };
  assert.ok(acc('hard') > acc('normal') && acc('normal') > acc('easy'));
  const removed = [];
  for (let i = 0; i < 3; i++) { const x = P.eliminateOne(q, removed, rng); assert.notEqual(x, q.answer); removed.push(x); }
  assert.equal(P.eliminateOne(q, removed, rng), null);
  assert.deepEqual([0, 1, 2, 5].map(P.pointsFor), [3, 2, 1, 1]);
});

// ---------- 룰렛 챔버 ----------
test('roulette: 위험이 클수록 보상이 크다', () => {
  assert.deepEqual([6, 5, 4, 3, 2].map(R.pullReward), [1, 2, 3, 4, 5]);
});

test('roulette: 당기기·멈추기로 점수 확정', () => {
  let s = R.createRoulette({ players: 2, rng: seeded(1) });
  s = { ...s, bomb: 5 };
  assert.throws(() => R.stop(s), /최소/);
  s = R.pull(s, seeded(2)); s = R.pull(s, seeded(2));
  assert.equal(s.bank, 1 + 2);
  s = R.stop(s);
  assert.equal(s.players[0].score, 3);
  assert.equal(s.turn, 1);
  assert.equal(s.pos, 2, '실린더 위치는 다음 사람에게 이어짐');
});

test('roulette: 꽝 → 쌓은 점수·목숨 잃고 재장전, 보험은 목숨 보호', () => {
  let s = { ...R.createRoulette({ players: 2, rng: seeded(1) }), bomb: 1 };
  s = R.pull(s, seeded(3));
  s = R.pull(s, seeded(3)); // 꽝
  assert.equal(s.players[0].lives, R.START_LIVES - 1);
  assert.equal(s.players[0].score, 0);
  assert.equal(s.pos, 0);
  assert.equal(s.turn, 1);
  assert.equal(s.last.type, 'bang');
  s = R.insure({ ...s, bomb: 0 });
  s = R.pull(s, seeded(3));
  assert.equal(s.players[1].lives, R.START_LIVES, '보험');
});

test('roulette: 목숨이 모두 사라지면 탈락, 1명 남으면 종료', () => {
  let s = { ...R.createRoulette({ players: 2, rng: seeded(1) }), bomb: 0 };
  s = R.pull(s, seeded(1));
  s = R.skip(s); // P1 패스
  s = { ...s, bomb: 0, pos: 0 };
  s = R.pull(s, seeded(1)); // P0 두 번째 꽝
  assert.equal(s.players[0].alive, false);
  assert.equal(s.over, true);
  assert.equal(R.winner(s), 1);
});

test('roulette: 패스 규칙과 턴 제한', () => {
  let s = R.createRoulette({ players: 2, rng: seeded(5) });
  s = R.skip(s);
  assert.throws(() => R.skip({ ...s, turn: 0 }), /패스/);
  // AI끼리 끝까지 — 항상 종료되고 규칙 위반 없음
  const rng = seeded(9);
  for (let g = 0; g < 200; g++) {
    let t = R.createRoulette({ players: 3, rng });
    let guard = 0;
    while (!t.over && guard++ < 500) {
      const d = R.aiDecide(t, ['easy', 'normal', 'hard'][t.turn], rng);
      if (d === 'skip' && R.canSkip(t)) t = R.skip(t);
      else if (d === 'stop' && R.canStop(t)) t = R.stop(t);
      else t = R.pull(t, rng);
    }
    assert.ok(t.over, '게임이 끝나야 함');
    assert.ok(t.players.every((p) => p.turns <= R.MAX_ROUNDS + 1));
  }
});

test('roulette: hard AI는 확정 꽝이면 패스, 남은 칸 1이면 멈춤', () => {
  const s = { ...R.createRoulette({ players: 2, rng: seeded(1) }), pos: 5 };
  assert.equal(R.aiDecide(s, 'hard', seeded(1)), 'skip');
  assert.equal(R.aiDecide({ ...s, pulls: 1, bank: 9 }, 'hard', seeded(1)), 'stop');
});

// ---------- 성벽 전쟁 ----------
test('walls: 퀸 이동과 막힘', () => {
  const s = W.createWalls();
  const from = s.pieces[0][0]; // (6,2)
  const t = W.queenTargets(s, from);
  assert.ok(t.includes(0 * 7 + 2) === false, '위쪽 끝은 상대 말에 막힘');
  assert.ok(t.includes(1 * 7 + 2), '상대 말 바로 앞까지');
  assert.ok(t.includes(6 * 7 + 3), '오른쪽 칸');
  assert.ok(!t.includes(6 * 7 + 4), '자기 다른 말 칸은 불가');
});

test('walls: 이동 후 벽 — 출발 칸에는 항상 벽을 세울 수 있음', () => {
  let s = W.createWalls();
  const from = s.pieces[0][0];
  s = W.move(s, 0, 3 * 7 + 2);
  assert.equal(s.phase, 'wall');
  assert.ok(W.queenTargets(s, s.moved).includes(from));
  assert.throws(() => W.placeWall(s, 0), /벽/);
  s = W.placeWall(s, from);
  assert.equal(s.turn, 1);
  assert.ok(s.walls[from]);
});

test('walls: 갈라지면 영역으로 승부', () => {
  let s = W.createWalls();
  // 3행 전체를 벽으로 막아 위·아래를 분리
  const walls = [...s.walls];
  for (let c = 0; c < 7; c++) walls[3 * 7 + c] = true;
  s = { ...s, walls };
  const t = W.territory(s);
  assert.deepEqual(t, [19, 19]);
  walls[4 * 7 + 0] = true;
  assert.deepEqual(W.territory({ ...s, walls }), [18, 19]);
});

test('walls: 움직일 수 없으면 패배', () => {
  let s = W.createWalls({ size: 3 });
  // 3x3: P0 (2,0),(2,2) / P1 (0,0),(0,2)
  s = { ...s, pieces: [[6], [0]], walls: [false, true, false, true, true, false, false, false, false] };
  // P0 (2,0) 차례에 벽 세워 P1(0,0)을 가둔다: 이동 (2,0)->(2,1), 벽 (1,? ) 등
  const turns = W.allTurns(s);
  const kill = turns.find((t) => { const n = W.applyTurn(s, t); return n.over && n.winner === 0; });
  assert.ok(kill, '가두는 수가 존재');
  const n = W.applyTurn(s, kill);
  assert.ok(['stuck', 'territory'].includes(n.reason));
});

test('walls: AI는 항상 합법수, hard가 easy를 대체로 이김', () => {
  const rng = seeded(3);
  let hard = 0;
  let easy = 0;
  for (let g = 0; g < 16; g++) {
    let s = W.createWalls();
    const lv = g % 2 ? ['hard', 'easy'] : ['easy', 'hard'];
    let guard = 0;
    while (!s.over && guard++ < 60) {
      const t = W.aiTurn(s, lv[s.turn], rng);
      assert.ok(W.allTurns(s).some((x) => x.pieceIdx === t.pieceIdx && x.to === t.to && x.wall === t.wall));
      s = W.applyTurn(s, t);
    }
    assert.ok(s.over);
    if (s.winner !== null) (lv[s.winner] === 'hard' ? hard++ : easy++);
  }
  assert.ok(hard >= easy * 3, `hard ${hard} vs easy ${easy}`);
});
