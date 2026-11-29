// 블록 헌트: 숫자 격자에서 칸의 합이 목표 숫자가 되는 직사각형(2칸 이상)을 여러 명이 동시에 찾는 게임.
// 먼저 찾은 사람이 직사각형을 가져가고 칸 수만큼 점수. 틀리면 -1점.
import { randInt } from '../core/rng.js';

export const ROUND_TARGETS = [12, 16, 20];
export const WRONG_PENALTY = 1;
export const SOLUTION_RANGE = { min: 7, max: 16 };

/** 직사각형을 (r1<=r2, c1<=c2) 형태로 정규화 */
export function normRect({ r1, c1, r2, c2 }) {
  return { r1: Math.min(r1, r2), c1: Math.min(c1, c2), r2: Math.max(r1, r2), c2: Math.max(c1, c2) };
}

export const rectKey = (rc) => { const r = normRect(rc); return `${r.r1},${r.c1},${r.r2},${r.c2}`; };
export const rectArea = (rc) => { const r = normRect(rc); return (r.r2 - r.r1 + 1) * (r.c2 - r.c1 + 1); };

export function rectSum(board, rc) {
  const r = normRect(rc);
  let sum = 0;
  for (let i = r.r1; i <= r.r2; i++) for (let j = r.c1; j <= r.c2; j++) sum += board.grid[i * board.size + j];
  return sum;
}

/** 목표 합을 만드는 모든 직사각형 (2칸 이상). 2차원 누적합으로 O(n^4) */
export function findSolutions(board) {
  const { size: n, grid, target } = board;
  const P = Array.from({ length: n + 1 }, () => Array(n + 1).fill(0));
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) P[i + 1][j + 1] = grid[i * n + j] + P[i][j + 1] + P[i + 1][j] - P[i][j];
  const out = [];
  for (let r1 = 0; r1 < n; r1++) for (let r2 = r1; r2 < n; r2++) {
    for (let c1 = 0; c1 < n; c1++) for (let c2 = c1; c2 < n; c2++) {
      const area = (r2 - r1 + 1) * (c2 - c1 + 1);
      if (area < 2) continue;
      const sum = P[r2 + 1][c2 + 1] - P[r1][c2 + 1] - P[r2 + 1][c1] + P[r1][c1];
      if (sum === target) out.push({ r1, c1, r2, c2, area });
    }
  }
  return out;
}

/** 정답 개수가 적당한 판이 나올 때까지 무작위 생성 */
export function createBoard(rng, { size = 6, target = 15, range = SOLUTION_RANGE } = {}) {
  let best = null;
  for (let attempt = 0; attempt < 300; attempt++) {
    const board = { size, target, grid: Array.from({ length: size * size }, () => 1 + randInt(rng, 9)) };
    const count = findSolutions(board).length;
    if (count >= range.min && count <= range.max) return board;
    const dist = count < range.min ? range.min - count : count - range.max;
    if (!best || dist < best.dist) best = { board, dist };
  }
  return best.board;
}

export function createRound({ board, players }) {
  return {
    board,
    solutions: findSolutions(board),
    claims: [], // { key, rect, player, points }
    scores: Array(players).fill(0),
  };
}

export const isClaimed = (round, rc) => round.claims.some((c) => c.key === rectKey(rc));
export const remaining = (round) => round.solutions.filter((s) => !isClaimed(round, s));
export const isComplete = (round) => remaining(round).length === 0;

/**
 * 직사각형 신청. 반환 { round, result: 'ok' | 'taken' | 'wrong' | 'small', points }
 *  - small: 1칸 (규칙 위반이지만 감점 없음)
 *  - taken: 이미 누가 가져감 (감점 없음)
 *  - wrong: 합이 틀림 (-1점)
 */
export function claim(round, player, rc) {
  const rect = normRect(rc);
  if (rectArea(rect) < 2) return { round, result: 'small', points: 0 };
  if (isClaimed(round, rect)) return { round, result: 'taken', points: 0 };
  const scores = [...round.scores];
  if (rectSum(round.board, rect) !== round.board.target) {
    scores[player] -= WRONG_PENALTY;
    return { round: { ...round, scores }, result: 'wrong', points: -WRONG_PENALTY };
  }
  const points = rectArea(rect);
  scores[player] += points;
  return {
    round: { ...round, scores, claims: [...round.claims, { key: rectKey(rect), rect, player, points }] },
    result: 'ok',
    points,
  };
}

/** AI가 찾을 직사각형: 작은 것일수록 찾기 쉽다고 보고 가중치 부여 */
export function botPick(round, rng) {
  const left = remaining(round);
  if (!left.length) return null;
  const weights = left.map((s) => 1 / (s.area * s.area));
  let x = rng() * weights.reduce((a, b) => a + b, 0);
  for (let i = 0; i < left.length; i++) { x -= weights[i]; if (x <= 0) return left[i]; }
  return left[left.length - 1];
}

/** AI 한 명이 다음 발견까지 걸리는 시간(ms) */
export const BOT_SPEED = { easy: 9000, normal: 6000, hard: 3600 };
export function botDelay(level, rng) {
  return Math.round((BOT_SPEED[level] ?? 6000) * (0.6 + rng() * 0.8));
}

/** 최종 순위: 동점이면 무승부(null), 아니면 1등 인덱스 */
export function leader(scores) {
  const max = Math.max(...scores);
  const top = scores.map((s, i) => [s, i]).filter(([s]) => s === max);
  return top.length === 1 ? top[0][1] : null;
}
