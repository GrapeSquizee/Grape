// 숫자 탐정: 서로 겹치지 않는 숫자로 된 비밀 코드를 스트라이크/볼 힌트로 먼저 맞히는 게임.
// (고전 Bulls & Cows 계열 규칙)
import { pick, shuffled } from '../core/rng.js';

export const DIGITS = '0123456789'.split('');

export function makeSecret(rng, length = 4) {
  return shuffled(rng, DIGITS).slice(0, length).join('');
}

/** 유효하면 null, 아니면 사용자에게 보여줄 오류 메시지. */
export function validateCode(code, length = 4) {
  if (typeof code !== 'string' || code.length !== length) return `${length}자리를 입력하세요.`;
  if (!/^\d+$/.test(code)) return '숫자만 입력할 수 있습니다.';
  if (new Set(code).size !== length) return '같은 숫자를 두 번 쓸 수 없습니다.';
  return null;
}

export function score(secret, guess) {
  let strike = 0;
  let ball = 0;
  for (let i = 0; i < guess.length; i++) {
    if (guess[i] === secret[i]) strike++;
    else if (secret.includes(guess[i])) ball++;
  }
  return { strike, ball };
}

const codeCache = new Map();
/** 가능한 모든 코드 (4자리: 5040개). */
export function allCodes(length = 4) {
  if (codeCache.has(length)) return codeCache.get(length);
  const out = [];
  const rec = (prefix, used) => {
    if (prefix.length === length) { out.push(prefix); return; }
    for (const d of DIGITS) if (!used.has(d)) { used.add(d); rec(prefix + d, used); used.delete(d); }
  };
  rec('', new Set());
  codeCache.set(length, out);
  return out;
}

export function filterCandidates(cands, history) {
  return cands.filter((c) => history.every(({ guess, strike, ball }) => {
    const s = score(c, guess);
    return s.strike === strike && s.ball === ball;
  }));
}

/**
 * AI 추리자.
 *  - easy:   최근 힌트 2개만 기억 (사람처럼 잊어버림)
 *  - normal: 모든 힌트와 모순되지 않는 후보 중 무작위
 *  - hard:   최악의 경우 남는 후보 수를 최소화하는 추측 (minimax, 표본 사용)
 */
export function createCodeAI({ level = 'normal', length = 4, rng }) {
  const history = [];
  let candidates = allCodes(length);

  function nextGuess() {
    if (level === 'easy') {
      const pool = filterCandidates(allCodes(length), history.slice(-2));
      return pick(rng, pool.length ? pool : allCodes(length));
    }
    if (candidates.length === 0) return pick(rng, allCodes(length)); // 이론상 불가 (방어 코드)
    if (level === 'normal' || candidates.length <= 2 || history.length === 0) return pick(rng, candidates);
    return minimaxGuess(candidates, rng);
  }

  function feedback(guess, result) {
    history.push({ guess, ...result });
    candidates = filterCandidates(candidates, [history[history.length - 1]]);
  }

  return { nextGuess, feedback, get candidateCount() { return candidates.length; } };
}

function minimaxGuess(candidates, rng) {
  const guessPool = candidates.length > 120 ? shuffled(rng, candidates).slice(0, 120) : candidates;
  const evalPool = candidates.length > 500 ? shuffled(rng, candidates).slice(0, 500) : candidates;
  let best = guessPool[0];
  let bestWorst = Infinity;
  for (const g of guessPool) {
    const buckets = new Map();
    let worst = 0;
    for (const c of evalPool) {
      const s = score(c, g);
      const k = s.strike * 10 + s.ball;
      const n = (buckets.get(k) || 0) + 1;
      buckets.set(k, n);
      if (n > worst) worst = n;
      if (worst >= bestWorst) break;
    }
    if (worst < bestWorst) { bestWorst = worst; best = g; }
  }
  return best;
}

// ---- 대국 상태 (순수 리듀서) ----
// 플레이어 0이 항상 먼저 추리하고, 같은 라운드 안에서 플레이어 1도 한 번 더 기회를 얻는다(공정성).

export function createMatch({ length = 4, maxTurns = 10 } = {}) {
  return {
    length, maxTurns,
    secrets: [null, null],
    guesses: [[], []],
    turn: 0,
    over: false,
    winner: null, // 0 | 1 | null(무승부)
  };
}

export function setSecret(m, player, code) {
  const err = validateCode(code, m.length);
  if (err) throw new Error(err);
  const secrets = [...m.secrets];
  secrets[player] = code;
  return { ...m, secrets };
}

export function makeGuess(m, player, guess) {
  if (m.over) throw new Error('이미 끝난 게임입니다.');
  if (player !== m.turn) throw new Error('차례가 아닙니다.');
  if (!m.secrets[0] || !m.secrets[1]) throw new Error('비밀 코드가 정해지지 않았습니다.');
  const err = validateCode(guess, m.length);
  if (err) throw new Error(err);

  const result = score(m.secrets[1 - player], guess);
  const guesses = m.guesses.map((g, i) => (i === player ? [...g, { guess, ...result }] : g));
  const next = { ...m, guesses, turn: 1 - player };

  if (player === 1) {
    const solved = [0, 1].map((p) => guesses[p].some((g) => g.strike === m.length));
    if (solved[0] || solved[1] || guesses[1].length >= m.maxTurns) {
      next.over = true;
      next.winner = solved[0] === solved[1] ? null : (solved[0] ? 0 : 1);
    }
  }
  return next;
}

/** 아이템 '단서 카드': 아직 공개되지 않은 자리 하나를 공개. revealed: 이미 공개된 자리 번호 배열 */
export function revealClue(secret, revealed, rng) {
  const hidden = [...secret].map((_, i) => i).filter((i) => !revealed.includes(i));
  if (!hidden.length) return null;
  const pos = pick(rng, hidden);
  return { pos, digit: secret[pos] };
}
