import { test } from 'node:test';
import assert from 'node:assert/strict';
import { seeded } from '../js/core/rng.js';
import * as B from '../js/logic/blocks.js';

const fixed = () => ({ size: 3, target: 10, grid: [
  1, 9, 2,
  3, 7, 5,
  4, 6, 8,
] });

test('blocks: 직사각형 합과 정규화 (역방향 드래그도 동일)', () => {
  const b = fixed();
  assert.equal(B.rectSum(b, { r1: 0, c1: 0, r2: 0, c2: 1 }), 10);
  assert.equal(B.rectSum(b, { r1: 0, c1: 1, r2: 0, c2: 0 }), 10);
  assert.equal(B.rectKey({ r1: 2, c1: 2, r2: 0, c2: 0 }), '0,0,2,2');
  assert.equal(B.rectArea({ r1: 0, c1: 0, r2: 1, c2: 2 }), 6);
});

test('blocks: 정답 탐색은 완전 탐색(브루트포스)과 일치', () => {
  const rng = seeded(3);
  for (let k = 0; k < 20; k++) {
    const b = B.createBoard(rng, { size: 5, target: 14 });
    const fast = new Set(B.findSolutions(b).map(B.rectKey));
    const brute = new Set();
    for (let r1 = 0; r1 < 5; r1++) for (let c1 = 0; c1 < 5; c1++) for (let r2 = r1; r2 < 5; r2++) for (let c2 = c1; c2 < 5; c2++) {
      const rc = { r1, c1, r2, c2 };
      if (B.rectArea(rc) >= 2 && B.rectSum(b, rc) === 14) brute.add(B.rectKey(rc));
    }
    assert.deepEqual([...fast].sort(), [...brute].sort());
  }
});

test('blocks: 1칸 직사각형은 정답이 아님', () => {
  const b = { size: 2, target: 5, grid: [5, 1, 1, 1] };
  assert.equal(B.findSolutions(b).length, 0);
  const r = B.claim(B.createRound({ board: b, players: 2 }), 0, { r1: 0, c1: 0, r2: 0, c2: 0 });
  assert.equal(r.result, 'small');
  assert.equal(r.round.scores[0], 0);
});

test('blocks: 신청 — 정답/중복/오답 처리', () => {
  let round = B.createRound({ board: fixed(), players: 3 });
  let r = B.claim(round, 1, { r1: 0, c1: 1, r2: 0, c2: 0 }); // 1+9
  assert.equal(r.result, 'ok'); assert.equal(r.points, 2);
  round = r.round;
  r = B.claim(round, 2, { r1: 0, c1: 0, r2: 0, c2: 1 });
  assert.equal(r.result, 'taken'); assert.deepEqual(r.round.scores, [0, 2, 0]);
  r = B.claim(round, 0, { r1: 2, c1: 1, r2: 2, c2: 2 }); // 6+8=14
  assert.equal(r.result, 'wrong'); assert.deepEqual(r.round.scores, [-1, 2, 0]);
});

test('blocks: 모두 찾으면 라운드 완료', () => {
  let round = B.createRound({ board: fixed(), players: 2 });
  for (const s of round.solutions) round = B.claim(round, 0, s).round;
  assert.ok(B.isComplete(round));
  assert.equal(round.scores[0], round.solutions.reduce((a, s) => a + s.area, 0));
});

test('blocks: 생성된 판은 정답 수가 적정 범위', () => {
  const rng = seeded(8);
  for (const target of B.ROUND_TARGETS) {
    for (let i = 0; i < 30; i++) {
      const n = B.findSolutions(B.createBoard(rng, { size: 6, target })).length;
      assert.ok(n >= B.SOLUTION_RANGE.min && n <= B.SOLUTION_RANGE.max, `target ${target}: ${n}개`);
    }
  }
});

test('blocks: AI는 남은 정답만 고르고, 다 찾으면 null', () => {
  const rng = seeded(2);
  let round = B.createRound({ board: B.createBoard(rng, { size: 6, target: 16 }), players: 2 });
  for (;;) {
    const p = B.botPick(round, rng);
    if (!p) break;
    assert.ok(!B.isClaimed(round, p));
    round = B.claim(round, 1, p).round;
  }
  assert.ok(B.isComplete(round));
});

test('blocks: AI 속도와 순위 판정', () => {
  const rng = seeded(1);
  const avg = (lv) => { let t = 0; for (let i = 0; i < 400; i++) t += B.botDelay(lv, rng); return t / 400; };
  assert.ok(avg('hard') < avg('normal') && avg('normal') < avg('easy'));
  assert.equal(B.leader([5, 9, 3]), 1);
  assert.equal(B.leader([9, 9, 3]), null);
});
