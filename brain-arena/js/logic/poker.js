// 너트 헌터: 커뮤니티 카드 5장이 공개된 상황에서 '너트(가능한 최강 패)'를 만드는 홀카드 2장을 고르는 퀴즈.
import { randInt, shuffled } from '../core/rng.js';

// 카드: 0..51, rank = c % 13 (0=2 … 12=A), suit = floor(c / 13)
export const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
export const SUITS = ['♠', '♥', '♦', '♣'];
export const rankOf = (c) => c % 13;
export const suitOf = (c) => Math.floor(c / 13);
export const cardLabel = (c) => `${SUITS[suitOf(c)]}${RANKS[rankOf(c)]}`;
export const isRed = (c) => suitOf(c) === 1 || suitOf(c) === 2;
export const card = (rank, suit) => suit * 13 + RANKS.indexOf(rank);

export const CATEGORY_NAMES = ['하이카드', '원페어', '투페어', '트리플', '스트레이트', '플러시', '풀하우스', '포카드', '스트레이트 플러시'];
const BASE = 13 ** 5;

/** 5장 족보 점수 (클수록 강함) */
export function eval5(cards) {
  const ranks = cards.map(rankOf).sort((a, b) => b - a);
  const flush = cards.every((c) => suitOf(c) === suitOf(cards[0]));
  const counts = new Map();
  ranks.forEach((r) => counts.set(r, (counts.get(r) || 0) + 1));
  const groups = [...counts.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0]);
  const uniq = [...new Set(ranks)];
  let straightHigh = -1;
  if (uniq.length === 5) {
    if (uniq[0] - uniq[4] === 4) straightHigh = uniq[0];
    else if (uniq.join() === '12,3,2,1,0') straightHigh = 3; // A-2-3-4-5
  }
  let cat;
  let kick;
  if (straightHigh >= 0 && flush) { cat = 8; kick = [straightHigh]; }
  else if (groups[0][1] === 4) { cat = 7; kick = [groups[0][0], groups[1][0]]; }
  else if (groups[0][1] === 3 && groups[1][1] === 2) { cat = 6; kick = [groups[0][0], groups[1][0]]; }
  else if (flush) { cat = 5; kick = ranks; }
  else if (straightHigh >= 0) { cat = 4; kick = [straightHigh]; }
  else if (groups[0][1] === 3) { cat = 3; kick = groups.map((g) => g[0]); }
  else if (groups[0][1] === 2 && groups[1][1] === 2) { cat = 2; kick = groups.map((g) => g[0]); }
  else if (groups[0][1] === 2) { cat = 1; kick = groups.map((g) => g[0]); }
  else { cat = 0; kick = ranks; }
  let score = 0;
  for (let i = 0; i < 5; i++) score = score * 13 + (kick[i] ?? 0);
  return cat * BASE + score;
}

const COMBOS_7 = (() => {
  const out = [];
  for (let a = 0; a < 7; a++) for (let b = a + 1; b < 7; b++) out.push([a, b]); // 제외할 2장
  return out;
})();

/** 7장 중 최고 5장 점수 */
export function eval7(cards) {
  let best = -1;
  for (const [x, y] of COMBOS_7) {
    const five = cards.filter((_, i) => i !== x && i !== y);
    const s = eval5(five);
    if (s > best) best = s;
  }
  return best;
}

export const categoryOf = (score) => Math.floor(score / BASE);

export function handName(score) {
  const cat = categoryOf(score);
  if (cat === 8 && score % BASE === 12 * 13 ** 4) return '로열 스트레이트 플러시';
  return CATEGORY_NAMES[cat];
}

/** 자세한 족보 설명: 예) '플러시 (A·Q 하이)', '풀하우스 (K 풀 7)' */
export function describe(score) {
  const cat = categoryOf(score);
  const k = [];
  let rest = score % BASE;
  for (let i = 0; i < 5; i++) { k.unshift(rest % 13); rest = Math.floor(rest / 13); }
  const r = (i) => RANKS[k[i]];
  switch (cat) {
    case 8: return handName(score) === '로열 스트레이트 플러시' ? '로열 스트레이트 플러시' : `스트레이트 플러시 (${r(0)} 하이)`;
    case 7: return `포카드 (${r(0)})`;
    case 6: return `풀하우스 (${r(0)} 풀 ${r(1)})`;
    case 5: return `플러시 (${r(0)}·${r(1)} 하이)`;
    case 4: return `스트레이트 (${r(0)} 하이)`;
    case 3: return `트리플 (${r(0)})`;
    case 2: return `투페어 (${r(0)}·${r(1)})`;
    case 1: return `원페어 (${r(0)})`;
    default: return `하이카드 (${r(0)})`;
  }
}

/** 보드에 대해 가능한 모든 홀카드 조합의 점수 (내림차순) */
export function rankAllHoles(board) {
  const deck = [];
  for (let c = 0; c < 52; c++) if (!board.includes(c)) deck.push(c);
  const out = [];
  for (let i = 0; i < deck.length; i++) {
    for (let j = i + 1; j < deck.length; j++) {
      out.push({ hole: [deck[i], deck[j]], score: eval7([...board, deck[i], deck[j]]) });
    }
  }
  return out.sort((a, b) => b.score - a.score);
}

/**
 * 문제 생성: 보드 5장 + 보기 4개(정답 1개는 너트, 오답 3개는 서로 다른 강도의 상위권 패).
 */
export function createQuestion(rng) {
  const board = shuffled(rng, Array.from({ length: 52 }, (_, i) => i)).slice(0, 5);
  const all = rankAllHoles(board);
  const nutScore = all[0].score;
  const nuts = all.filter((x) => x.score === nutScore);
  const answerHole = nuts[randInt(rng, nuts.length)].hole;
  // 상위 강도 레벨에서 오답 고르기 (너트보다 약한 서로 다른 점수 3개)
  // 오답 구성: 서로 다른 아래 족보 최대 2개 + 같은 족보의 아쉬운 패 1개 (모자라면 상위 점수대에서 보충)
  const nutCat = categoryOf(nutScore);
  const byCat = new Map();
  for (const x of all) {
    if (x.score === nutScore) continue;
    const cat = categoryOf(x.score);
    if (!byCat.has(cat)) byCat.set(cat, []);
    const list = byCat.get(cat);
    if (list.length < 40) list.push(x);
  }
  const fromCat = (cat) => { const list = byCat.get(cat); return list[randInt(rng, Math.min(list.length, 6))]; };
  const lowerCats = [...byCat.keys()].filter((c) => c < nutCat).sort((a, b) => b - a).slice(0, 4);
  const picked = shuffled(rng, lowerCats).slice(0, 2).map(fromCat);
  if (byCat.has(nutCat)) picked.push(fromCat(nutCat));
  for (const x of all) {
    if (picked.length >= 3) break;
    if (x.score !== nutScore && !picked.some((p) => p.score === x.score)) picked.push(x);
  }
  const options = shuffled(rng, [{ hole: answerHole, score: nutScore }, ...picked]);
  return {
    board,
    options,
    answer: options.findIndex((o) => o.score === nutScore),
    nutScore,
    nutName: describe(nutScore),
    nutCount: nuts.length,
  };
}

// ---- 경쟁 점수 ----
export const POINTS_BY_ORDER = [3, 2, 1];
export const WRONG_POINTS = -1;
export const QUESTIONS = 8;
export const QUESTION_MS = 20000;

/** 정답자 순서(0부터)에 따른 점수 */
export const pointsFor = (order) => POINTS_BY_ORDER[Math.min(order, POINTS_BY_ORDER.length - 1)];

/** AI: 난이도별 정답률과 응답 시간 */
export const BOT_SKILL = {
  easy: { accuracy: 0.5, min: 7000, max: 16000 },
  normal: { accuracy: 0.72, min: 4500, max: 12000 },
  hard: { accuracy: 0.9, min: 2500, max: 8000 },
};

export function botAnswer(q, level, rng) {
  const sk = BOT_SKILL[level] ?? BOT_SKILL.normal;
  const delay = Math.round(sk.min + rng() * (sk.max - sk.min));
  const correct = rng() < sk.accuracy;
  const wrongs = q.options.map((_, i) => i).filter((i) => i !== q.answer);
  return { delay, choice: correct ? q.answer : wrongs[randInt(rng, wrongs.length)] };
}

/** 아이템 '족보 힌트': 오답 하나를 지운다 */
export function eliminateOne(q, removed, rng) {
  const cands = q.options.map((_, i) => i).filter((i) => i !== q.answer && !removed.includes(i));
  return cands.length ? cands[randInt(rng, cands.length)] : null;
}
