// 플립 카운트: 앞뒷면 숫자가 다른 타일 N장. 최소 횟수로 뒤집어 목표 합을 맞춰라. (부분합 퍼즐)
import { randInt, shuffled } from '../core/rng.js';

export const TILES = 8;
export const QUESTIONS = 6;
export const QUESTION_MS = 30000;
export const POINTS_BY_ORDER = [3, 2, 1];
export const WRONG_POINTS = -1;
export const pointsFor = (order) => POINTS_BY_ORDER[Math.min(order, POINTS_BY_ORDER.length - 1)];

export const faceValue = (t, flipped) => (flipped ? t.back : t.front);
export function sumWith(tiles, flippedSet) {
  return tiles.reduce((a, t, i) => a + faceValue(t, flippedSet.has(i)), 0);
}

/** 모든 뒤집기 조합(2^N)을 훑어 합 → { min: 최소 뒤집기 수, ways: 최소 해 목록 } */
export function analyze(tiles) {
  const n = tiles.length;
  const map = new Map();
  for (let mask = 0; mask < (1 << n); mask++) {
    let sum = 0;
    let cnt = 0;
    for (let i = 0; i < n; i++) {
      const f = (mask >> i) & 1;
      sum += f ? tiles[i].back : tiles[i].front;
      cnt += f;
    }
    const cur = map.get(sum);
    if (!cur || cnt < cur.min) map.set(sum, { min: cnt, ways: [mask] });
    else if (cnt === cur.min) cur.ways.push(mask);
  }
  return map;
}

export const maskToSet = (mask, n = TILES) => new Set(Array.from({ length: n }, (_, i) => i).filter((i) => (mask >> i) & 1));

/** 문제 생성: 최소 뒤집기 2~4번이 필요한 목표 합 (정답 조합이 너무 많지 않은 것 우선) */
export function createPuzzle(rng, { n = TILES } = {}) {
  for (let attempt = 0; attempt < 200; attempt++) {
    const tiles = Array.from({ length: n }, () => {
      const front = 1 + randInt(rng, 9);
      let back = 1 + randInt(rng, 9);
      while (back === front) back = 1 + randInt(rng, 9);
      return { front, back };
    });
    const map = analyze(tiles);
    const cands = [...map.entries()].filter(([, v]) => v.min >= 2 && v.min <= 4 && v.ways.length <= 3);
    if (!cands.length) continue;
    const [target, info] = cands[randInt(rng, cands.length)];
    return { tiles, target, min: info.min, ways: info.ways, start: sumWith(tiles, new Set()) };
  }
  throw new Error('문제 생성 실패');
}

/** 제출 판정: 'ok' (합 일치 + 최소 횟수) | 'notMin' (합은 맞지만 최소 아님) | 'wrong' */
export function judge(p, flippedSet) {
  if (sumWith(p.tiles, flippedSet) !== p.target) return 'wrong';
  return flippedSet.size === p.min ? 'ok' : 'notMin';
}

export const BOT_SKILL = {
  easy: { accuracy: 0.5, min: 11000, max: 26000 },
  normal: { accuracy: 0.72, min: 7000, max: 20000 },
  hard: { accuracy: 0.9, min: 4000, max: 13000 },
};

export function botAnswer(level, rng) {
  const sk = BOT_SKILL[level] ?? BOT_SKILL.normal;
  return { delay: Math.round(sk.min + rng() * (sk.max - sk.min)), correct: rng() < sk.accuracy };
}

/** 아이템 '실마리': 최소 해 중 하나에 포함된 타일 하나 (이미 공개된 것 제외) */
export function clueTile(p, revealed, rng) {
  for (const mask of shuffled(rng, p.ways)) {
    const cands = [...maskToSet(mask, p.tiles.length)].filter((i) => !revealed.includes(i));
    if (cands.length) return cands[randInt(rng, cands.length)];
  }
  return null;
}
