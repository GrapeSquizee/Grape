import { test } from 'node:test';
import assert from 'node:assert/strict';
import { seeded } from '../js/core/rng.js';
import * as cb from '../js/logic/codebreaker.js';
import * as nim from '../js/logic/nim.js';
import * as bid from '../js/logic/bid.js';
import * as bx from '../js/logic/boxes.js';

// ---------- 숫자 탐정 ----------
test('codebreaker: 스트라이크/볼 계산', () => {
  assert.deepEqual(cb.score('1234', '1234'), { strike: 4, ball: 0 });
  assert.deepEqual(cb.score('1234', '4321'), { strike: 0, ball: 4 });
  assert.deepEqual(cb.score('1234', '1567'), { strike: 1, ball: 0 });
  assert.deepEqual(cb.score('1234', '5172'), { strike: 0, ball: 2 });
  assert.deepEqual(cb.score('1234', '5678'), { strike: 0, ball: 0 });
});

test('codebreaker: 입력 검증', () => {
  assert.equal(cb.validateCode('1234'), null);
  assert.ok(cb.validateCode('1123'));
  assert.ok(cb.validateCode('12a4'));
  assert.ok(cb.validateCode('123'));
  assert.equal(cb.validateCode('123', 3), null);
});

test('codebreaker: 후보 수', () => {
  assert.equal(cb.allCodes(4).length, 5040);
  assert.equal(cb.allCodes(3).length, 720);
});

test('codebreaker: 비밀 코드는 항상 유효', () => {
  const rng = seeded(7);
  for (let i = 0; i < 200; i++) assert.equal(cb.validateCode(cb.makeSecret(rng, 4), 4), null);
});

for (const level of ['normal', 'hard']) {
  test(`codebreaker: ${level} AI는 10턴 안에 항상 해결`, () => {
    const rng = seeded(level === 'hard' ? 11 : 3);
    let worst = 0;
    for (let i = 0; i < 40; i++) {
      const secret = cb.makeSecret(rng, 4);
      const ai = cb.createCodeAI({ level, length: 4, rng });
      let turns = 0;
      for (;;) {
        turns++;
        const g = ai.nextGuess();
        const r = cb.score(secret, g);
        if (r.strike === 4) break;
        ai.feedback(g, r);
        assert.ok(turns < 15, 'AI가 수렴하지 않음');
      }
      worst = Math.max(worst, turns);
    }
    assert.ok(worst <= 10, `최악 ${worst}턴`);
  });
}

test('codebreaker: 매치 — 같은 라운드에 둘 다 맞히면 무승부', () => {
  let m = cb.createMatch();
  m = cb.setSecret(m, 0, '1234');
  m = cb.setSecret(m, 1, '5678');
  m = cb.makeGuess(m, 0, '5678');
  assert.equal(m.over, false, '후공에게도 기회가 있어야 함');
  m = cb.makeGuess(m, 1, '1234');
  assert.equal(m.over, true);
  assert.equal(m.winner, null);
});

test('codebreaker: 매치 — 선공만 맞히면 선공 승', () => {
  let m = cb.createMatch();
  m = cb.setSecret(cb.setSecret(m, 0, '1234'), 1, '5678');
  m = cb.makeGuess(m, 0, '5678');
  m = cb.makeGuess(m, 1, '9012');
  assert.equal(m.winner, 0);
  assert.throws(() => cb.makeGuess(m, 0, '1111'));
});

test('codebreaker: 매치 — 턴 제한 도달 시 무승부, 차례 위반 거부', () => {
  let m = cb.createMatch({ maxTurns: 2 });
  m = cb.setSecret(cb.setSecret(m, 0, '1234'), 1, '5678');
  assert.throws(() => cb.makeGuess(m, 1, '1234'), /차례/);
  for (let i = 0; i < 2; i++) { m = cb.makeGuess(m, 0, '9012'); m = cb.makeGuess(m, 1, '9087'); }
  assert.equal(m.over, true);
  assert.equal(m.winner, null);
});

// ---------- 마지막 한 수 ----------
test('nim: 노멀 — 마지막 돌을 가져간 사람이 승리', () => {
  let s = nim.createNim({ piles: [1, 2] });
  s = nim.applyMove(s, 1, 2); // P0
  s = nim.applyMove(s, 0, 1); // P1 마지막
  assert.equal(s.over, true);
  assert.equal(s.winner, 1);
});

test('nim: 미제르 — 마지막 돌을 가져간 사람이 패배', () => {
  let s = nim.createNim({ piles: [1, 2], misere: true });
  s = nim.applyMove(s, 1, 2);
  s = nim.applyMove(s, 0, 1);
  assert.equal(s.winner, 0);
});

test('nim: 잘못된 수 거부', () => {
  const s = nim.createNim({ piles: [3] });
  assert.throws(() => nim.applyMove(s, 0, 4));
  assert.throws(() => nim.applyMove(s, 0, 0));
  assert.throws(() => nim.applyMove(s, 1, 1));
});

function nimSolve(piles, misere, memo = new Map()) {
  // 완전 탐색으로 "현재 차례가 이기는가" 계산 (검증용)
  const key = piles.join(',');
  if (memo.has(key)) return memo.get(key);
  let win = false;
  if (piles.every((p) => p === 0)) win = misere; // 상대가 마지막을 가져갔다
  else {
    for (const { pile, count } of nim.legalMoves(piles)) {
      const next = piles.map((p, i) => (i === pile ? p - count : p));
      if (!nimSolve(next, misere, memo)) { win = true; break; }
    }
  }
  memo.set(key, win);
  return win;
}

for (const misere of [false, true]) {
  test(`nim: optimalMove는 완전탐색과 일치 (${misere ? '미제르' : '노멀'})`, () => {
    const memo = new Map();
    for (let a = 0; a <= 4; a++) for (let b = 0; b <= 4; b++) for (let c = 0; c <= 5; c++) {
      const piles = [a, b, c];
      if (piles.every((p) => p === 0)) continue;
      const mv = nim.optimalMove(piles, misere);
      const winning = nimSolve(piles, misere, memo);
      assert.equal(mv !== null, winning, `국면 ${piles}`);
      if (mv) {
        const next = piles.map((p, i) => (i === mv.pile ? p - mv.count : p));
        assert.equal(nimSolve(next, misere, memo), false, `국면 ${piles}에서 ${JSON.stringify(mv)}는 필승 수가 아님`);
      }
    }
  });
}

test('nim: hard AI는 항상 합법적인 수를 둔다', () => {
  const rng = seeded(5);
  let s = nim.createNim({ piles: [1, 3, 5, 7], misere: true });
  while (!s.over) {
    const m = nim.aiMove(s, 'hard', rng);
    assert.ok(nim.isLegal(s, m.pile, m.count));
    s = nim.applyMove(s, m.pile, m.count);
  }
});

// ---------- 블라인드 경매 ----------
test('bid: 높은 카드가 상품을 가져가고, 동점은 이월', () => {
  const rng = seeded(1);
  let s = bid.createBid({ size: 3, rng });
  s.prizes = [2, 3, 1];
  s = bid.resolveRound(s, 3, 1);
  assert.deepEqual(s.scores, [2, 0]);
  s = bid.resolveRound(s, 2, 2); // 동점 → 3점 이월
  assert.deepEqual(s.pot, [3]);
  s = bid.resolveRound(s, 1, 3); // 이월 3 + 1
  assert.deepEqual(s.scores, [2, 4]);
  assert.equal(s.over, true);
  assert.equal(bid.finalWinner(s), 1);
});

test('bid: 마지막 라운드 동점이면 상품 소멸', () => {
  const rng = seeded(1);
  let s = bid.createBid({ size: 1, rng });
  s = bid.resolveRound(s, 1, 1);
  assert.deepEqual(s.scores, [0, 0]);
  assert.equal(s.history[0].discarded, true);
});

test('bid: 없는 카드 거부', () => {
  let s = bid.createBid({ size: 3, rng: seeded(2) });
  s = bid.resolveRound(s, 3, 3);
  assert.throws(() => bid.resolveRound(s, 3, 1));
});

test('bid: hard AI가 easy AI를 대체로 이긴다', () => {
  const rng = seeded(9);
  let hardWins = 0;
  let easyWins = 0;
  for (let g = 0; g < 300; g++) {
    let s = bid.createBid({ size: 9, rng });
    while (!s.over) s = bid.resolveRound(s, bid.aiBid(s, 0, 'hard', rng), bid.aiBid(s, 1, 'easy', rng));
    const w = bid.finalWinner(s);
    if (w === 0) hardWins++; else if (w === 1) easyWins++;
  }
  assert.ok(hardWins > easyWins * 1.5, `hard ${hardWins} vs easy ${easyWins}`);
});

// ---------- 선긋기 점령전 ----------
test('boxes: 상자를 완성하면 점수 + 한 번 더', () => {
  let s = bx.createBoxes({ rows: 1, cols: 1 });
  s = bx.applyMove(s, { t: 'h', r: 0, c: 0 }); // P0
  s = bx.applyMove(s, { t: 'h', r: 1, c: 0 }); // P1
  s = bx.applyMove(s, { t: 'v', r: 0, c: 0 }); // P0
  assert.equal(s.turn, 1);
  s = bx.applyMove(s, { t: 'v', r: 0, c: 1 }); // P1 완성
  assert.deepEqual(s.scores, [0, 1]);
  assert.equal(s.over, true);
  assert.equal(bx.winner(s), 1);
});

test('boxes: 한 선이 두 상자를 동시에 완성', () => {
  let s = bx.createBoxes({ rows: 1, cols: 2 });
  for (const e of bx.allEdges(s)) if (!(e.t === 'v' && e.c === 1)) s = bx.applyMove(s, e);
  const before = s.turn;
  s = bx.applyMove(s, { t: 'v', r: 0, c: 1 });
  assert.equal(s.scores[before], 2);
});

test('boxes: 이미 그은 선 거부, 변 개수', () => {
  const s = bx.applyMove(bx.createBoxes(), { t: 'h', r: 0, c: 0 });
  assert.throws(() => bx.applyMove(s, { t: 'h', r: 0, c: 0 }));
  assert.equal(bx.allEdges(bx.createBoxes({ rows: 3, cols: 3 })).length, 24);
});

test('boxes: hard AI가 easy AI를 대체로 이긴다', () => {
  const rng = seeded(4);
  let hard = 0;
  let easy = 0;
  for (let g = 0; g < 60; g++) {
    let s = bx.createBoxes({ rows: 3, cols: 3 });
    const levels = g % 2 ? ['hard', 'easy'] : ['easy', 'hard'];
    while (!s.over) s = bx.applyMove(s, bx.aiMove(s, levels[s.turn], rng));
    const w = bx.winner(s);
    if (w !== null) (levels[w] === 'hard' ? hard++ : easy++);
  }
  assert.ok(hard > easy * 2, `hard ${hard} vs easy ${easy}`);
});
