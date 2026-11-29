// 게임 레지스트리 (홈/시즌/딜러룸이 공통으로 참조)
import codebreaker from './screens/codebreaker.js';
import bid from './screens/bid.js';
import boxes from './screens/boxes.js';
import nim from './screens/nim.js';
import blocks from './screens/blocks.js';

export const GAMES = [blocks, codebreaker, bid, boxes, nim];
export const GAME_BY_ID = Object.fromEntries(GAMES.map((g) => [g.id, g]));
