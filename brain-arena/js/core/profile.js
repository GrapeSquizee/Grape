// 플레이어 프로필(칩, 아이템, 시즌, 설정) 저장소. 변경 시 구독자에게 알림.
import { normalizeProfile } from '../logic/economy.js';

const KEY = 'brain-arena:profile:v1';
const listeners = new Set();
let cache = null;

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    return normalizeProfile(raw ? JSON.parse(raw) : null);
  } catch {
    return normalizeProfile(null);
  }
}

export function getProfile() {
  if (!cache) cache = load();
  return cache;
}

/** fn: (profile) => newProfile. 예외는 호출자에게 전달 (예: 칩 부족) */
export function updateProfile(fn) {
  const next = fn(getProfile());
  cache = next;
  try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* 저장 불가 환경 */ }
  listeners.forEach((cb) => cb(next));
  return next;
}

export function onProfileChange(cb) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
