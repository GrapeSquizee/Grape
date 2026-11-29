// 딜러와 미니 내기: 하이 & 로우.
// 딜러가 1~13 카드 한 장을 보여주면, 다음 카드가 더 높을지/낮을지 칩을 건다.
// 맞히면 건 만큼 획득, 틀리거나 같은 숫자가 나오면 잃는다 (같은 숫자 = 딜러 승).
import { randInt } from '../core/rng.js';

export const MAX_BET = 50;
export const MIN_BET = 1;
export const drawCard = (rng) => 1 + randInt(rng, 13);

export function maxBet(chips) {
  return Math.min(MAX_BET, chips);
}

export function settle({ shown, next, guess, bet }) {
  if (!['high', 'low'].includes(guess)) throw new Error('high 또는 low를 고르세요.');
  if (!(Number.isInteger(bet) && bet >= MIN_BET)) throw new Error('잘못된 베팅입니다.');
  const win = guess === 'high' ? next > shown : next < shown;
  return { win, delta: win ? bet : -bet };
}

/** 이길 확률 (UI에서 딜러가 힌트로 쓰기 위함) */
export function winChance(shown, guess) {
  const n = guess === 'high' ? 13 - shown : shown - 1;
  return n / 13;
}
