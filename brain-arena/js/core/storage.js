// 전적 저장 (localStorage). 사생활 보호 모드 등에서 저장이 막혀도 앱은 정상 동작해야 한다.
const KEY = 'brain-arena:stats:v1';

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    const data = raw ? JSON.parse(raw) : {};
    return data && typeof data === 'object' ? data : {};
  } catch {
    return {};
  }
}

function save(data) {
  try { localStorage.setItem(KEY, JSON.stringify(data)); } catch { /* 저장 불가 환경: 무시 */ }
}

/** outcome: 'win' | 'loss' | 'draw' (플레이어 1 / 나 기준) */
export function recordResult(gameId, mode, outcome) {
  const data = load();
  const g = (data[gameId] ||= {});
  const m = (g[mode] ||= { win: 0, loss: 0, draw: 0 });
  if (outcome in m) m[outcome]++;
  save(data);
}

export function getStats(gameId) {
  return load()[gameId] || {};
}

/** 홈 화면 요약: AI 상대 전적 합계 */
export function summary(gameId) {
  const g = getStats(gameId);
  const t = { win: 0, loss: 0, draw: 0 };
  for (const [mode, r] of Object.entries(g)) {
    if (!mode.startsWith('ai-')) continue;
    t.win += r.win || 0; t.loss += r.loss || 0; t.draw += r.draw || 0;
  }
  return t;
}

export function resetStats() {
  try { localStorage.removeItem(KEY); } catch { /* 무시 */ }
}
