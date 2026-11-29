// 룰렛 챔버: 6칸 실린더 중 1칸이 '꽝'. 차례마다 최소 1번 당기고, 원할 때 멈춰 점수를 확정한다.
// 칸이 줄어들수록(위험이 클수록) 한 번 당길 때 얻는 점수가 커진다.
// 꽝이 나오면 이번 턴에 쌓은 점수와 목숨 1개를 잃고 실린더가 새로 장전된다.
import { randInt } from '../core/rng.js';

export const CHAMBERS = 6;
export const START_LIVES = 2;
export const START_SKIPS = 1;
export const MAX_ROUNDS = 6; // 1인당 최대 턴 수

/** 남은 칸 수 r에서 당겨 살아남았을 때 얻는 점수 (6칸: 1점 … 2칸: 5점) */
export const pullReward = (remaining) => CHAMBERS + 1 - remaining;
export const risk = (remaining) => 1 / remaining;

export function createRoulette({ players = 2, rng }) {
  return {
    bomb: randInt(rng, CHAMBERS), // 꽝 위치 (비공개)
    pos: 0, // 이번 실린더에서 당긴 횟수
    players: Array.from({ length: players }, () => ({ lives: START_LIVES, score: 0, skips: START_SKIPS, alive: true, turns: 0 })),
    turn: 0,
    bank: 0, // 이번 턴에 쌓은 점수 (멈춰야 확정)
    pulls: 0, // 이번 턴에 당긴 횟수
    insured: false, // 아이템 '보험' 적용 여부 (이번 턴)
    over: false,
    last: null, // { type: 'safe'|'bang'|'stop'|'skip', player, reward? }
  };
}

export const remaining = (s) => CHAMBERS - s.pos;

function nextTurn(s) {
  const players = s.players.map((p, i) => (i === s.turn ? { ...p, turns: p.turns + 1 } : p));
  const alive = players.filter((p) => p.alive);
  const over = alive.length <= 1 || alive.every((p) => p.turns >= MAX_ROUNDS);
  let turn = s.turn;
  if (!over) {
    do { turn = (turn + 1) % players.length; } while (!players[turn].alive);
  }
  return { ...s, players, turn, bank: 0, pulls: 0, insured: false, over };
}

export function pull(s, rng) {
  if (s.over) throw new Error('게임이 끝났습니다.');
  const me = s.turn;
  if (s.pos === s.bomb) {
    const players = s.players.map((p, i) => {
      if (i !== me) return p;
      const lives = s.insured ? p.lives : p.lives - 1;
      return { ...p, lives, alive: lives > 0 };
    });
    const reloaded = { ...s, players, bomb: randInt(rng, CHAMBERS), pos: 0, last: { type: 'bang', player: me, lost: s.bank, insured: s.insured } };
    return nextTurn(reloaded);
  }
  const reward = pullReward(remaining(s));
  return { ...s, pos: s.pos + 1, bank: s.bank + reward, pulls: s.pulls + 1, last: { type: 'safe', player: me, reward } };
}

export function canStop(s) { return !s.over && s.pulls >= 1; }
export function canSkip(s) { return !s.over && s.pulls === 0 && s.players[s.turn].skips > 0; }

export function stop(s) {
  if (!canStop(s)) throw new Error('최소 한 번은 당겨야 합니다.');
  const players = s.players.map((p, i) => (i === s.turn ? { ...p, score: p.score + s.bank } : p));
  return nextTurn({ ...s, players, last: { type: 'stop', player: s.turn, banked: s.bank } });
}

export function skip(s) {
  if (!canSkip(s)) throw new Error('패스를 쓸 수 없습니다.');
  const players = s.players.map((p, i) => (i === s.turn ? { ...p, skips: p.skips - 1 } : p));
  return nextTurn({ ...s, players, last: { type: 'skip', player: s.turn } });
}

export function insure(s) {
  if (s.over || s.insured) throw new Error('보험을 쓸 수 없습니다.');
  return { ...s, insured: true };
}

/** 최종 순위: 생존자 우선, 그다음 점수. 반환 [플레이어 인덱스…] */
export function standings(s) {
  return s.players.map((p, i) => ({ ...p, i }))
    .sort((a, b) => (Number(b.alive) - Number(a.alive)) || (b.score - a.score) || (b.lives - a.lives))
    .map((p) => p.i);
}

/** 우승자 인덱스, 공동 1위면 null */
export function winner(s) {
  const order = standings(s);
  const a = s.players[order[0]];
  const b = s.players[order[1]];
  if (b && a.alive === b.alive && a.score === b.score && a.lives === b.lives) return null;
  return order[0];
}

/**
 * AI 결정: 'pull' | 'stop' | 'skip'
 *  - easy:   대충 1~3번 당기고 멈춤
 *  - normal: 위험률이 1/3을 넘으면 멈춤, 확정 꽝이면 패스
 *  - hard:   기대값(얻을 점수 vs 잃을 점수+목숨 가치)으로 판단, 순위 상황 반영
 */
export function aiDecide(s, level, rng) {
  const r = remaining(s);
  const me = s.players[s.turn];
  if (s.pulls === 0) {
    if (r === 1 && me.skips > 0 && level !== 'easy') return 'skip';
    if (level === 'hard' && r === 2 && me.lives === 1 && me.skips > 0) return 'skip';
    return 'pull';
  }
  if (level === 'easy') return s.pulls >= 1 + randInt(rng, 3) || r === 1 ? 'stop' : 'pull';
  if (r === 1) return 'stop';
  if (level === 'normal') return risk(r) > 1 / 3 ? 'stop' : 'pull';
  const best = Math.max(...s.players.filter((_, i) => i !== s.turn).map((p) => p.score));
  const behind = best - (me.score + s.bank);
  const lifeValue = me.lives === 1 ? 25 : 9;
  const gain = (1 - risk(r)) * pullReward(r) + (behind > 0 ? 1.5 : 0);
  const loss = risk(r) * (s.bank + lifeValue);
  return gain > loss ? 'pull' : 'stop';
}
