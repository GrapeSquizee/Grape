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

// 가면에 새겨진 입매 (볼토 특유의 닫힌 입술, 표정에 따라 곡선만 바뀜)
const MOUTH = {
  neutral: () => s('path', { d: 'M54.5 66.5 Q60 68 65.5 66.5', class: 'dl-mouth' }),
  smile: () => s('path', { d: 'M53.5 65.5 Q60 70.5 66.5 65.5', class: 'dl-mouth' }),
  surprised: () => s('ellipse', { cx: 60, cy: 67, rx: 2.4, ry: 3.2, class: 'dl-mouth' }),
  smug: () => s('path', { d: 'M54 67 Q61 69 66.5 64.5', class: 'dl-mouth' }),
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
    s('rect', { x: 53, y: 76, width: 14, height: 10, fill: '#1c1826' }),
    // 머리 (가면 뒤로 보이는 머리카락과 두건)
    s('path', { d: 'M31 50 C27 24 43 12 60 12 C77 12 93 24 89 50 C87 60 84 66 80 70 L80 46 C80 32 72 22 60 22 C48 22 40 32 40 46 L40 70 C36 66 33 60 31 50Z', fill: '#0d0b12' }),
    // 볼토(전통 베네치아 전체 가면): 매끈한 상아빛 얼굴 + 금 장식
    s('path', {
      d: 'M60 19 C76 19 85 31 85 46 C85 62 75 79 60 80 C45 79 35 62 35 46 C35 31 44 19 60 19 Z',
      fill: `url(#${id}-mask)`, stroke: '#c9a227', 'stroke-width': 1.6,
    }),
    // 눈구멍
    s('path', { d: 'M42.5 42.5 Q50 36 57.5 42.5 Q50 47.5 42.5 42.5Z', fill: '#120f19' }),
    s('path', { d: 'M62.5 42.5 Q70 36 77.5 42.5 Q70 47.5 62.5 42.5Z', fill: '#120f19' }),
    // 금빛 눈썹 장식과 이마 보석
    s('path', { d: 'M41 38 Q50 31.5 58 36.5', class: 'dl-filigree' }),
    s('path', { d: 'M79 38 Q70 31.5 62 36.5', class: 'dl-filigree' }),
    s('path', { d: 'M60 24 L62.6 28 L60 32 L57.4 28 Z', fill: '#c9a227' }),
    s('circle', { cx: 60, cy: 28, r: 1.1, fill: '#c8243c' }),
    // 관자놀이 장식 (덩굴무늬)
    s('path', { d: 'M38 52 C35 48 36 43 40 42 C42 42 42 45 40 45', class: 'dl-filigree' }),
    s('path', { d: 'M82 52 C85 48 84 43 80 42 C78 42 78 45 80 45', class: 'dl-filigree' }),
    // 콧대 음영
    s('path', { d: 'M60 44 L58.2 56 Q60 58 61.8 56', class: 'dl-nose' }),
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
