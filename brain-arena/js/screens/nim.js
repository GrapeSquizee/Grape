import * as L from '../logic/nim.js';
import { randInt } from '../core/rng.js';
import {
  h, replace, sleep, removeOverlays, MODES, isAI, aiLevel, playerNames,
} from '../core/ui.js';
import { setupView, finishView, itemButton } from '../core/game-kit.js';
import { dealerBar } from '../core/dealer.js';
import { GAME_LINES } from '../core/dialogue.js';
import { sfx, vibrate } from '../core/fx.js';

const T = GAME_LINES.nim;

const game = {
  id: 'nim',
  title: '마지막 한 수',
  emoji: '🪨',
  tagline: '돌 무더기 가져가기 — 수학으로 이기는 게임',
  rules: [
    '번갈아 한 무더기를 골라 돌을 1개 이상 원하는 만큼 가져갑니다.',
    '기본 규칙: 마지막 돌을 가져가는 사람이 승리합니다.',
    '역규칙: 마지막 돌을 가져가는 사람이 패배합니다.',
    '돌을 탭하면 그 돌부터 오른쪽 끝까지 선택됩니다.',
  ],
  mount,
};
export default game;

const PILE_NAMES = 'ABCDEFG';
const PRESETS = { '345': [3, 4, 5], '1357': [1, 3, 5, 7] };

function mount(root, ctx) {
  let alive = true;
  let config = { mode: 'ai-normal', preset: '345', rule: 'normal', ...ctx.initial, ...ctx.preset?.config };

  const showSetup = () => replace(root, setupView({
    game,
    fields: [
      { key: 'mode', label: '상대', options: MODES, value: config.mode },
      { key: 'preset', label: '무더기', options: [{ id: '345', label: '3·4·5' }, { id: '1357', label: '1·3·5·7' }, { id: 'random', label: '무작위' }], value: config.preset },
      { key: 'rule', label: '규칙', options: [{ id: 'normal', label: '마지막 = 승리' }, { id: 'misere', label: '마지막 = 패배' }], value: config.rule },
    ],
    onStart: (v) => { config = v; start(); },
  }));

  function start() {
    removeOverlays();
    const settle = ctx.settle();
    const mode = config.mode;
    const names = playerNames(mode);
    const piles = PRESETS[config.preset] ?? Array.from({ length: 3 + randInt(Math.random, 2) }, () => 1 + randInt(Math.random, 7));
    let s = L.createNim({ piles, misere: config.rule === 'misere' });
    let sel = null; // { pile, from }
    let taking = null; // 사라지는 중인 선택
    let hint = null; // 귓속말 추천 수
    let busy = false;
    const dealer = dealerBar(s.misere ? T.misere : T.intro, s.misere ? 'smug' : 'neutral');
    const board = h('section', { class: 'play' });
    replace(root, board);

    const describe = (mv) => `${names[mv.player]}: ${PILE_NAMES[mv.pile]} 무더기에서 ${mv.count}개`;

    async function commit(pile, count) {
      busy = true;
      taking = { pile, from: s.piles[pile] - count };
      sel = null;
      hint = null;
      sfx('select');
      vibrate(12);
      render();
      await sleep(320);
      if (!alive) return;
      s = L.applyMove(s, pile, count);
      taking = null;
      busy = false;
      render();
      if (isAI(mode) && !s.over && s.turn === 1) {
        busy = true;
        render();
        await sleep(500);
        if (!alive) return;
        const mv = L.aiMove(s, aiLevel(mode), Math.random);
        sel = { pile: mv.pile, from: s.piles[mv.pile] - mv.count };
        render();
        await sleep(650);
        if (!alive) return;
        await commit(mv.pile, mv.count);
      }
    }

    function useWhisper() {
      const mv = L.optimalMove(s.piles, s.misere);
      if (mv) {
        hint = mv;
        dealer.say(`(속닥) 지금은 유리합니다. ${PILE_NAMES[mv.pile]} 무더기에서 ${mv.count}개를 가져가 보시죠.`, 'smug');
        sel = { pile: mv.pile, from: s.piles[mv.pile] - mv.count };
      } else {
        dealer.say('(속닥) 지금 국면은 불리합니다. 조금씩 가져가며 상대의 실수를 기다리시죠.', 'neutral');
      }
      setTimeout(render);
      return 'quiet';
    }

    function render() {
      const human = !isAI(mode) || s.turn === 0;
      const parts = [dealer.el];
      if (s.over) {
        parts.push(finishView({
          ctx, settle, mode, winner: s.winner, dealer,
          detail: s.misere ? '마지막 돌을 가져간 쪽이 졌습니다.' : '마지막 돌을 가져간 쪽이 이겼습니다.',
          onRematch: start, onSetup: showSetup,
        }));
      } else {
        parts.push(h('div', { class: `turn p${s.turn + 1}` }, busy && !human ? 'AI가 생각 중…' : `${names[s.turn]} 차례`));
      }
      parts.push(h('p', { class: 'rule-tag' }, s.misere ? '⚠️ 마지막 돌을 가져가면 패배' : '🏁 마지막 돌을 가져가면 승리'));
      parts.push(h('div', { class: 'piles' }, s.piles.map((n, i) => h('div', { class: `pile${hint && hint.pile === i ? ' hinted' : ''}` },
        h('span', { class: 'pile-name' }, PILE_NAMES[i]),
        h('div', { class: 'stones' }, n === 0 ? h('span', { class: 'muted small' }, '비었음') : Array.from({ length: n }, (_, k) => {
          const on = sel && sel.pile === i && k >= sel.from;
          const gone = taking && taking.pile === i && k >= taking.from;
          return h('button', {
            class: `stone${on ? ' selected' : ''}${gone ? ' taking' : ''}`, type: 'button',
            'aria-label': `${PILE_NAMES[i]} 무더기 ${k + 1}번째 돌`,
            disabled: !human || busy || s.over,
            onClick: () => { sel = sel && sel.pile === i && sel.from === k ? null : { pile: i, from: k }; sfx('tap'); render(); },
          });
        })),
        h('span', { class: 'pile-count' }, String(n)),
      ))));
      if (!s.over && human) {
        const count = sel ? s.piles[sel.pile] - sel.from : 0;
        parts.push(h('button', {
          class: 'btn primary block', type: 'button', disabled: !sel || busy,
          onClick: () => commit(sel.pile, count),
        }, sel ? `${PILE_NAMES[sel.pile]}에서 ${count}개 가져가기` : '가져갈 돌을 탭하세요'));
        if (isAI(mode)) parts.push(h('div', { class: 'items' }, itemButton('whisper', useWhisper, { dealer, disabled: busy || !!hint })));
      }
      if (s.history.length) {
        parts.push(h('ol', { class: 'log' }, [...s.history].reverse().slice(0, 6).map((mv) => h('li', { class: `p${mv.player + 1}` }, describe(mv)))));
      }
      replace(board, parts);
    }
    render();
  }

  if (ctx.preset) start(); else showSetup();
  return () => { alive = false; removeOverlays(); };
}
