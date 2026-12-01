// 개발자 패널: 운영자가 실제 기기에서 상태를 확인하고 테스트할 때 쓰는 화면.
// ⚠️ 서버가 없으므로 진짜 보안이 아니다. 유료 상품 판매 전에는 config.js의 DEV_TOOLS=false.
import { h, replace, toast } from '../core/ui.js';
import { getProfile, updateProfile, today } from '../core/profile.js';
import { resetStats } from '../core/storage.js';
import { eventLog, analyticsConfigured, isOptedOut } from '../core/analytics.js';
import { getOps, opsInfo, loadOps, dismissNotice, dismissedNotice } from '../core/ops.js';
import { activeEvent, chipMultiplier } from '../logic/ops.js';
import { ITEMS, MASK_PRICES, addChips, newProfile, normalizeProfile } from '../logic/economy.js';
import * as S from '../logic/season.js';

const DEV_KEY = 'brain-arena:dev';
const STATS_KEY = 'brain-arena:stats:v1';
const META_KEY = 'brain-arena:meta:v1';

export function devUnlocked() {
  try { return localStorage.getItem(DEV_KEY) === '1'; } catch { return false; }
}
export function unlockDev() {
  try { localStorage.setItem(DEV_KEY, '1'); } catch { /* 무시 */ }
  toast('개발자 패널이 열렸습니다');
}
function lockDev() {
  try { localStorage.removeItem(DEV_KEY); } catch { /* 무시 */ }
}

function statGames() {
  try { return Object.keys(JSON.parse(localStorage.getItem(STATS_KEY) || '{}')).length; } catch { return 0; }
}

/** 백업 형식 (기기 이전·도메인 변경 대비) */
export function exportData() {
  let stats = {};
  try { stats = JSON.parse(localStorage.getItem(STATS_KEY) || '{}'); } catch { stats = {}; }
  return JSON.stringify({ app: 'brain-arena', exportedAt: new Date().toISOString(), profile: getProfile(), stats }, null, 2);
}

function importData(text) {
  const data = JSON.parse(text);
  if (data?.app !== 'brain-arena') throw new Error('브레인 아레나 백업이 아닙니다.');
  const profile = normalizeProfile(data.profile);
  updateProfile(() => profile);
  try { localStorage.setItem(STATS_KEY, JSON.stringify(data.stats && typeof data.stats === 'object' ? data.stats : {})); } catch { /* 무시 */ }
}

export function mountDev(root, { version, reroute }) {
  let alive = true;
  const section = (title, ...body) => h('div', { class: 'card' }, h('h3', {}, title), body);
  const btn = (label, onClick, primary = false) => h('button', { class: `btn${primary ? ' primary' : ''}`, type: 'button', onClick }, label);
  const act = (fn, msg) => () => { try { fn(); if (msg) toast(msg); } catch (e) { toast(e.message || '실패'); } draw(); };

  async function info() {
    let cacheNames = [];
    try { cacheNames = await caches.keys(); } catch { /* 무시 */ }
    return {
      '앱 버전': `v${version}`,
      '오프라인 캐시': cacheNames.filter((k) => k.startsWith('brain-arena-')).join(', ') || '없음',
      '실행 방식': window.matchMedia?.('(display-mode: standalone)').matches ? '설치된 앱' : '브라우저',
      '오늘(기기 날짜)': today(),
      '운영 설정 출처': `${opsInfo().source}${opsInfo().loadedAt ? ` · ${new Date(opsInfo().loadedAt).toLocaleTimeString()}` : ''}`,
      '통계': analyticsConfigured() ? (isOptedOut() ? '설정됨 · 사용자 끔' : '설정됨') : '미설정 (config.js)',
    };
  }

  async function draw() {
    if (!alive) return;
    const p = getProfile();
    const ops = getOps();
    const ev = activeEvent(ops, today());
    const sv = p.season;
    const infoRows = await info();
    const backup = h('textarea', { 'aria-label': '백업 데이터', spellcheck: 'false' });
    const parts = [
      h('p', { class: 'warn-box' }, '운영자 테스트용 화면입니다. 서버가 없는 앱이라 숨겨져 있을 뿐 보안 장치가 아닙니다. 유료 상품을 팔기 전에는 config.js의 DEV_TOOLS를 false로 바꾸세요.'),

      section('ℹ️ 상태', h('dl', {}, Object.entries(infoRows).map(([k, v]) => [h('dt', {}, k), h('dd', {}, v)]))),

      section('🪙 프로필',
        h('p', { class: 'small muted' }, `칩 ${p.chips} · 가면 ${p.masks.join(', ')} (착용 ${p.mask}) · 아이템 ${Object.values(p.inventory).reduce((a, b) => a + b, 0)}개`),
        h('div', { class: 'row' },
          btn('+100칩', act(() => updateProfile((x) => addChips(x, 100)), '+100칩')),
          btn('+1000칩', act(() => updateProfile((x) => addChips(x, 1000)), '+1000칩')),
          btn('칩 0', act(() => updateProfile((x) => ({ ...x, chips: 0 })), '칩 0'))),
        h('div', { class: 'row' },
          btn('아이템 전부 +5', act(() => updateProfile((x) => ({ ...x, inventory: Object.fromEntries(Object.keys(ITEMS).map((k) => [k, (x.inventory[k] || 0) + 5])) })), '아이템 지급')),
          btn('가면 전부 해금', act(() => updateProfile((x) => ({ ...x, masks: Object.keys(MASK_PRICES) })), '가면 해금'))),
        h('div', { class: 'row' },
          btn('프로필 초기화', act(() => { if (confirm('칩·아이템·가면·시즌을 초기화할까요?')) updateProfile(() => newProfile()); })),
          btn('전적 초기화', act(() => { if (confirm('자유 대전 전적을 지울까요?')) resetStats(); })),
          btn('재방문 기록 초기화', act(() => { try { localStorage.removeItem(META_KEY); } catch { /* 무시 */ } }, '다음 실행이 첫 방문으로 집계됩니다')))),

      section('🏆 시즌',
        h('p', { class: 'small muted' }, sv ? `시즌 ${sv.number} · ${sv.status} · 스테이지 ${sv.round + 1}/4 · 목숨 ${sv.lives} · ${sv.order.join(' → ')}` : '진행 중인 시즌 없음'),
        h('div', { class: 'row' },
          btn('새 시즌', act(() => updateProfile((x) => ({ ...x, season: S.createSeason(Math.random, (x.best.played || 0) + 1, ops.disabledGames) })), '새 시즌')),
          btn('시즌 삭제', act(() => updateProfile((x) => ({ ...x, season: null })), '시즌 삭제'))),
        sv && sv.status === 'playing' ? [
          h('div', { class: 'row' },
            [0, 1, 2, 3].map((r) => btn(`${r + 1}단계`, act(() => updateProfile((x) => ({ ...x, season: { ...x.season, round: r, inRound: false, pending: null } })), `스테이지 ${r + 1}로 이동`)))),
          h('div', { class: 'row' },
            btn('목숨 1', act(() => updateProfile((x) => ({ ...x, season: { ...x.season, lives: 1 } })))),
            btn('목숨 2', act(() => updateProfile((x) => ({ ...x, season: { ...x.season, lives: 2 } }))))),
        ] : null,
        h('a', { class: 'btn block', href: '#/season' }, '시즌 화면으로')),

      section('📢 운영 설정 (ops.json)',
        h('p', { class: 'small muted' }, ev ? `진행 중 이벤트: ${ev.name} (칩 ×${chipMultiplier(ops, today())})` : '진행 중 이벤트 없음'),
        h('pre', {}, JSON.stringify(ops, null, 2)),
        h('div', { class: 'row' },
          btn('다시 불러오기', async () => { await loadOps(); toast(`불러옴: ${opsInfo().source}`); draw(); }),
          btn(`닫은 공지 초기화${dismissedNotice() ? ` (${dismissedNotice()})` : ''}`, act(() => dismissNotice(null), '공지가 다시 보입니다'))),
        h('p', { class: 'small muted' }, '수정 방법: GitHub에서 brain-arena/ops.json을 고쳐 main에 반영하면 사용자 앱이 다음 실행 때 받아갑니다.')),

      section('📊 통계 이벤트 로그 (이 기기, 최근 60개)',
        eventLog().length
          ? h('ul', { class: 'log' }, eventLog().map((e) => h('li', {},
            h('span', { class: 'muted' }, e.at), h('span', {}, e.name), h('span', { class: e.sent ? 'ok' : 'skip' }, e.sent ? '전송' : `미전송: ${e.reason}`))))
          : h('p', { class: 'small muted' }, '아직 없음')),

      section('💾 데이터 백업·복원',
        h('p', { class: 'small muted' }, '기기를 바꾸거나 주소(도메인)를 옮길 때 쓰는 백업입니다. 내보낸 텍스트를 새 기기에서 붙여넣고 복원하세요.'),
        backup,
        h('div', { class: 'row' },
          btn('내보내기', () => {
            backup.value = exportData();
            backup.select();
            const copy = navigator.clipboard?.writeText(backup.value);
            if (copy) copy.then(() => toast('복사했습니다'), () => toast('선택된 텍스트를 직접 복사하세요'));
            else toast('선택된 텍스트를 직접 복사하세요');
          }),
          btn('복원', act(() => { if (!backup.value.trim()) throw new Error('붙여넣은 내용이 없습니다'); importData(backup.value); }, '복원했습니다'), true)),
        h('p', { class: 'small muted' }, `전적이 있는 게임: ${statGames()}개`)),

      h('div', { class: 'row' },
        btn('패널 닫기 (잠금)', () => { lockDev(); location.hash = '#/'; }),
        btn('로비로', () => { location.hash = '#/'; reroute?.(); })),
    ];
    replace(root, h('section', { class: 'dev' }, parts));
  }

  draw();
  return () => { alive = false; };
}
