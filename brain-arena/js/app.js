import { h, removeOverlays, replace } from './core/ui.js';
import { recordResult } from './core/storage.js';
import { getProfile, updateProfile, onProfileChange, today } from './core/profile.js';
import { sfx } from './core/fx.js';
import { track, trackVisit } from './core/analytics.js';
import { freePlayReward, addChips } from './logic/economy.js';
import { boostChips, isGameEnabled, activeEvent } from './logic/ops.js';
import { getOps, loadOps } from './core/ops.js';
import { dealerBar } from './core/dealer.js';
import { DEV_TOOLS } from './config.js';
import { mountDev, devUnlocked, unlockDev } from './screens/dev.js';
import { GAME_BY_ID } from './games.js';
import { mountLobby } from './screens/lobby.js';
import { mountSeason, markRoundEntered, markRoundPending, currentPreset } from './screens/season.js';
import { mountDealerRoom } from './screens/dealer-room.js';

// sw.js의 CACHE_VERSION, package.json의 version과 반드시 같아야 한다 (tests/release.test.mjs가 검사).
export const APP_VERSION = '0.7.0';

const main = document.getElementById('app');
const titleEl = document.getElementById('title');
const backBtn = document.getElementById('back');
const chipsEl = document.getElementById('chips');
const muteBtn = document.getElementById('mute');
let cleanup = null;
let inSeasonRound = false;
let roundSettled = false;
let prevPath = '';
let curPath = '';

// ---- 상단 바: 칩, 음소거 ----
function paintTopbar(p = getProfile()) {
  chipsEl.textContent = `🪙 ${p.chips}`;
  muteBtn.textContent = p.muted ? '🔇' : '🔊';
  muteBtn.setAttribute('aria-label', p.muted ? '소리 켜기' : '소리 끄기');
}
let lastChips = getProfile().chips;
onProfileChange((p) => {
  if (p.chips !== lastChips) {
    chipsEl.classList.remove('bump'); void chipsEl.offsetWidth; chipsEl.classList.add('bump');
    lastChips = p.chips;
  }
  paintTopbar(p);
});
muteBtn.addEventListener('click', () => { updateProfile((p) => ({ ...p, muted: !p.muted })); sfx('tap'); });
paintTopbar();
document.addEventListener('ba:tap', () => sfx('tap'));

function setTitle(text, showBack) {
  titleEl.textContent = text;
  backBtn.hidden = !showBack;
  document.title = text === '브레인 아레나' ? text : `${text} · 브레인 아레나`;
}

function gameCtx(gameId, { preset = null, initial = null } = {}) {
  return {
    preset,
    initial,
    /** 게임 한 판마다 호출 → 결과 정산 함수 (첫 호출만 효과) */
    settle() {
      let done = null;
      return (mode, outcome) => {
        if (done) return { ...done, first: false };
        recordResult(gameId, mode, outcome);
        track(`game-end/${gameId}/${preset ? 'season' : mode}/${outcome}`);
        let chips = 0;
        if (preset) {
          roundSettled = true;
          markRoundPending(outcome);
        } else {
          const base = freePlayReward(mode, outcome);
          chips = boostChips(base, getOps(), today());
          if (chips) updateProfile((p) => addChips(p, chips));
        }
        const ev = activeEvent(getOps(), today());
        done = { chips, event: chips && ev ? ev.name : null };
        return { ...done, first: true };
      };
    },
    exit() { location.replace('#/season'); },
  };
}

function route() {
  cleanup?.();
  cleanup = null;
  removeOverlays();
  window.scrollTo(0, 0);
  const path = location.hash.replace(/^#\/?/, '');
  if (path.split('/')[0] !== curPath.split('/')[0]) prevPath = curPath;
  curPath = path;
  const [a, b, c] = path.split('/');
  inSeasonRound = false;
  main.replaceChildren();

  // v0.1 주소 호환: #/codebreaker → #/play/codebreaker
  if (GAME_BY_ID[a]) { location.replace(`#/play/${a}`); return; }

  if (a === 'play' && GAME_BY_ID[b]) {
    const g = GAME_BY_ID[b];
    setTitle(`${g.emoji} ${g.title}`, true);
    if (!isGameEnabled(getOps(), g.id)) { maintenance(g); return; }
    track(`game-open/${g.id}`);
    cleanup = g.mount(main, gameCtx(g.id, { initial: c === 'practice' ? { mode: 'ai-easy' } : null }));
    return;
  }
  if (a === 'season' && b === 'round') {
    const preset = currentPreset();
    // 프리셋 없음, 또는 이미 진행 중이던 스테이지를 새로고침한 경우 → 허브에서 정산(기권)
    if (!preset || getProfile().season?.inRound || !isGameEnabled(getOps(), preset.game)) { location.replace('#/season'); return; }
    const g = GAME_BY_ID[preset.game];
    setTitle(`${g.emoji} ${g.title}`, true);
    inSeasonRound = true;
    roundSettled = false;
    markRoundEntered();
    cleanup = g.mount(main, gameCtx(g.id, { preset: { config: preset.config } }));
    return;
  }
  if (a === 'season') {
    setTitle('🏆 시즌', true);
    mountSeason(main);
    return;
  }
  if (a === 'dev') {
    if (!DEV_TOOLS || !devUnlocked()) { location.replace('#/'); return; }
    setTitle('🛠 개발자 패널', true);
    cleanup = mountDev(main, { version: APP_VERSION, reroute: route });
    return;
  }
  if (a === 'dealer') {
    setTitle('🚪 딜러룸', true);
    cleanup = mountDealerRoom(main, b);
    return;
  }
  setTitle('브레인 아레나', false);
  mountLobby(main);
  const ver = main.querySelector('.version');
  if (ver) {
    ver.append(`v${APP_VERSION}`);
    // 개발자 패널: 버전 글자 7번 탭 (배포판에서는 config.js의 DEV_TOOLS=false로 비활성)
    let taps = 0;
    let timer = null;
    if (DEV_TOOLS) ver.addEventListener('click', () => {
      taps += 1;
      clearTimeout(timer);
      timer = setTimeout(() => { taps = 0; }, 1500);
      if (taps >= 7) { taps = 0; unlockDev(); location.hash = '#/dev'; }
    });
  }
}

function maintenance(g) {
  const dealer = dealerBar(`${g.title}은(는) 지금 점검 중입니다. 다른 무대를 즐겨 주시죠.`, 'neutral');
  replace(main, h('section', { class: 'play' }, dealer.el,
    h('div', { class: 'card center' },
      h('h2', {}, '🛠 점검 중'),
      h('p', { class: 'muted' }, '더 나은 게임을 위해 잠시 손보고 있습니다.'),
      h('a', { class: 'btn primary block', href: '#/' }, '로비로'))));
}

backBtn.addEventListener('click', () => {
  if (inSeasonRound && !roundSettled && !confirm('지금 나가면 기권(패배)으로 처리되어 목숨을 잃습니다. 나갈까요?')) return;
  if (inSeasonRound) { location.replace('#/season'); return; }
  const path = location.hash.replace(/^#\/?/, '');
  // 시즌에서 딜러룸에 들렀다면 시즌으로, 그 외에는 로비로
  location.hash = path.startsWith('dealer') && prevPath.startsWith('season') ? '#/season' : '#/';
});
chipsEl.addEventListener('click', () => {
  if (inSeasonRound && !roundSettled) return; // 스테이지 도중 이탈 방지
  location.hash = '#/dealer/shop';
});
window.addEventListener('hashchange', route);
route();
trackVisit();
// 운영 설정(공지·점검·이벤트)은 화면을 먼저 그린 뒤 받아오고, 로비에 있으면 다시 그린다
loadOps().then(() => {
  const path = location.hash.replace(/^#\/?/, '');
  if (path === '' || (path.startsWith('play/') && !isGameEnabled(getOps(), path.split('/')[1]))) route();
});

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => { /* 오프라인 기능만 비활성 */ });
  });
}

