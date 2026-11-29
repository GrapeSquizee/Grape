// 마지막 한 수: 여러 무더기에서 번갈아 돌을 가져가는 게임 (고전 님 Nim).
//  - normal: 마지막 돌을 가져가는 사람이 승리
//  - misere: 마지막 돌을 가져가는 사람이 패배
import { pick } from '../core/rng.js';

export function createNim({ piles = [3, 4, 5], misere = false } = {}) {
  return { piles: [...piles], misere, turn: 0, over: false, winner: null, history: [] };
}

export function isLegal(s, pile, count) {
  return !s.over && Number.isInteger(pile) && Number.isInteger(count)
    && pile >= 0 && pile < s.piles.length && count >= 1 && count <= s.piles[pile];
}

export function applyMove(s, pile, count) {
  if (!isLegal(s, pile, count)) throw new Error('둘 수 없는 수입니다.');
  const piles = s.piles.map((p, i) => (i === pile ? p - count : p));
  const mover = s.turn;
  const history = [...s.history, { player: mover, pile, count }];
  const over = piles.every((p) => p === 0);
  return {
    ...s, piles, history, over,
    turn: over ? s.turn : 1 - s.turn,
    winner: over ? (s.misere ? 1 - mover : mover) : null,
  };
}

export const nimSum = (piles) => piles.reduce((x, p) => x ^ p, 0);

/** 필승 수를 돌려준다. 지는 국면이면 null. */
export function optimalMove(piles, misere) {
  if (misere) {
    const big = piles.map((p, i) => [p, i]).filter(([p]) => p > 1);
    const ones = piles.filter((p) => p === 1).length;
    if (big.length === 0) {
      // 모두 1 이하: 1무더기가 짝수 개일 때 하나 가져가면 상대에게 홀수를 남겨 이긴다.
      return ones % 2 === 0 && ones > 0 ? { pile: piles.indexOf(1), count: 1 } : null;
    }
    if (big.length === 1) {
      // 큰 무더기를 0 또는 1로 줄여 상대에게 홀수 개의 1무더기를 남긴다.
      const [p, i] = big[0];
      return { pile: i, count: ones % 2 === 1 ? p : p - 1 };
    }
  }
  const x = nimSum(piles);
  if (x === 0) return null;
  for (let i = 0; i < piles.length; i++) {
    const target = piles[i] ^ x;
    if (target < piles[i]) return { pile: i, count: piles[i] - target };
  }
  return null;
}

export function legalMoves(piles) {
  const moves = [];
  piles.forEach((p, pile) => { for (let count = 1; count <= p; count++) moves.push({ pile, count }); });
  return moves;
}

const SKILL = { easy: 0.3, normal: 0.7, hard: 1 };

export function aiMove(s, level, rng) {
  if (rng() < (SKILL[level] ?? 0.7)) {
    const opt = optimalMove(s.piles, s.misere);
    if (opt) return opt;
    if (level === 'hard') {
      // 지는 국면: 가장 큰 무더기에서 1개만 가져가 시간을 벌고 실수를 기다린다.
      const max = Math.max(...s.piles);
      return { pile: s.piles.indexOf(max), count: 1 };
    }
  }
  return pick(rng, legalMoves(s.piles));
}
