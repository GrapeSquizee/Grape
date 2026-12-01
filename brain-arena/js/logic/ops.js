// 원격 운영 설정(ops.json) 검증·해석. 순수 함수: 파일이 깨지거나 일부만 있어도 안전한 기본값으로 동작한다.

export const DEFAULT_OPS = Object.freeze({
  notice: null, // { id, text, level: 'info'|'warn', until?: 'YYYY-MM-DD' }
  disabledGames: [], // 점검 중인 게임 id
  event: null, // { name, chipMultiplier, from?, until? }
  dealerLine: null, // 로비 딜러 대사 덮어쓰기
});

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const str = (v, max) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);
const date = (v) => (typeof v === 'string' && DATE.test(v) ? v : null);

/** 알 수 없는 입력을 안전한 운영 설정으로 정리. knownGames: 유효한 게임 id 목록 */
export function normalizeOps(raw, knownGames = []) {
  const ops = { ...DEFAULT_OPS, disabledGames: [] };
  if (!raw || typeof raw !== 'object') return ops;

  const n = raw.notice;
  if (n && typeof n === 'object' && str(n.text, 200)) {
    ops.notice = {
      id: str(n.id, 60) || str(n.text, 60),
      text: str(n.text, 200),
      level: n.level === 'warn' ? 'warn' : 'info',
      until: date(n.until),
    };
  }

  if (Array.isArray(raw.disabledGames)) {
    ops.disabledGames = [...new Set(raw.disabledGames.filter((g) => typeof g === 'string' && (!knownGames.length || knownGames.includes(g))))];
  }

  const e = raw.event;
  const mult = Number(e?.chipMultiplier);
  if (e && typeof e === 'object' && str(e.name, 40) && Number.isFinite(mult) && mult >= 1) {
    ops.event = { name: str(e.name, 40), chipMultiplier: Math.min(5, Math.round(mult * 10) / 10), from: date(e.from), until: date(e.until) };
  }

  ops.dealerLine = str(raw.dealerLine, 120);
  return ops;
}

const inRange = (today, from, until) => (!from || today >= from) && (!until || today <= until);

export function activeEvent(ops, today) {
  return ops.event && inRange(today, ops.event.from, ops.event.until) ? ops.event : null;
}

export const chipMultiplier = (ops, today) => activeEvent(ops, today)?.chipMultiplier ?? 1;

/** 이벤트 배수를 적용한 칩 (내림) */
export const boostChips = (chips, ops, today) => Math.floor(chips * chipMultiplier(ops, today));

export const isGameEnabled = (ops, id) => !ops.disabledGames.includes(id);

/** 공지를 보여줄지: 기간 안이고, 사용자가 이 공지를 닫지 않았을 때 */
export function noticeVisible(ops, today, dismissedId) {
  const n = ops.notice;
  return Boolean(n && inRange(today, null, n.until) && n.id !== dismissedId);
}
