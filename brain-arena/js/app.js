import { h, replace, removeOverlays } from './core/ui.js';
import { recordResult, summary, resetStats } from './core/storage.js';
import codebreaker from './screens/codebreaker.js';
import nim from './screens/nim.js';
import bid from './screens/bid.js';
import boxes from './screens/boxes.js';

// sw.js의 CACHE_VERSION과 반드시 같아야 한다 (tests/release.test.mjs가 검사).
export const APP_VERSION = '0.1.0';

const GAMES = [codebreaker, bid, boxes, nim];
const byId = Object.fromEntries(GAMES.map((g) => [g.id, g]));

const main = document.getElementById('app');
const titleEl = document.getElementById('title');
const backBtn = document.getElementById('back');
let cleanup = null;

function home() {
  titleEl.textContent = '브레인 아레나';
  backBtn.hidden = true;
  document.title = '브레인 아레나';
  replace(main,
    h('section', { class: 'home' },
      h('p', { class: 'lead' }, '혼자서는 AI와, 둘이서는 폰 하나로. 두뇌 대결을 시작하세요.'),
      h('ul', { class: 'game-list' }, GAMES.map((g) => {
        const t = summary(g.id);
        const played = t.win + t.loss + t.draw;
        return h('li', {},
          h('a', { class: 'game-card', href: `#/${g.id}` },
            h('span', { class: 'emoji', 'aria-hidden': 'true' }, g.emoji),
            h('span', { class: 'gc-body' },
              h('strong', {}, g.title),
              h('span', { class: 'muted' }, g.tagline),
              played ? h('span', { class: 'record' }, `vs AI ${t.win}승 ${t.loss}패 ${t.draw}무`) : null),
            h('span', { class: 'chev', 'aria-hidden': 'true' }, '›')));
      })),
      h('footer', { class: 'foot' },
        h('button', {
          class: 'link', type: 'button',
          onClick: () => { if (confirm('모든 전적을 지울까요?')) { resetStats(); home(); } },
        }, '전적 초기화'),
        h('p', { class: 'muted small' },
          '모든 게임은 고전 퍼블릭 도메인 게임을 바탕으로 새로 만든 오리지널 콘텐츠이며, 특정 방송 프로그램과 관련이 없습니다.'),
        h('p', { class: 'muted small' }, `v${APP_VERSION}`))));
}

function route() {
  cleanup?.();
  cleanup = null;
  removeOverlays();
  window.scrollTo(0, 0);
  const id = location.hash.replace(/^#\/?/, '');
  const g = byId[id];
  if (!g) { home(); return; }
  titleEl.textContent = `${g.emoji} ${g.title}`;
  document.title = `${g.title} · 브레인 아레나`;
  backBtn.hidden = false;
  main.replaceChildren();
  cleanup = g.mount(main, {
    once() {
      let done = false;
      return (mode, outcome) => { if (!done) { done = true; recordResult(g.id, mode, outcome); } };
    },
  });
}

backBtn.addEventListener('click', () => {
  if (history.length > 1) history.back(); else location.hash = '#/';
});
window.addEventListener('hashchange', route);
route();

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => { /* 오프라인 기능만 비활성 */ });
  });
}
