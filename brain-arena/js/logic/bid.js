// 블라인드 경매: 같은 숫자 카드 세트를 가진 두 사람이 공개된 상품 카드에 비밀리에 입찰한다.
// 높은 카드를 낸 쪽이 상품 점수를 가져가고, 동점이면 상품이 다음 라운드로 이월된다.
// 사용한 카드는 사라진다. (고전 Goofspiel 계열 규칙)
import { pick, randInt, shuffled } from '../core/rng.js';

export function createBid({ size = 9, rng }) {
  const cards = Array.from({ length: size }, (_, i) => i + 1);
  return {
    size,
    hands: [[...cards], [...cards]],
    prizes: shuffled(rng, cards),
    round: 0,
    pot: [], // 이월된 상품
    scores: [0, 0],
    history: [],
    over: false,
  };
}

export const currentPrize = (s) => s.prizes[s.round];
export const stakeValue = (s) => s.pot.reduce((a, b) => a + b, 0) + currentPrize(s);

export function resolveRound(s, bid0, bid1) {
  if (s.over) throw new Error('이미 끝난 게임입니다.');
  if (!s.hands[0].includes(bid0) || !s.hands[1].includes(bid1)) throw new Error('가지고 있지 않은 카드입니다.');
  const prize = currentPrize(s);
  const stake = [...s.pot, prize];
  const value = stake.reduce((a, b) => a + b, 0);
  const last = s.round === s.size - 1;
  const winner = bid0 > bid1 ? 0 : bid1 > bid0 ? 1 : null;
  const scores = [...s.scores];
  if (winner !== null) scores[winner] += value;
  return {
    ...s,
    hands: [s.hands[0].filter((c) => c !== bid0), s.hands[1].filter((c) => c !== bid1)],
    pot: winner === null && !last ? stake : [],
    scores,
    round: s.round + 1,
    over: last,
    history: [...s.history, { prize, value, bids: [bid0, bid1], winner, discarded: winner === null && last }],
  };
}

export function finalWinner(s) {
  if (s.scores[0] === s.scores[1]) return null;
  return s.scores[0] > s.scores[1] ? 0 : 1;
}

/**
 * AI 입찰.
 *  - easy:   무작위
 *  - normal: 남은 상품 중 현재 상품의 순위에 맞춰 내 카드 순위를 고름 (+약간의 흔들림)
 *  - hard:   이월 점수까지 고려하고, 상대 남은 카드(공개 정보)를 확실히 이길 최소 카드를 활용
 */
export function aiBid(s, player, level, rng) {
  const hand = [...s.hands[player]].sort((a, b) => a - b);
  if (level === 'easy' || hand.length === 1) return pick(rng, hand);

  const remaining = s.prizes.slice(s.round).sort((a, b) => a - b);
  const target = level === 'hard' ? stakeValue(s) : currentPrize(s);
  const rank = remaining.filter((p) => p < target).length; // 0..len-1 (이월 시 len을 넘을 수 있음)
  let idx = Math.min(hand.length - 1, Math.round((rank / Math.max(1, remaining.length - 1)) * (hand.length - 1)));

  if (level === 'normal') {
    if (rng() < 0.35) idx += randInt(rng, 3) - 1;
    return hand[Math.max(0, Math.min(hand.length - 1, idx))];
  }

  const oppMax = Math.max(...s.hands[1 - player]);
  const sureWin = hand.find((c) => c > oppMax);
  const highStakes = rank >= Math.floor(remaining.length * 0.6);
  if (highStakes && sureWin !== undefined) return sureWin;
  if (!highStakes && rng() < 0.2) return hand[0]; // 싼 상품은 버리는 카드로
  return hand[idx];
}

/** 아이템 '엿보기 렌즈': 입찰 카드가 상대 손패에서 높은 편/중간/낮은 편인지. hand는 입찰 전 손패 */
export function peekLevel(card, hand) {
  const sorted = [...hand].sort((a, b) => a - b);
  const r = sorted.indexOf(card) / Math.max(1, sorted.length - 1);
  return r >= 2 / 3 ? 'high' : r <= 1 / 3 ? 'low' : 'mid';
}
