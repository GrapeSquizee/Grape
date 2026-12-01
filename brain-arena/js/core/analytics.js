// 익명 사용 통계. 쿠키·기기 ID·개인정보 없음. 설정(config.js)이 비어 있거나 사용자가 끄면 아무것도 보내지 않는다.
import { GOATCOUNTER_CODE } from '../config.js';
import { onVisit, sourceTag } from '../logic/retention.js';
import { today } from './profile.js';

const META_KEY = 'brain-arena:meta:v1';
const OPTOUT_KEY = 'brain-arena:analytics-optout';

function read(key) {
  try { return localStorage.getItem(key); } catch { return null; }
}
function write(key, value) {
  try { if (value === null) localStorage.removeItem(key); else localStorage.setItem(key, value); } catch { /* 무시 */ }
}

export const analyticsConfigured = () => Boolean(GOATCOUNTER_CODE);

/** 개발자 패널용: 최근 이벤트와 전송 여부 (메모리에만 보관) */
const log = [];
export const eventLog = () => [...log];
function skipReason() {
  if (!GOATCOUNTER_CODE) return '설정 없음';
  if (isOptedOut()) return '사용자 끔';
  if (navigator.webdriver) return '자동화 테스트';
  if (['localhost', '127.0.0.1', ''].includes(location.hostname)) return '로컬 환경';
  return null;
}
export const isOptedOut = () => read(OPTOUT_KEY) === '1';
export function setOptOut(off) { write(OPTOUT_KEY, off ? '1' : null); }

const enabled = () => skipReason() === null;

/** 이벤트 1건 전송 (실패해도 앱에 영향 없음) */
export function track(name) {
  const reason = skipReason();
  log.unshift({ name, at: new Date().toLocaleTimeString(), sent: !reason, reason });
  if (log.length > 60) log.length = 60;
  if (reason) return;
  try {
    const url = `https://${GOATCOUNTER_CODE}.goatcounter.com/count?e=true&p=${encodeURIComponent(name)}&t=${encodeURIComponent(name)}&rnd=${Math.random().toString(36).slice(2)}`;
    if (!navigator.sendBeacon?.(url)) fetch(url, { mode: 'no-cors', keepalive: true }).catch(() => {});
  } catch { /* 무시 */ }
}

/** 앱 시작 시 1회: 재방문 지표 + 설치형 실행 여부 */
export function trackVisit() {
  let meta = null;
  try { meta = JSON.parse(read(META_KEY) || 'null'); } catch { meta = null; }
  const { meta: next, events } = onVisit(meta, today());
  write(META_KEY, JSON.stringify(next));
  events.forEach(track);
  const src = sourceTag(location.search);
  if (src && events.includes('first-visit')) track(`source/${src}`);
  if (window.matchMedia?.('(display-mode: standalone)').matches && events.includes('active-day')) track('launch-installed');
}
