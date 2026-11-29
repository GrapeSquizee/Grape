// 연출: 합성 효과음(WebAudio, 음원 파일 없음), 진동, 폭죽, 라운드 인트로.
import { h } from './ui.js';
import { getProfile } from './profile.js';

let ac = null;
function audio() {
  if (!ac) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ac = new AC();
  }
  if (ac.state === 'suspended') ac.resume().catch(() => {});
  return ac;
}

function tone(ctx, { freq, dur = 0.12, type = 'sine', gain = 0.12, at = 0, slide = 0 }) {
  const t = ctx.currentTime + at;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

const PRESETS = {
  tap: [{ freq: 660, dur: 0.05, type: 'triangle', gain: 0.06 }],
  select: [{ freq: 520, dur: 0.06, type: 'triangle', gain: 0.07 }],
  chip: [{ freq: 1320, dur: 0.06, type: 'square', gain: 0.04 }, { freq: 1760, dur: 0.08, type: 'square', gain: 0.04, at: 0.06 }],
  reveal: [{ freq: 220, dur: 0.25, type: 'sawtooth', gain: 0.05, slide: 440 }],
  good: [{ freq: 784, dur: 0.1, type: 'triangle' }, { freq: 1046, dur: 0.14, type: 'triangle', at: 0.09 }],
  bad: [{ freq: 330, dur: 0.18, type: 'sawtooth', gain: 0.05, slide: -120 }],
  win: [523, 659, 784, 1046].map((f, i) => ({ freq: f, dur: 0.18, type: 'triangle', at: i * 0.1 })),
  lose: [392, 330, 262].map((f, i) => ({ freq: f, dur: 0.24, type: 'sawtooth', gain: 0.05, at: i * 0.16 })),
  round: [{ freq: 98, dur: 0.6, type: 'sine', gain: 0.2 }, { freq: 196, dur: 0.5, type: 'triangle', gain: 0.06, at: 0.02 }],
};

export function sfx(name) {
  if (getProfile().muted) return;
  try {
    const ctx = audio();
    if (!ctx) return;
    for (const t of PRESETS[name] || []) tone(ctx, t);
  } catch { /* 오디오 불가 환경 */ }
}

export function vibrate(pattern = 15) {
  if (getProfile().muted) return;
  try { navigator.vibrate?.(pattern); } catch { /* 미지원 */ }
}

const reduceMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export function confetti(count = 70) {
  if (reduceMotion()) return;
  const colors = ['#d4af37', '#f5d77a', '#c8243c', '#4f8cff', '#f1ede4'];
  const layer = h('div', { class: 'confetti', 'aria-hidden': 'true' });
  for (let i = 0; i < count; i++) {
    const piece = h('i', {
      style: {
        left: `${Math.random() * 100}%`,
        background: colors[i % colors.length],
        animationDelay: `${Math.random() * 0.4}s`,
        animationDuration: `${1.6 + Math.random() * 1.2}s`,
        transform: `rotate(${Math.random() * 360}deg)`,
      },
    });
    layer.append(piece);
  }
  document.body.append(layer);
  setTimeout(() => layer.remove(), 3200);
}

/** 라운드 인트로 오버레이. 탭하거나 잠시 후 자동으로 닫힘 */
export function roundIntro(kicker, title, sub = '') {
  sfx('round');
  vibrate([20, 60, 20]);
  return new Promise((resolve) => {
    const el = h('div', { class: 'round-intro', role: 'dialog', 'aria-label': `${kicker} ${title}` },
      h('p', { class: 'ri-kicker' }, kicker),
      h('h2', { class: 'ri-title' }, title),
      sub ? h('p', { class: 'ri-sub' }, sub) : null);
    let closed = false;
    const close = () => { if (closed) return; closed = true; el.remove(); resolve(); };
    el.addEventListener('click', close);
    document.body.append(el);
    setTimeout(close, reduceMotion() ? 900 : 1900);
  });
}
