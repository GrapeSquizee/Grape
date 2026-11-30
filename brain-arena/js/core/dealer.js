// 딜러 '베일(VEIL)': 가면 쓴 오리지널 진행자 캐릭터 (SVG로 직접 그림). 가면은 바꿔 쓸 수 있다.
import { h, s } from './ui.js';
import { sfx } from './fx.js';
import { getProfile } from './profile.js';
import { MASK_PRICES } from '../logic/economy.js';

export const DEALER_NAME = '딜러 베일';

let uid = 0;

// ---------------------------------------------------------------------------
// 가면 정의: head(id) → 머리·가면 요소, eyes[mood]() / mouth[mood]() → 표정 요소
// 모든 디자인은 오리지널 또는 전통(퍼블릭 도메인) 양식. 특정 작품·아티스트의 고유 디자인은 쓰지 않는다.
// ---------------------------------------------------------------------------

/** 볼토: 전통 베네치아 전체 가면 */
const VOLTO = {
  defs: (id) => [s('linearGradient', { id: `${id}-mask`, x1: 0, y1: 0, x2: 0, y2: 1 },
    s('stop', { offset: '0%', 'stop-color': '#fbf7ef' }),
    s('stop', { offset: '100%', 'stop-color': '#cfc6b4' }))],
  head: (id) => [
    s('path', { d: 'M31 50 C27 24 43 12 60 12 C77 12 93 24 89 50 C87 60 84 66 80 70 L80 46 C80 32 72 22 60 22 C48 22 40 32 40 46 L40 70 C36 66 33 60 31 50Z', fill: '#0d0b12' }),
    s('path', { d: 'M60 19 C76 19 85 31 85 46 C85 62 75 79 60 80 C45 79 35 62 35 46 C35 31 44 19 60 19 Z', fill: `url(#${id}-mask)`, stroke: '#c9a227', 'stroke-width': 1.6 }),
    s('path', { d: 'M42.5 42.5 Q50 36 57.5 42.5 Q50 47.5 42.5 42.5Z', fill: '#120f19' }),
    s('path', { d: 'M62.5 42.5 Q70 36 77.5 42.5 Q70 47.5 62.5 42.5Z', fill: '#120f19' }),
    s('path', { d: 'M41 38 Q50 31.5 58 36.5', class: 'dl-filigree' }),
    s('path', { d: 'M79 38 Q70 31.5 62 36.5', class: 'dl-filigree' }),
    s('path', { d: 'M60 24 L62.6 28 L60 32 L57.4 28 Z', fill: '#c9a227' }),
    s('circle', { cx: 60, cy: 28, r: 1.1, fill: '#c8243c' }),
    s('path', { d: 'M38 52 C35 48 36 43 40 42 C42 42 42 45 40 45', class: 'dl-filigree' }),
    s('path', { d: 'M82 52 C85 48 84 43 80 42 C78 42 78 45 80 45', class: 'dl-filigree' }),
    s('path', { d: 'M60 44 L58.2 56 Q60 58 61.8 56', class: 'dl-nose' }),
  ],
  eyes: {
    neutral: () => [s('path', { d: 'M44 43 Q50 38.5 56 43 Q50 46.5 44 43Z', class: 'dl-eye' }), s('path', { d: 'M64 43 Q70 38.5 76 43 Q70 46.5 64 43Z', class: 'dl-eye' })],
    smile: () => [s('path', { d: 'M44 44.5 Q50 38 56 44.5', class: 'dl-eye-line' }), s('path', { d: 'M64 44.5 Q70 38 76 44.5', class: 'dl-eye-line' })],
    surprised: () => [s('circle', { cx: 50, cy: 43, r: 3.8, class: 'dl-eye' }), s('circle', { cx: 70, cy: 43, r: 3.8, class: 'dl-eye' })],
    smug: () => [s('path', { d: 'M44 43 Q50 38.5 56 43 Q50 46.5 44 43Z', class: 'dl-eye' }), s('path', { d: 'M64 43.5 Q70 41 76 42', class: 'dl-eye-line' })],
  },
  mouth: {
    neutral: () => [s('path', { d: 'M54.5 66.5 Q60 68 65.5 66.5', class: 'dl-mouth' })],
    smile: () => [s('path', { d: 'M53.5 65.5 Q60 70.5 66.5 65.5', class: 'dl-mouth' })],
    surprised: () => [s('ellipse', { cx: 60, cy: 67, rx: 2.4, ry: 3.2, class: 'dl-mouth' })],
    smug: () => [s('path', { d: 'M54 67 Q61 69 66.5 64.5', class: 'dl-mouth' })],
  },
};

/** 하회탈(양반): 한국 전통 탈. 초승달 눈, 이마 주름, 분리된 턱. 갓을 씀 */
const HAHOE_CHIN = (drop) => [
  s('path', { d: `M46 ${66 + drop} Q60 ${71 + drop} 74 ${66 + drop} Q73 ${78 + drop} 60 ${81 + drop} Q47 ${78 + drop} 46 ${66 + drop}Z`, class: 'hh-chin' }),
  drop > 0 ? s('path', { d: `M47 65.5 Q60 70 73 65.5 L73 ${66 + drop} Q60 ${71 + drop} 47 ${66 + drop}Z`, fill: '#2a1a10' }) : null,
];
const HAHOE = {
  defs: (id) => [s('radialGradient', { id: `${id}-wood`, cx: '45%', cy: '40%', r: '70%' },
    s('stop', { offset: '0%', 'stop-color': '#e8c48e' }),
    s('stop', { offset: '100%', 'stop-color': '#a8763f' }))],
  head: (id) => [
    // 갓 (챙 + 모자 꼭대기)
    s('ellipse', { cx: 60, cy: 25, rx: 40, ry: 6, class: 'hh-gat-brim' }),
    s('path', { d: 'M45 25 L47 9 Q60 6 73 9 L75 25 Z', class: 'hh-gat' }),
    s('path', { d: 'M38 33 Q36 60 50 82', class: 'hh-strap' }),
    s('path', { d: 'M82 33 Q84 60 70 82', class: 'hh-strap' }),
    // 얼굴 (턱 위쪽)
    s('path', { d: 'M60 26 C77 26 85 36 85 48 C85 58 80 64 74 66 Q60 70 46 66 C40 64 35 58 35 48 C35 36 43 26 60 26Z', fill: `url(#${id}-wood)`, stroke: '#7a5228', 'stroke-width': 1.2 }),
    // 이마 주름
    s('path', { d: 'M47 33 Q60 29 73 33', class: 'hh-line' }),
    s('path', { d: 'M49 36.5 Q60 33 71 36.5', class: 'hh-line' }),
    // 볼 (도톰한 광대)
    s('ellipse', { cx: 44, cy: 54, rx: 6, ry: 4.5, fill: 'rgb(170 90 50 / 28%)' }),
    s('ellipse', { cx: 76, cy: 54, rx: 6, ry: 4.5, fill: 'rgb(170 90 50 / 28%)' }),
    // 코 (둥글고 큰 코)
    s('path', { d: 'M58 44 Q56 53 54.5 56 Q60 60 65.5 56 Q64 53 62 44', class: 'hh-nose' }),
    // 눈썹
    s('path', { d: 'M41 41 Q48 37 55 40', class: 'hh-brow' }),
    s('path', { d: 'M79 41 Q72 37 65 40', class: 'hh-brow' }),
  ],
  eyes: {
    neutral: () => [s('path', { d: 'M42 46 Q49 41 56 46', class: 'hh-eye' }), s('path', { d: 'M64 46 Q71 41 78 46', class: 'hh-eye' })],
    smile: () => [s('path', { d: 'M42 47 Q49 40 56 47', class: 'hh-eye' }), s('path', { d: 'M64 47 Q71 40 78 47', class: 'hh-eye' })],
    surprised: () => [s('path', { d: 'M43 45 Q49 39 55 45', class: 'hh-eye thin' }), s('path', { d: 'M65 45 Q71 39 77 45', class: 'hh-eye thin' })],
    smug: () => [s('path', { d: 'M42 47 Q49 40 56 47', class: 'hh-eye' }), s('path', { d: 'M64 45 L78 44', class: 'hh-eye' })],
  },
  // 하회탈은 턱이 따로 움직인다: 표정에 따라 턱이 내려가며 입이 벌어짐
  mouth: {
    neutral: () => [...HAHOE_CHIN(0), s('path', { d: 'M48 63 Q60 68 72 63', class: 'hh-mouth' })],
    smile: () => [...HAHOE_CHIN(1.5), s('path', { d: 'M47 62 Q60 69 73 62', class: 'hh-mouth' })],
    surprised: () => [...HAHOE_CHIN(5), s('path', { d: 'M49 63 Q60 66 71 63', class: 'hh-mouth' })],
    smug: () => [...HAHOE_CHIN(0.5), s('path', { d: 'M48 64 Q62 67 72 61', class: 'hh-mouth' })],
  },
};

/** LED 바이저 헬멧: 오리지널 디자인. 크롬 헬멧 + 둥근 안테나 + LED 점 화면 표정 */
const dots = (pts) => pts.map(([x, y]) => s('circle', { cx: x, cy: y, r: 1.35, class: 'dl-led' }));
const arc = (cx, cy, w, hgt, n = 5) => Array.from({ length: n }, (_, i) => {
  const t = i / (n - 1);
  return [cx - w / 2 + w * t, cy - hgt * Math.sin(Math.PI * t)];
});
const ring = (cx, cy, r, n = 8) => Array.from({ length: n }, (_, i) => [cx + r * Math.cos((i / n) * 2 * Math.PI), cy + r * Math.sin((i / n) * 2 * Math.PI)]);
const line = (x1, y1, x2, y2, n = 5) => Array.from({ length: n }, (_, i) => [x1 + ((x2 - x1) * i) / (n - 1), y1 + ((y2 - y1) * i) / (n - 1)]);
const VISOR = {
  defs: (id) => [s('linearGradient', { id: `${id}-chrome`, x1: 0, y1: 0, x2: 1, y2: 1 },
    s('stop', { offset: '0%', 'stop-color': '#5b6170' }),
    s('stop', { offset: '45%', 'stop-color': '#23262f' }),
    s('stop', { offset: '100%', 'stop-color': '#0c0d12' }))],
  head: (id) => [
    s('line', { x1: 60, y1: 15, x2: 60, y2: 6, stroke: '#8f96a6', 'stroke-width': 1.6 }),
    s('circle', { cx: 60, cy: 5, r: 2.6, class: 'dl-led-bulb' }),
    s('path', { d: 'M60 15 C79 15 88 30 88 48 C88 66 78 80 60 81 C42 80 32 66 32 48 C32 30 41 15 60 15Z', fill: `url(#${id}-chrome)`, stroke: '#9aa0ae', 'stroke-width': 1 }),
    s('path', { d: 'M44 22 Q52 17 62 17', stroke: 'rgb(255 255 255 / 45%)', 'stroke-width': 2, fill: 'none', 'stroke-linecap': 'round' }),
    s('circle', { cx: 32.5, cy: 50, r: 5, fill: '#1a1c22', stroke: '#c9a227', 'stroke-width': 1.4 }),
    s('circle', { cx: 87.5, cy: 50, r: 5, fill: '#1a1c22', stroke: '#c9a227', 'stroke-width': 1.4 }),
    s('rect', { x: 38, y: 34, width: 44, height: 36, rx: 14, fill: '#050608', stroke: '#2d313c', 'stroke-width': 1.5 }),
  ],
  eyes: {
    neutral: () => [...dots(line(44, 46, 54, 46)), ...dots(line(66, 46, 76, 46))],
    smile: () => [...dots(arc(49, 47, 10, 5)), ...dots(arc(71, 47, 10, 5))],
    surprised: () => [...dots(ring(49, 45, 4)), ...dots(ring(71, 45, 4))],
    smug: () => [...dots(line(44, 46, 54, 46)), ...dots(line(66, 47, 76, 44))],
  },
  mouth: {
    neutral: () => dots(line(53, 61, 67, 61, 6)),
    smile: () => dots(arc(60, 59, 14, -4, 6)),
    surprised: () => dots(ring(60, 61, 2.6, 6)),
    smug: () => dots(line(53, 62, 67, 59, 6)),
  },
};

export const MASKS = {
  volto: { name: '볼토', desc: '베네치아 전통 전체 가면', price: MASK_PRICES.volto, draw: VOLTO },
  hahoe: { name: '하회탈', desc: '웃는 양반탈과 갓. 턱이 움직이는 전통 탈', price: MASK_PRICES.hahoe, draw: HAHOE },
  visor: { name: 'LED 바이저', desc: '크롬 헬멧과 LED 점 화면 표정', price: MASK_PRICES.visor, draw: VISOR },
};

/** 딜러 SVG. mood: neutral | smile | surprised | smug, mask: MASKS 키 (기본: 프로필에 장착된 가면) */
export function dealerSvg(mood = 'neutral', { size = 64, spotlight = true, mask } = {}) {
  const id = `dl${++uid}`;
  const key = mask || getProfile().mask || 'volto';
  const M = (MASKS[key] || MASKS.volto).draw;
  const face = s('g', { class: 'dl-face' });
  const svgEl = s('svg', { viewBox: '0 0 120 120', width: size, height: size, class: `dealer-svg mask-${key}`, role: 'img', 'aria-label': DEALER_NAME },
    s('defs', {},
      s('radialGradient', { id: `${id}-spot`, cx: '50%', cy: '35%', r: '65%' },
        s('stop', { offset: '0%', 'stop-color': '#f5d77a', 'stop-opacity': '0.35' }),
        s('stop', { offset: '100%', 'stop-color': '#f5d77a', 'stop-opacity': '0' })),
      ...M.defs(id)),
    spotlight ? s('circle', { cx: 60, cy: 60, r: 60, fill: `url(#${id}-spot)` }) : null,
    // 정장 (모든 가면 공통)
    s('path', { d: 'M12 120 C16 93 37 84 60 84 C83 84 104 93 108 120 Z', fill: '#14121c' }),
    s('path', { d: 'M48 85 L60 110 L72 85 Z', fill: '#efe9dc' }),
    s('path', { d: 'M45 85 L60 113 L51 120 L33 93 Z', fill: '#25202f' }),
    s('path', { d: 'M75 85 L60 113 L69 120 L87 93 Z', fill: '#25202f' }),
    s('path', { d: 'M51 91 L60 95.5 L69 91 L69 100 L60 96.5 L51 100 Z', fill: '#c8243c' }),
    s('circle', { cx: 60, cy: 96, r: 1.8, fill: '#8e1428' }),
    s('rect', { x: 53, y: 76, width: 14, height: 10, fill: '#1c1826' }),
    ...M.head(id),
    face);
  const setMood = (m) => {
    const eyes = M.eyes[m] || M.eyes.neutral;
    const mouth = M.mouth[m] || M.mouth.neutral;
    face.replaceChildren(...eyes(), ...mouth().filter(Boolean));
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
