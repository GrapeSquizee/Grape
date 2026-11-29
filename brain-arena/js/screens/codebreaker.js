import * as L from '../logic/codebreaker.js';
import {
  h, replace, sleep, handoff, removeOverlays, MODES, isAI, aiLevel, playerNames, toast,
} from '../core/ui.js';
import { setupView, finishView, itemButton } from '../core/game-kit.js';
import { dealerBar } from '../core/dealer.js';
import { GAME_LINES } from '../core/dialogue.js';
import { sfx, vibrate } from '../core/fx.js';

const T = GAME_LINES.codebreaker;

const game = {
  id: 'codebreaker',
  title: '숫자 탐정',
  emoji: '🔢',
  tagline: '스트라이크·볼 힌트로 상대의 비밀 숫자를 먼저 맞혀라',
  rules: [
    '각자 서로 다른 숫자로 된 비밀 숫자(3~4자리)를 정합니다.',
    '번갈아 상대 숫자를 추리합니다. 숫자와 자리가 맞으면 S(스트라이크), 숫자만 맞으면 B(볼)입니다.',
    '먼저 모든 자리를 맞히면 승리. 선공이 맞혀도 후공에게 같은 횟수의 기회가 주어지고, 둘 다 맞히면 무승부입니다.',
    '각자 최대 10번까지 추리할 수 있습니다.',
  ],
  mount,
};
export default game;

function keypad({ length, submitLabel, onSubmit }) {
  let value = '';
  const slots = h('div', { class: 'slots', 'aria-live': 'polite' });
  const keys = L.DIGITS.map((d) => h('button', {
    class: 'key', type: 'button', 'aria-label': `숫자 ${d}`,
    onClick: () => { if (value.length < length && !value.includes(d)) { value += d; sfx('tap'); update(); } },
  }, d));
  const order = [1, 2, 3, 4, 5, 6, 7, 8, 9, 0].map((d) => keys[d]);
  const back = h('button', { class: 'key', type: 'button', 'aria-label': '지우기', onClick: () => { value = value.slice(0, -1); update(); } }, '⌫');
  const submit = h('button', {
    class: 'btn primary key-submit', type: 'button',
    onClick: () => {
      const err = L.validateCode(value, length);
      if (err) { toast(err); return; }
      const v = value;
      value = '';
      update();
      onSubmit(v);
    },
  }, submitLabel);

  function update() {
    replace(slots, Array.from({ length }, (_, i) => h('span', { class: `slot${value[i] ? ' filled' : ''}` }, value[i] ?? '')));
    keys.forEach((k, d) => { k.disabled = value.includes(String(d)) || value.length >= length; });
    back.disabled = value.length === 0;
    submit.disabled = value.length !== length;
  }
  update();
  return h('div', { class: 'keypad' }, slots, h('div', { class: 'keys' }, order, back, submit));
}

/** 숫자 메모판: 탭할 때마다 미정 → 없음(✕) → 있음(○) */
function memoBar(memo) {
  const label = ['', '✕', '○'];
  const cls = ['', 'out', 'in'];
  return h('div', { class: 'memo-wrap' },
    h('p', { class: 'memo-title' }, '📝 메모 — 탭하면 ✕(없음) → ○(있음)'),
    h('div', { class: 'memo', 'aria-label': '숫자 메모' },
      memo.map((st, d) => {
        const b = h('button', {
          class: `memo-key ${cls[st]}`, type: 'button', 'aria-label': `메모 ${d}`,
          onClick: () => {
            memo[d] = (memo[d] + 1) % 3;
            b.className = `memo-key ${cls[memo[d]]}`;
            b.lastChild.textContent = label[memo[d]];
          },
        }, h('span', {}, String(d)), h('small', {}, label[st]));
        return b;
      })));
}

function historyList(title, list, length, cls) {
  return h('div', { class: `history ${cls}` },
    h('h3', {}, title),
    list.length === 0 ? h('p', { class: 'muted small' }, '아직 없음') : null,
    h('ol', {},
      [...list].map((g, i) => ({ g, i })).reverse().map(({ g, i }) => h('li', { class: `${g.strike === length ? 'solved' : ''}${i === list.length - 1 ? ' fresh' : ''}` },
        h('span', { class: 'n' }, `${i + 1}`),
        h('span', { class: 'code' }, g.guess),
        h('span', { class: `res${g.strike === 0 && g.ball === 0 ? ' out' : ''}` }, g.strike === 0 && g.ball === 0 ? 'OUT' : `${g.strike}S ${g.ball}B`),
      ))));
}

function mount(root, ctx) {
  let alive = true;
  let config = { mode: 'ai-normal', length: '4', ...ctx.initial, ...ctx.preset?.config };

  const showSetup = () => replace(root, setupView({
    game,
    fields: [
      { key: 'mode', label: '상대', options: MODES, value: config.mode },
      { key: 'length', label: '자리 수', options: [{ id: '3', label: '3자리' }, { id: '4', label: '4자리' }], value: config.length },
    ],
    onStart: (v) => { config = v; start(); },
  }));

  function askSecret(title, dealer) {
    const length = Number(config.length);
    return new Promise((resolve) => {
      replace(root, h('section', { class: 'play' },
        dealer.el,
        h('div', { class: 'card' },
          h('h2', {}, title),
          h('p', { class: 'muted' }, `서로 다른 숫자 ${length}개를 고르세요. 상대가 이 숫자를 추리합니다.`),
          keypad({ length, submitLabel: '확정', onSubmit: resolve }),
          h('button', { class: 'btn block', type: 'button', onClick: () => resolve(L.makeSecret(Math.random, length)) }, '🎲 무작위로 정하기'),
        )));
    });
  }

  async function start() {
    removeOverlays();
    const settle = ctx.settle();
    const mode = config.mode;
    const length = Number(config.length);
    const names = playerNames(mode);
    const ai = isAI(mode) ? L.createCodeAI({ level: aiLevel(mode), length, rng: Math.random }) : null;
    const dealer = dealerBar('비밀 숫자를 정하시죠. 아무에게도 보여주지 마시고요.', 'smug');
    let m = L.createMatch({ length });
    const revealed = []; // 단서 카드로 공개된 AI 숫자 자리

    if (ai) {
      m = L.setSecret(m, 1, L.makeSecret(Math.random, length));
      m = L.setSecret(m, 0, await askSecret('내 비밀 숫자 정하기', dealer));
    } else {
      await handoff('플레이어 1 차례', '비밀 숫자를 정합니다. 플레이어 2는 보지 마세요.');
      if (!alive) return;
      m = L.setSecret(m, 0, await askSecret('플레이어 1 비밀 숫자', dealer));
      await handoff('플레이어 2에게 넘겨주세요', '비밀 숫자를 정합니다. 플레이어 1은 보지 마세요.');
      if (!alive) return;
      m = L.setSecret(m, 1, await askSecret('플레이어 2 비밀 숫자', dealer));
      await handoff('준비 완료', '이제 화면을 함께 봐도 됩니다. 플레이어 1부터 추리합니다.');
    }
    if (!alive) return;
    dealer.say(`${names[0]}부터 추리를 시작합니다. 행운을 빌죠.`, 'neutral');

    const memos = [Array(10).fill(0), Array(10).fill(0)];
    const board = h('section', { class: 'play' });
    replace(root, board);

    function react(p, r) {
      if (r.strike === length) return;
      if (r.strike === length - 1) {
        dealer.say(ai && p === 1 ? T.aiClose : T.close, 'surprised');
        sfx('good');
      } else if (r.strike === 0 && r.ball === 0 && (!ai || p === 0)) {
        dealer.say(T.out, 'smug');
      }
    }

    async function onGuess(g) {
      const p = m.turn;
      m = L.makeGuess(m, p, g);
      const r = m.guesses[p][m.guesses[p].length - 1];
      sfx(r.strike ? 'good' : 'select');
      vibrate(10);
      react(p, r);
      render();
      if (ai && !m.over && m.turn === 1) {
        await sleep(700);
        if (!alive) return;
        const ag = ai.nextGuess();
        m = L.makeGuess(m, 1, ag);
        const ar = m.guesses[1][m.guesses[1].length - 1];
        ai.feedback(ag, ar);
        react(1, ar);
        render();
      }
    }

    function useClue() {
      const c = L.revealClue(m.secrets[1], revealed, Math.random);
      if (!c) { toast('이미 모든 자리가 공개됐습니다.'); return false; }
      revealed.push(c.pos);
      setTimeout(render);
      return true;
    }

    function render() {
      const p = m.turn;
      const human = !ai || p === 0;
      const parts = [dealer.el];
      if (m.over) {
        parts.push(finishView({
          ctx, settle, mode, winner: m.winner, dealer,
          detail: `정답 — ${names[0]}: ${m.secrets[0]} · ${names[1]}: ${m.secrets[1]}`,
          onRematch: start, onSetup: showSetup,
        }));
      } else {
        parts.push(h('div', { class: `turn p${p + 1}` },
          `${names[p]}의 추리`, h('span', { class: 'muted' }, ` (${m.guesses[p].length + 1}/${m.maxTurns})`)));
      }
      if (ai) {
        parts.push(h('div', { class: 'secret-row' },
          h('span', {}, '내 숫자 ', h('strong', {}, m.secrets[0])),
          h('span', {}, 'AI 숫자 ', h('strong', { class: 'clue' },
            [...m.secrets[1]].map((d, i) => (revealed.includes(i) || m.over ? d : '•')).join(' ')))));
      }
      parts.push(h('div', { class: 'histories' },
        historyList(`${names[0]}의 추리`, m.guesses[0], length, 'p1'),
        historyList(`${names[1]}의 추리`, m.guesses[1], length, 'p2')));
      if (!m.over) {
        if (human) {
          if (ai) parts.push(h('div', { class: 'items' }, itemButton('clue', useClue, { dealer })));
          parts.push(memoBar(memos[p]));
          parts.push(keypad({ length, submitLabel: '추리', onSubmit: onGuess }));
        } else {
          parts.push(h('p', { class: 'thinking' }, 'AI가 생각 중…'));
        }
      }
      replace(board, parts);
    }
    render();
  }

  if (ctx.preset) start(); else showSetup();
  return () => { alive = false; removeOverlays(); };
}
