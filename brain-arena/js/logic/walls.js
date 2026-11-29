// 성벽 전쟁: 고전 추상 게임 '아마존'을 7×7, 말 2개로 축소한 규칙.
//  1) 내 말 하나를 퀸처럼(가로·세로·대각선으로 막힘 없이 원하는 만큼) 움직인다.
//  2) 움직인 말의 새 위치에서 퀸처럼 닿는 빈칸 하나에 벽을 세운다.
//  - 자기 차례에 움직일 수 있는 말이 없으면 패배.
//  - 양쪽 말이 벽으로 완전히 갈라지면, 각자 차지한 빈 칸 수로 승부.
import { pick } from '../core/rng.js';

export const SIZE = 7;
const DIRS = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];

export function createWalls({ size = SIZE } = {}) {
  const at = (r, c) => r * size + c;
  return {
    size,
    walls: Array(size * size).fill(false),
    pieces: [[at(size - 1, 2), at(size - 1, size - 3)], [at(0, 2), at(0, size - 3)]],
    turn: 0,
    phase: 'move', // 'move' | 'wall'
    moved: null, // 벽 단계에서 방금 움직인 말의 위치
    over: false,
    winner: null,
    reason: null, // 'stuck' | 'territory'
    territory: null,
    lastWall: null,
    lastMove: null,
  };
}

const occupied = (s, idx) => s.walls[idx] || s.pieces[0].includes(idx) || s.pieces[1].includes(idx);

/** from에서 퀸처럼 닿는 빈칸 */
export function queenTargets(s, from) {
  const n = s.size;
  const r0 = Math.floor(from / n);
  const c0 = from % n;
  const out = [];
  for (const [dr, dc] of DIRS) {
    let r = r0 + dr;
    let c = c0 + dc;
    while (r >= 0 && r < n && c >= 0 && c < n && !occupied(s, r * n + c)) {
      out.push(r * n + c);
      r += dr; c += dc;
    }
  }
  return out;
}

export const canMove = (s, player) => s.pieces[player].some((p) => queenTargets(s, p).length > 0);

export function move(s, pieceIdx, to) {
  if (s.over || s.phase !== 'move') throw new Error('지금은 말을 움직일 수 없습니다.');
  const from = s.pieces[s.turn][pieceIdx];
  if (from === undefined || !queenTargets(s, from).includes(to)) throw new Error('갈 수 없는 칸입니다.');
  const pieces = s.pieces.map((ps, p) => (p === s.turn ? ps.map((x, i) => (i === pieceIdx ? to : x)) : ps));
  return { ...s, pieces, phase: 'wall', moved: to, lastMove: { from, to } };
}

export function placeWall(s, at) {
  if (s.over || s.phase !== 'wall') throw new Error('지금은 벽을 세울 수 없습니다.');
  if (!queenTargets(s, s.moved).includes(at)) throw new Error('벽을 세울 수 없는 칸입니다.');
  const walls = [...s.walls];
  walls[at] = true;
  const next = { ...s, walls, phase: 'move', moved: null, turn: 1 - s.turn, lastWall: at };
  return checkEnd(next);
}

/** 빈칸·말이 있는 칸을 8방향으로 연결한 영역들 */
export function regions(s) {
  const n = s.size;
  const seen = Array(n * n).fill(false);
  const out = [];
  for (let i = 0; i < n * n; i++) {
    if (s.walls[i] || seen[i]) continue;
    const cells = [];
    const stack = [i];
    seen[i] = true;
    while (stack.length) {
      const x = stack.pop();
      cells.push(x);
      const r = Math.floor(x / n);
      const c = x % n;
      for (const [dr, dc] of DIRS) {
        const rr = r + dr;
        const cc = c + dc;
        if (rr < 0 || rr >= n || cc < 0 || cc >= n) continue;
        const y = rr * n + cc;
        if (!s.walls[y] && !seen[y]) { seen[y] = true; stack.push(y); }
      }
    }
    out.push(cells);
  }
  return out;
}

/** 양쪽이 갈라졌으면 각자 차지한 빈 칸 수, 아니면 null */
export function territory(s) {
  const score = [0, 0];
  for (const cells of regions(s)) {
    const owners = [0, 1].filter((p) => s.pieces[p].some((x) => cells.includes(x)));
    if (owners.length === 2) return null;
    if (owners.length === 1) score[owners[0]] += cells.filter((x) => !occupied(s, x)).length;
  }
  return score;
}

function checkEnd(s) {
  if (!canMove(s, s.turn)) return { ...s, over: true, winner: 1 - s.turn, reason: 'stuck' };
  const t = territory(s);
  if (t) {
    return { ...s, over: true, territory: t, reason: 'territory', winner: t[0] === t[1] ? null : (t[0] > t[1] ? 0 : 1) };
  }
  return s;
}

/** 현재 차례의 모든 (말, 이동, 벽) 조합 */
export function allTurns(s) {
  const out = [];
  s.pieces[s.turn].forEach((from, pieceIdx) => {
    for (const to of queenTargets(s, from)) {
      const after = move(s, pieceIdx, to);
      for (const wall of queenTargets(after, to)) out.push({ pieceIdx, to, wall });
    }
  });
  return out;
}

export function applyTurn(s, t) {
  return placeWall(move(s, t.pieceIdx, t.to), t.wall);
}

/** 퀸 이동 횟수 기준 거리 (각 칸까지 몇 번 만에 닿는지) */
function queenDistance(s, player) {
  const n = s.size;
  const dist = Array(n * n).fill(Infinity);
  let frontier = [...s.pieces[player]];
  frontier.forEach((x) => { dist[x] = 0; });
  let d = 0;
  while (frontier.length) {
    d += 1;
    const next = [];
    for (const x of frontier) {
      for (const y of queenTargets(s, x)) {
        if (dist[y] > d) { dist[y] = d; next.push(y); }
      }
    }
    frontier = next;
  }
  return dist;
}

/** 평가: 내가 먼저 닿는 칸 수 − 상대가 먼저 닿는 칸 수 (+ 이동 가능 수 약간) */
export function evaluate(s, player) {
  if (s.over) return s.winner === player ? 1000 : s.winner === null ? 0 : -1000;
  const a = queenDistance(s, player);
  const b = queenDistance(s, 1 - player);
  let score = 0;
  for (let i = 0; i < a.length; i++) {
    if (occupied(s, i)) continue;
    if (a[i] < b[i]) score += 1; else if (b[i] < a[i]) score -= 1;
  }
  const mob = (p) => s.pieces[p].reduce((acc, x) => acc + queenTargets(s, x).length, 0);
  return score + 0.1 * (mob(player) - mob(1 - player));
}

/**
 * AI.
 *  - easy:   무작위 (단, 바로 이기는 수는 둠)
 *  - normal: 이동 가능 수(기동력) 비교로 표본 평가
 *  - hard:   영역 평가(퀸 거리)로 모든 수 평가
 */
export function aiTurn(s, level, rng) {
  const turns = allTurns(s);
  const me = s.turn;
  const winNow = turns.find((t) => { const n = applyTurn(s, t); return n.over && n.winner === me; });
  if (winNow) return winNow;
  if (level === 'easy') return pick(rng, turns);
  const pool = level === 'normal' && turns.length > 250 ? turns.filter(() => rng() < 250 / turns.length) : turns;
  let best = [];
  let bestScore = -Infinity;
  for (const t of pool) {
    const n = applyTurn(s, t);
    let sc;
    if (level === 'normal') {
      if (n.over) sc = n.winner === me ? 1000 : -1000;
      else sc = n.pieces[me].reduce((a, x) => a + queenTargets(n, x).length, 0) - n.pieces[1 - me].reduce((a, x) => a + queenTargets(n, x).length, 0);
    } else {
      sc = evaluate(n, me);
    }
    if (sc > bestScore + 1e-9) { bestScore = sc; best = [t]; } else if (Math.abs(sc - bestScore) < 1e-9) best.push(t);
  }
  return pick(rng, best.length ? best : turns);
}
