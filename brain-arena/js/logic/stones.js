// 스톤 타워: 공용 탑에 숫자 돌을 번갈아 올린다. 합이 한도를 넘기게 만든 사람이 탑의 돌을 전부 가져가고
// 가져간 돌 개수만큼 벌점. 한도에 딱 맞추면 '퍼펙트'로 벌점 −2. 손패는 모두 공개(완전 정보).
import { randInt, shuffled } from '../core/rng.js';

export const VALUES = [1, 2, 3, 4, 5, 6, 7, 8];
export const COPIES = 3;
export const HAND = 3;
export const PERFECT_BONUS = 2;

export const newLimit = (rng) => 12 + randInt(rng, 9); // 12 ~ 20
export const towerSum = (s) => s.tower.reduce((a, b) => a + b, 0);
export const space = (s) => s.limit - towerSum(s);

export function createStones({ players = 2, rng }) {
  const bag = shuffled(rng, VALUES.flatMap((v) => Array(COPIES).fill(v)));
  const hands = Array.from({ length: players }, () => bag.splice(0, HAND));
  return { bag, hands, tower: [], limit: newLimit(rng), penalties: Array(players).fill(0), perfects: Array(players).fill(0), turn: 0, over: false, last: null };
}

/** 손패의 idx번째 돌을 탑에 올린다 */
export function play(s, idx, rng) {
  if (s.over) throw new Error('게임이 끝났습니다.');
  const me = s.turn;
  const hand = s.hands[me];
  if (!(idx >= 0 && idx < hand.length)) throw new Error('없는 돌입니다.');
  const v = hand[idx];
  const bag = [...s.bag];
  const newHand = hand.filter((_, i) => i !== idx);
  if (bag.length) newHand.push(bag.shift());
  const hands = s.hands.map((h, i) => (i === me ? newHand : h));
  const tower = [...s.tower, v];
  const total = tower.reduce((a, b) => a + b, 0);
  const penalties = [...s.penalties];
  const perfects = [...s.perfects];
  let next = { ...s, bag, hands, tower, last: { type: 'place', player: me, value: v, total } };
  if (total > s.limit) {
    penalties[me] += tower.length;
    next = { ...next, tower: [], limit: newLimit(rng), last: { type: 'bust', player: me, value: v, total, taken: tower.length, limit: s.limit } };
  } else if (total === s.limit) {
    penalties[me] -= PERFECT_BONUS;
    perfects[me] += 1;
    next = { ...next, tower: [], limit: newLimit(rng), last: { type: 'perfect', player: me, value: v, total, limit: s.limit } };
  }
  next.penalties = penalties;
  next.perfects = perfects;
  // 다음 차례: 손패가 남은 사람
  const n = s.hands.length;
  let turn = me;
  for (let k = 1; k <= n; k++) {
    const t = (me + k) % n;
    if (hands[t].length) { turn = t; break; }
  }
  next.turn = turn;
  next.over = hands.every((h) => h.length === 0);
  return next;
}

/** 벌점이 가장 낮은 사람 (공동이면 null) */
export function winner(s) {
  const min = Math.min(...s.penalties);
  const top = s.penalties.map((p, i) => [p, i]).filter(([p]) => p === min);
  return top.length === 1 ? top[0][1] : null;
}

/** 아이템 '돌 교체': 손패의 돌 하나를 주머니 맨 위 돌과 바꾼다 */
export function swapStone(s, idx) {
  if (!s.bag.length) throw new Error('주머니가 비었습니다.');
  const me = s.turn;
  const bag = [...s.bag];
  const hand = [...s.hands[me]];
  const drawn = bag.shift();
  bag.push(hand[idx]);
  hand[idx] = drawn;
  return { ...s, bag, hands: s.hands.map((h, i) => (i === me ? hand : h)) };
}

function nextPlayer(s, after) {
  const n = s.hands.length;
  for (let k = 1; k <= n; k++) {
    const t = (after + k) % n;
    if (s.hands[t].length) return t;
  }
  return after;
}

/**
 * AI가 낼 돌의 손패 인덱스.
 *  - easy:   무작위
 *  - normal: 퍼펙트 > 안전한 돌 중 가장 큰 것 > (모두 넘치면) 가장 큰 돌
 *  - hard:   각 선택의 손익 평가 (내 벌점, 퍼펙트, 다음 사람이 반드시 넘치게 되는지)
 */
export function aiPick(s, level, rng) {
  const hand = s.hands[s.turn];
  if (level === 'easy') return randInt(rng, hand.length);
  const room = space(s);
  const idxs = hand.map((_, i) => i);
  const perfect = idxs.find((i) => hand[i] === room);
  if (perfect !== undefined) return perfect;
  const safe = idxs.filter((i) => hand[i] < room);
  if (level === 'normal') {
    if (safe.length) return safe.reduce((a, b) => (hand[b] > hand[a] ? b : a));
    return idxs.reduce((a, b) => (hand[b] > hand[a] ? b : a));
  }
  const nxt = nextPlayer(s, s.turn);
  let best = idxs[0];
  let bestScore = -Infinity;
  for (const i of idxs) {
    const v = hand[i];
    let score;
    if (v > room) {
      score = -(s.tower.length + 1) + v * 0.05; // 넘칠 수밖에 없다면 큰 돌을 버림
    } else {
      const left = room - v;
      const oppHand = s.hands[nxt];
      const oppForced = nxt !== s.turn && oppHand.length > 0 && oppHand.every((x) => x > left);
      const oppPerfect = oppHand.includes(left);
      score = (oppForced ? (s.tower.length + 2) * 0.9 : 0) - (oppPerfect ? 1.5 : 0) + v * 0.08;
    }
    if (score > bestScore) { bestScore = score; best = i; }
  }
  return best;
}
