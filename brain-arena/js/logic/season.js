// 시즌 모드: 게임 풀에서 4개를 무작위로 골라 한 번씩, 점점 강해지는 AI와 겨룬다.
//  - 승리: 라운드 보상 칩 획득 후 다음 라운드
//  - 무승부: 같은 라운드 재경기 (목숨 유지)
//  - 패배: 목숨 1개를 잃고 같은 라운드 재도전, 목숨이 0이면 탈락
//  - 4라운드 모두 승리 시 시즌 클리어 + 보너스
import { shuffled } from '../core/rng.js';

export const SEASON_GAMES = ['codebreaker', 'bid', 'boxes', 'nim', 'blocks', 'nuts', 'roulette', 'walls', 'stones', 'flip'];
export const STAGES = 4;
export const ROUND_MODES = ['ai-easy', 'ai-normal', 'ai-normal', 'ai-hard'];
export const ROUND_REWARDS = [10, 20, 30, 50];
export const CLEAR_BONUS = 50;
export const START_LIVES = 2;

/** 시즌에서 쓰는 게임별 고정 옵션 */
export const SEASON_OPTIONS = {
  codebreaker: { length: '4' },
  bid: { size: '7' },
  boxes: { size: '3' },
  nim: { preset: 'random', rule: 'normal' },
  blocks: { bots: '2' },
  nuts: { bots: '2' },
  roulette: { bots: '2' },
  walls: {},
  stones: { bots: '2' },
  flip: { bots: '2' },
};

/** exclude: 점검 중이라 뺄 게임 (남는 게임이 스테이지 수보다 적으면 전체 풀 사용) */
export function createSeason(rng, number = 1, exclude = []) {
  const pool = SEASON_GAMES.filter((g) => !exclude.includes(g));
  return {
    number,
    order: shuffled(rng, pool.length >= STAGES ? pool : SEASON_GAMES).slice(0, STAGES),
    round: 0,
    lives: START_LIVES,
    results: [], // { round, game, outcome }
    earned: 0,
    status: 'playing', // 'playing' | 'cleared' | 'eliminated'
  };
}

export function currentStage(s) {
  if (s.status !== 'playing') return null;
  const game = s.order[s.round];
  return { round: s.round, game, mode: ROUND_MODES[s.round], options: SEASON_OPTIONS[game], reward: ROUND_REWARDS[s.round] };
}

/** 결과 반영. 반환: { season, chips } — chips는 이번에 지급할 칩 */
export function applyResult(s, outcome) {
  if (s.status !== 'playing') throw new Error('진행 중인 시즌이 아닙니다.');
  if (!['win', 'loss', 'draw'].includes(outcome)) throw new Error('잘못된 결과입니다.');
  const stage = currentStage(s);
  const results = [...s.results, { round: s.round, game: stage.game, outcome }];
  let next = { ...s, results };
  let chips = 0;
  if (outcome === 'win') {
    chips = stage.reward;
    next.round = s.round + 1;
    if (next.round >= s.order.length) {
      next.status = 'cleared';
      chips += CLEAR_BONUS;
    }
  } else if (outcome === 'loss') {
    next.lives = s.lives - 1;
    if (next.lives <= 0) next.status = 'eliminated';
  }
  next.earned = s.earned + chips;
  return { season: next, chips };
}

/** 최고 기록 갱신 */
export function updateBest(best, s) {
  return {
    ...best,
    played: (best.played || 0) + (s.status !== 'playing' ? 1 : 0),
    clears: best.clears + (s.status === 'cleared' ? 1 : 0),
    maxRound: Math.max(best.maxRound, s.round),
  };
}
