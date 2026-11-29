import * as W from '../logic/walls.js';
import {
  h, replace, sleep, removeOverlays, MODES, isAI, aiLevel, playerNames,
} from '../core/ui.js';
import { setupView, finishView, itemButton } from '../core/game-kit.js';
import { dealerBar } from '../core/dealer.js';
import { GAME_LINES } from '../core/dialogue.js';
import { sfx, vibrate } from '../core/fx.js';

const T = GAME_LINES.walls;

const game = {
  id: 'walls',
  title: '성벽 전쟁',
  emoji: '🏰',
  tagline: '움직이고, 벽을 세우고, 가둬라',
  isNew: true,
  rules: [
    '각자 말 2개를 가집니다. 차례마다 말 하나를 퀸처럼(가로·세로·대각선, 막히지 않은 만큼) 움직입니다.',
    '움직인 말의 새 위치에서 퀸처럼 닿는 빈칸 하나에 벽을 세웁니다. 방금 떠난 칸도 됩니다.',
    '말과 벽은 넘을 수 없습니다. 자기 차례에 움직일 수 있는 말이 없으면 패배합니다.',
    '양쪽 말이 벽으로 완전히 갈라지면, 각자 차지한 빈 칸 수가 많은 쪽이 승리합니다.',
  ],
  mount,
};
export default game;

function mount(root, ctx) {
  let alive = true;
  let config = { mode: 'ai-normal', ...ctx.initial, ...ctx.preset?.config };

  const showSetup = () => replace(root, setupView({
    game,
    fields: [{ key: 'mode', label: '상대', options: MODES, value: config.mode }],
    onStart: (v) => { config = v; start(); },
  }));

  function start() {
    removeOverlays();
    const settle = ctx.settle();
    const mode = config.mode;
    const names = playerNames(mode);
    let st = W.createWalls();
    let selected = null; // 선택한 말 인덱스
    let busy = false;
    let hint = null; // 정찰병 추천 { pieceIdx, to, wall, from }
    const dealer = dealerBar(T.intro, 'neutral');
    const board = h('section', { class: 'play walls' });
    replace(root, board);
    const human = () => !isAI(mode) || st.turn === 0;

    function afterTurn() {
      if (st.over) {
        if (st.reason === 'territory') dealer.say(T.split, 'surprised');
        else dealer.say(T.stuck(names[1 - st.winner]), 'smug');
      }
    }

    async function runAI() {
      if (!isAI(mode) || st.over || st.turn !== 1) return;
      busy = true;
      render();
      await sleep(350);
      if (!alive) return;
      const t = W.aiTurn(st, aiLevel(mode), Math.random);
      st = W.move(st, t.pieceIdx, t.to);
      sfx('select');
      render();
      await sleep(550);
      if (!alive) return;
      st = W.placeWall(st, t.wall);
      sfx('tap'); vibrate(15);
      busy = false;
      afterTurn();
      render();
    }

    function onCell(idx) {
      if (busy || st.over || !human()) return;
      const mine = st.pieces[st.turn];
      if (st.phase === 'move') {
        const pi = mine.indexOf(idx);
        if (pi >= 0) { selected = selected === pi ? null : pi; sfx('tap'); render(); return; }
        if (selected !== null && W.queenTargets(st, mine[selected]).includes(idx)) {
          st = W.move(st, selected, idx);
          selected = null;
          sfx('select');
          render();
        }
        return;
      }
      if (W.queenTargets(st, st.moved).includes(idx)) {
        st = W.placeWall(st, idx);
        hint = null;
        sfx('tap'); vibrate(15);
        afterTurn();
        render();
        runAI();
      }
    }

    function useScout() {
      if (st.phase !== 'move') return false;
      const t = W.aiTurn(st, 'hard', Math.random);
      hint = { ...t, from: st.pieces[st.turn][t.pieceIdx] };
      selected = t.pieceIdx;
      dealer.say('빛나는 말을 표시된 칸으로, 그다음 점선 칸에 벽을. 제 추천입니다.', 'smug');
      setTimeout(render);
      return 'quiet';
    }

    function render() {
      const n = st.size;
      const mine = st.pieces[st.turn];
      const moveTargets = !st.over && st.phase === 'move' && selected !== null && human() ? W.queenTargets(st, mine[selected]) : [];
      const wallTargets = !st.over && st.phase === 'wall' && human() && !busy ? W.queenTargets(st, st.moved) : [];
      const cells = [];
      for (let i = 0; i < n * n; i++) {
        const p0 = st.pieces[0].indexOf(i);
        const p1 = st.pieces[1].indexOf(i);
        const cls = ['wl-cell'];
        if (st.walls[i]) cls.push('wall');
        if (i === st.lastWall) cls.push('last-wall');
        if (moveTargets.includes(i)) cls.push('target');
        if (wallTargets.includes(i)) cls.push('wall-target');
        if (st.lastMove && (i === st.lastMove.from)) cls.push('trail');
        if (hint && i === hint.to && st.phase === 'move') cls.push('hint-to');
        if (hint && i === hint.wall) cls.push('hint-wall');
        let piece = null;
        if (p0 >= 0 || p1 >= 0) {
          const owner = p0 >= 0 ? 0 : 1;
          const sel = owner === st.turn && human() && st.phase === 'move' && selected === (owner === 0 ? p0 : p1);
          const movedNow = st.phase === 'wall' && i === st.moved;
          piece = h('span', { class: `wl-piece pc${owner + 1}${sel || movedNow ? ' selected' : ''}${hint && i === hint.from ? ' hinted' : ''}` }, '♛');
        }
        cells.push(h('button', { class: cls.join(' '), type: 'button', 'aria-label': `칸 ${Math.floor(i / n) + 1}-${(i % n) + 1}`, onClick: () => onCell(i) }, piece));
      }
      const mob = (p) => st.pieces[p].reduce((a, x) => a + W.queenTargets(st, x).length, 0);
      const parts = [dealer.el,
        h('div', { class: 'scorebar' },
          h('span', { class: 'p1' }, names[0], h('small', { class: 'muted' }, ` 이동 ${mob(0)}`)),
          h('span', { class: 'muted' }, `벽 ${st.walls.filter(Boolean).length}`),
          h('span', { class: 'p2' }, names[1], h('small', { class: 'muted' }, ` 이동 ${mob(1)}`)))];
      if (st.over) {
        parts.push(finishView({
          ctx, settle, mode, winner: st.winner, dealer,
          detail: st.reason === 'territory' ? `영토 ${st.territory[0]} : ${st.territory[1]}` : `${names[1 - st.winner]}의 말이 갇혔습니다`,
          onRematch: start, onSetup: showSetup,
        }));
      } else {
        const phaseText = busy ? 'AI가 생각 중…' : st.phase === 'move'
          ? (selected === null ? '움직일 말을 고르세요' : '이동할 칸을 고르세요')
          : '벽을 세울 칸을 고르세요';
        parts.push(h('div', { class: `turn p${st.turn + 1}` }, `${names[st.turn]} · ${phaseText}`));
      }
      parts.push(h('div', { class: 'wl-board', style: { gridTemplateColumns: `repeat(${n}, 1fr)` } }, cells));
      if (!st.over && human() && isAI(mode)) {
        parts.push(h('div', { class: 'items' }, itemButton('scout', useScout, { dealer, disabled: busy || st.phase !== 'move' || !!hint })));
      }
      replace(board, parts);
    }
    render();
  }

  if (ctx.preset) start(); else showSetup();
  return () => { alive = false; removeOverlays(); };
}
