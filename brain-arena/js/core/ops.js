// 원격 운영 설정 로더. 항상 최신 ops.json을 먼저 시도하고, 실패하면 서비스워커 캐시 → 기본값 순으로 쓴다.
import { normalizeOps } from '../logic/ops.js';
import { SEASON_GAMES } from '../logic/season.js';

const DISMISS_KEY = 'brain-arena:notice-dismissed';
let current = normalizeOps(null);
let info = { source: 'default', loadedAt: null };

export const getOps = () => current;
export const opsInfo = () => info;

export async function loadOps(timeoutMs = 2000) {
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    const res = await fetch('./ops.json', { cache: 'no-store', signal: ctrl.signal });
    clearTimeout(timer);
    if (!res.ok) throw new Error(String(res.status));
    current = normalizeOps(await res.json(), SEASON_GAMES);
    info = { source: 'network', loadedAt: new Date().toISOString() };
  } catch {
    try {
      const cached = await caches.match('./ops.json', { ignoreSearch: true });
      if (cached) {
        current = normalizeOps(await cached.json(), SEASON_GAMES);
        info = { source: 'cache', loadedAt: new Date().toISOString() };
      }
    } catch { /* 기본값 유지 */ }
  }
  return current;
}

export function dismissedNotice() {
  try { return localStorage.getItem(DISMISS_KEY); } catch { return null; }
}
export function dismissNotice(id) {
  try { if (id) localStorage.setItem(DISMISS_KEY, id); else localStorage.removeItem(DISMISS_KEY); } catch { /* 무시 */ }
}
