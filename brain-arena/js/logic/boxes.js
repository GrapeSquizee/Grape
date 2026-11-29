// 선긋기 점령전: 점과 점 사이에 번갈아 선을 긋고, 상자의 네 번째 변을 그으면 그 상자를 차지하고
// 한 번 더 둔다. 상자를 더 많이 차지한 쪽이 승리. (고전 Dots and Boxes)
import { pick } from '../core/rng.js';

// 변 표기: { t: 'h'|'v', r, c }
//  h: 가로선, r ∈ [0, rows], c ∈ [0, cols)
//  v: 세로선, r ∈ [0, rows), c ∈ [0, cols]

export function createBoxes({ rows = 3, cols = 3 } = {}) {
  return {
    rows, cols,
    h: Array((rows + 1) * cols).fill(false),
    v: Array(rows * (cols + 1)).fill(false),
    boxes: Array(rows * cols).fill(-1),
    turn: 0,
    scores: [0, 0],
    over: false,
    lastMove: null,
  };
}

const hIdx = (s, r, c) => r * s.cols + c;
const vIdx = (s, r, c) => r * (s.cols + 1) + c;

export function isDrawn(s, e) {
  return e.t === 'h' ? s.h[hIdx(s, e.r, e.c)] : s.v[vIdx(s, e.r, e.c)];
}

export function sides(s, br, bc) {
  return Number(s.h[hIdx(s, br, bc)]) + Number(s.h[hIdx(s, br + 1, bc)])
    + Number(s.v[vIdx(s, br, bc)]) + Number(s.v[vIdx(s, br, bc + 1)]);
}

export function adjacentBoxes(s, e) {
  const out = [];
  if (e.t === 'h') {
    if (e.r > 0) out.push([e.r - 1, e.c]);
    if (e.r < s.rows) out.push([e.r, e.c]);
  } else {
    if (e.c > 0) out.push([e.r, e.c - 1]);
    if (e.c < s.cols) out.push([e.r, e.c]);
  }
  return out;
}

export function allEdges(s) {
  const edges = [];
  for (let r = 0; r <= s.rows; r++) for (let c = 0; c < s.cols; c++) edges.push({ t: 'h', r, c });
  for (let r = 0; r < s.rows; r++) for (let c = 0; c <= s.cols; c++) edges.push({ t: 'v', r, c });
  return edges;
}

export const legalMoves = (s) => allEdges(s).filter((e) => !isDrawn(s, e));

export function applyMove(s, e) {
  if (s.over || isDrawn(s, e)) throw new Error('그을 수 없는 선입니다.');
  const n = { ...s, h: [...s.h], v: [...s.v], boxes: [...s.boxes], scores: [...s.scores], lastMove: e };
  if (e.t === 'h') n.h[hIdx(n, e.r, e.c)] = true; else n.v[vIdx(n, e.r, e.c)] = true;
  let gained = 0;
  for (const [br, bc] of adjacentBoxes(n, e)) {
    const i = br * n.cols + bc;
    if (n.boxes[i] === -1 && sides(n, br, bc) === 4) { n.boxes[i] = s.turn; gained++; }
  }
  n.scores[s.turn] += gained;
  n.over = n.boxes.every((b) => b !== -1);
  if (gained === 0) n.turn = 1 - s.turn;
  return n;
}

export function winner(s) {
  if (s.scores[0] === s.scores[1]) return null;
  return s.scores[0] > s.scores[1] ? 0 : 1;
}

const completes = (s, e) => adjacentBoxes(s, e).some(([r, c]) => sides(s, r, c) === 3);
const isSafe = (s, e) => adjacentBoxes(s, e).every(([r, c]) => sides(s, r, c) <= 1);

/** 이 수를 둔 뒤 상대가 연쇄로 가져갈 수 있는 상자 수 (탐욕적 시뮬레이션). */
export function giveaway(s, e) {
  let n = applyMove(s, e);
  if (n.turn === s.turn) return 0; // 상자를 먹었다면 내 차례가 이어진다
  const opp = n.turn;
  let taken = 0;
  while (!n.over && n.turn === opp) {
    const m = legalMoves(n).find((x) => completes(n, x));
    if (!m) break;
    const before = n.scores[opp];
    n = applyMove(n, m);
    taken += n.scores[opp] - before;
  }
  return taken;
}

/**
 * AI.
 *  - easy:   상자를 먹을 수 있으면 60% 확률로 먹고, 나머지는 무작위
 *  - normal: 먹을 수 있으면 먹고, 안전한 수(상대에게 상자를 주지 않는 수) 우선, 없으면 무작위
 *  - hard:   normal + 어쩔 수 없을 땐 상대에게 내주는 상자가 가장 적은 수 선택
 */
export function aiMove(s, level, rng) {
  const moves = legalMoves(s);
  const take = moves.filter((e) => completes(s, e));
  if (take.length && (level !== 'easy' || rng() < 0.6)) return pick(rng, take);
  if (level === 'easy') return pick(rng, moves);
  const safe = moves.filter((e) => isSafe(s, e));
  if (safe.length) return pick(rng, safe);
  if (level === 'normal') return pick(rng, moves);
  let best = [];
  let bestCost = Infinity;
  for (const e of moves) {
    const cost = giveaway(s, e);
    if (cost < bestCost) { bestCost = cost; best = [e]; } else if (cost === bestCost) best.push(e);
  }
  return pick(rng, best);
}

/** 아이템 '안전 표시등': 상대에게 상자를 내주지 않는 선 목록 */
export const safeMoves = (s) => legalMoves(s).filter((e) => isSafe(s, e));
