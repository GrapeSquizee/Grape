// 프레임워크 없는 작은 DOM 헬퍼 + 공통 UI 컴포넌트.

export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (v === true) el.setAttribute(k, '');
    else el.setAttribute(k, v);
  }
  append(el, children);
  return el;
}

function append(el, children) {
  for (const c of children.flat(Infinity)) {
    if (c == null || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
}

const SVG_NS = 'http://www.w3.org/2000/svg';
export function s(tag, attrs = {}, ...children) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else el.setAttribute(k, v);
  }
  append(el, children);
  return el;
}

export function replace(el, ...children) {
  el.replaceChildren();
  append(el, children);
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export const MODES = [
  { id: 'ai-easy', label: 'AI 쉬움' },
  { id: 'ai-normal', label: 'AI 보통' },
  { id: 'ai-hard', label: 'AI 어려움' },
  { id: 'pvp', label: '2인 (한 폰)' },
];

export const isAI = (mode) => mode.startsWith('ai-');
export const aiLevel = (mode) => mode.slice(3);

export function playerNames(mode) {
  return isAI(mode) ? ['나', 'AI'] : ['플레이어 1', '플레이어 2'];
}

/** 단일 선택 칩 그룹. */
export function chips({ label, options, value, onChange }) {
  let current = value;
  const buttons = options.map((o) => h('button', {
    class: 'chip', type: 'button', 'aria-pressed': String(o.id === current),
    onClick: () => {
      current = o.id;
      buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(options[i].id === current)));
      onChange?.(current);
    },
  }, o.label));
  return h('fieldset', { class: 'field' }, h('legend', {}, label), h('div', { class: 'chips' }, buttons));
}

/** 게임 시작 전 설정 화면. fields: [{key,label,options,value}] */
export function setupScreen({ game, fields, onStart }) {
  const values = Object.fromEntries(fields.map((f) => [f.key, f.value]));
  return h('section', { class: 'setup' },
    h('div', { class: 'card rules' },
      h('h2', {}, '규칙'),
      h('ol', {}, game.rules.map((r) => h('li', {}, r))),
    ),
    h('div', { class: 'card' },
      fields.map((f) => chips({ ...f, onChange: (v) => { values[f.key] = v; } })),
      h('button', { class: 'btn primary block', type: 'button', onClick: () => onStart({ ...values }) }, '게임 시작'),
    ),
  );
}

/** 한 폰 2인 모드: 숨겨야 하는 정보가 있을 때 화면을 가리고 다음 사람에게 넘긴다. */
export function handoff(title, message = '다른 사람은 화면을 보지 마세요.') {
  return new Promise((resolve) => {
    const btn = h('button', { class: 'btn primary block', type: 'button' }, '준비됐어요');
    const overlay = h('div', { class: 'handoff', role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
      h('div', { class: 'handoff-inner' },
        h('div', { class: 'handoff-icon', 'aria-hidden': 'true' }, '📱'),
        h('h2', {}, title),
        h('p', {}, message),
        btn,
      ));
    btn.addEventListener('click', () => { overlay.remove(); resolve(); });
    document.body.append(overlay);
    btn.focus();
  });
}

export function removeOverlays() {
  document.querySelectorAll('.handoff').forEach((el) => el.remove());
}

export function resultCard({ title, detail, tone = 'neutral', onRematch, onSetup }) {
  return h('div', { class: `card result ${tone}`, role: 'status' },
    h('h2', {}, title),
    detail ? h('p', {}, detail) : null,
    h('div', { class: 'row' },
      h('button', { class: 'btn primary', type: 'button', onClick: onRematch }, '다시 하기'),
      h('button', { class: 'btn', type: 'button', onClick: onSetup }, '설정 바꾸기'),
    ));
}

/** 결과 제목/톤: winner는 0|1|null, 관점은 플레이어 0(나). */
export function outcomeText(mode, winner) {
  const names = playerNames(mode);
  if (winner === null) return { title: '무승부', tone: 'neutral', outcome: 'draw' };
  if (isAI(mode)) {
    return winner === 0
      ? { title: '승리! 🎉', tone: 'good', outcome: 'win' }
      : { title: 'AI 승리', tone: 'bad', outcome: 'loss' };
  }
  return { title: `${names[winner]} 승리! 🎉`, tone: 'good', outcome: winner === 0 ? 'win' : 'loss' };
}

let toastTimer;
export function toast(msg) {
  let el = document.querySelector('.toast');
  if (!el) { el = h('div', { class: 'toast', role: 'alert' }); document.body.append(el); }
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 1800);
}
