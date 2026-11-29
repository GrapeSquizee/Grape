// 딜러 '베일(VEIL)': 가면 쓴 오리지널 진행자 캐릭터 (SVG로 직접 그림).
import { h, s } from './ui.js';
import { sfx } from './fx.js';

export const DEALER_NAME = '딜러 베일';

let uid = 0;

const EYES = {
  neutral: () => [
    s('path', { d: 'M44 43 Q50 38.5 56 43 Q50 46.5 44 43Z', class: 'dl-eye' }),
    s('path', { d: 'M64 43 Q70 38.5 76 43 Q70 46.5 64 43Z', class: 'dl-eye' }),
  ],
  smile: () => [
    s('path', { d: 'M44 44.5 Q50 38 56 44.5', class: 'dl-eye-line' }),
    s('path', { d: 'M64 44.5 Q70 38 76 44.5', class: 'dl-eye-line' }),
  ],
  surprised: () => [
    s('circle', { cx: 50, cy: 43, r: 3.8, class: 'dl-eye' }),
    s('circle', { cx: 70, cy: 43, r: 3.8, class: 'dl-eye' }),
  ],
  smug: () => [
    s('path', { d: 'M44 43 Q50 38.5 56 43 Q50 46.5 44 43Z', class: 'dl-eye' }),
    s('path', { d: 'M64 43.5 Q70 41 76 42', class: 'dl-eye-line' }),
  ],
};

const MOUTH = {
  neutral: () => s('path', { d: 'M54 69 L66 69', class: 'dl-mouth' }),
  smile: () => s('path', { d: 'M52 67 Q60 74.5 68 67', class: 'dl-mouth' }),
  surprised: () => s('ellipse', { cx: 60, cy: 70, rx: 3, ry: 4, class: 'dl-mouth' }),
  smug: () => s('path', { d: 'M53 69.5 Q62 72 68 65.5', class: 'dl-mouth' }),
};

/** 딜러 SVG. mood: neutral | smile | surprised | smug */
export function dealerSvg(mood = 'neutral', { size = 64, spotlight = true } = {}) {
  const id = `dl${++uid}`;
  const face = s('g', { class: 'dl-face' });
  const svgEl = s('svg', { viewBox: '0 0 120 120', width: size, height: size, class: 'dealer-svg', role: 'img', 'aria-label': DEALER_NAME },
    s('defs', {},
      s('radialGradient', { id: `${id}-spot`, cx: '50%', cy: '35%', r: '65%' },
        s('stop', { offset: '0%', 'stop-color': '#f5d77a', 'stop-opacity': '0.35' }),
        s('stop', { offset: '100%', 'stop-color': '#f5d77a', 'stop-opacity': '0' })),
      s('linearGradient', { id: `${id}-mask`, x1: 0, y1: 0, x2: 0, y2: 1 },
        s('stop', { offset: '0%', 'stop-color': '#fbf7ef' }),
        s('stop', { offset: '100%', 'stop-color': '#cfc6b4' }))),
    spotlight ? s('circle', { cx: 60, cy: 60, r: 60, fill: `url(#${id}-spot)` }) : null,
    // 정장
    s('path', { d: 'M12 120 C16 93 37 84 60 84 C83 84 104 93 108 120 Z', fill: '#14121c' }),
    s('path', { d: 'M48 85 L60 110 L72 85 Z', fill: '#efe9dc' }),
    s('path', { d: 'M45 85 L60 113 L51 120 L33 93 Z', fill: '#25202f' }),
    s('path', { d: 'M75 85 L60 113 L69 120 L87 93 Z', fill: '#25202f' }),
    s('path', { d: 'M51 91 L60 95.5 L69 91 L69 100 L60 96.5 L51 100 Z', fill: '#c8243c' }),
    s('circle', { cx: 60, cy: 96, r: 1.8, fill: '#8e1428' }),
    s('rect', { x: 53, y: 74, width: 14, height: 12, fill: '#1c1826' }),
    // 머리
    s('ellipse', { cx: 60, cy: 50, rx: 24, ry: 29, fill: '#221d2d' }),
    s('path', { d: 'M35 46 C33 26 46 17 60 17 C76 17 88 26 85 46 C82 34 72 27 60 27 C48 27 38 34 35 46Z', fill: '#0d0b12' }),
    // 가면
    s('path', {
      d: 'M35.5 44 C35.5 30 47 24.5 60 24.5 C73 24.5 84.5 30 84.5 44 C84.5 54 76.5 60 66.5 58 L60 53.5 L53.5 58 C43.5 60 35.5 54 35.5 44Z',
      fill: `url(#${id}-mask)`, stroke: '#c9a227', 'stroke-width': 1.6,
    }),
    s('path', { d: 'M60 27.5 L62.5 31 L60 34.5 L57.5 31 Z', fill: '#c9a227' }),
    s('path', { d: 'M39 38 Q41 33 46 32', class: 'dl-filigree' }),
    s('path', { d: 'M81 38 Q79 33 74 32', class: 'dl-filigree' }),
    face);
  const setMood = (m) => {
    face.replaceChildren(...(EYES[m] || EYES.neutral)(), (MOUTH[m] || MOUTH.neutral)());
  };
  setMood(mood);
  svgEl.setMood = setMood;
  return svgEl;
}

const reduceMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** 타자기 효과로 텍스트 출력. 반환된 함수를 호출하면 즉시 완료 */
function typeInto(el, text) {
  if (el._typing) clearInterval(el._typing);
  if (reduceMotion()) { el.textContent = text; return () => {}; }
  let i = 0;
  el.textContent = '';
  el._typing = setInterval(() => {
    i += 1;
    el.textContent = text.slice(0, i);
    if (i >= text.length) { clearInterval(el._typing); el._typing = null; }
  }, 28);
  return () => { clearInterval(el._typing); el._typing = null; el.textContent = text; };
}

/** 화면 상단 딜러 말풍선 바 */
export function dealerBar(text = '', mood = 'neutral') {
  const avatar = dealerSvg(mood, { size: 56 });
  const textEl = h('p', { class: 'bubble-text', 'aria-live': 'polite' });
  const el = h('div', { class: 'dealer-bar' },
    h('div', { class: 'dealer-avatar' }, avatar),
    h('div', { class: 'bubble' }, h('span', { class: 'bubble-name' }, DEALER_NAME), textEl));
  const api = {
    el,
    say(t, m = 'neutral') {
      avatar.setMood(m);
      el.classList.remove('pop');
      void el.offsetWidth; // 애니메이션 재시작
      el.classList.add('pop');
      typeInto(textEl, t);
    },
  };
  if (text) api.say(text, mood);
  return api;
}

/**
 * 전체 화면 컷신. lines: [{ text, mood }]. 탭하면 다음 대사, '건너뛰기'로 종료.
 */
export function cutscene(lines, { title } = {}) {
  return new Promise((resolve) => {
    let i = 0;
    let finishTyping = () => {};
    const avatar = dealerSvg(lines[0]?.mood, { size: 180 });
    const textEl = h('p', { class: 'cs-text' });
    const hint = h('p', { class: 'cs-hint' }, '화면을 탭하세요');
    const done = () => { overlay.remove(); resolve(); };
    const skip = h('button', { class: 'cs-skip', type: 'button', onClick: (e) => { e.stopPropagation(); done(); } }, '건너뛰기 ›');
    const overlay = h('div', { class: 'cutscene', role: 'dialog', 'aria-modal': 'true', 'aria-label': title || DEALER_NAME },
      skip,
      title ? h('p', { class: 'cs-title' }, title) : null,
      h('div', { class: 'cs-dealer' }, avatar),
      h('div', { class: 'cs-bubble' }, h('span', { class: 'bubble-name' }, DEALER_NAME), textEl),
      hint);
    const show = () => {
      const line = lines[i];
      avatar.setMood(line.mood || 'neutral');
      finishTyping = typeInto(textEl, line.text);
      hint.textContent = i === lines.length - 1 ? '탭하여 시작' : '탭하여 계속';
    };
    overlay.addEventListener('click', () => {
      if (textEl._typing) { finishTyping(); return; }
      sfx('tap');
      i += 1;
      if (i >= lines.length) done(); else show();
    });
    document.body.append(overlay);
    skip.focus();
    show();
  });
}
