import { removeOverlays } from './core/ui.js';
import { recordResult } from './core/storage.js';
import { getProfile, updateProfile, onProfileChange } from './core/profile.js';
import { sfx } from './core/fx.js';
import { track, trackVisit } from './core/analytics.js';
import { freePlayReward, addChips } from './logic/economy.js';
import { GAME_BY_ID } from './games.js';
import { mountLobby } from './screens/lobby.js';
import { mountSeason, markRoundEntered, markRoundPending, currentPreset } from './screens/season.js';
import { mountDealerRoom } from './screens/dealer-room.js';

// sw.js의 CACHE_VERSION, package.json의 version과 반드시 같아야 한다 (tests/release.test.mjs가 검사).
export const APP_VERSION = '0.6.1';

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
          chips = freePlayReward(mode, outcome);
          if (chips) updateProfile((p) => addChips(p, chips));
        }
        done = { chips };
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
    track(`game-open/${g.id}`);
    cleanup = g.mount(main, gameCtx(g.id, { initial: c === 'practice' ? { mode: 'ai-easy' } : null }));
    return;
  }
  if (a === 'season' && b === 'round') {
    const preset = currentPreset();
    // 프리셋 없음, 또는 이미 진행 중이던 스테이지를 새로고침한 경우 → 허브에서 정산(기권)
    if (!preset || getProfile().season?.inRound) { location.replace('#/season'); return; }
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
  if (a === 'dealer') {
    setTitle('🚪 딜러룸', true);
    cleanup = mountDealerRoom(main, b);
    return;
  }
  setTitle('브레인 아레나', false);
  mountLobby(main);
  main.querySelector('.version')?.append(`v${APP_VERSION}`);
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

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => { /* 오프라인 기능만 비활성 */ });
  });
}

