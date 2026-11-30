import * as S from '../logic/stones.js';
import {
  h, replace, sleep, removeOverlays, MODES, isAI, aiLevel, toast,
} from '../core/ui.js';
import { setupView, finishView } from '../core/game-kit.js';
import { dealerBar } from '../core/dealer.js';
import { GAME_LINES, LINES, pickLine } from '../core/dialogue.js';
import { sfx, vibrate } from '../core/fx.js';
import { getProfile, updateProfile } from '../core/profile.js';
import { ITEMS, useItem } from '../logic/economy.js';

const T = GAME_LINES.stones;
const BOT_NAMES = ['카이', '노바', '렉스'];

const game = {
  id: 'stones',
  title: '스톤 타워',
  emoji: '🪨',
  tagline: '한도를 넘긴 자가 탑을 전부 떠안는다',
  isNew: true,
  rules: [
    '모두 숫자 돌(1~8)을 3개씩 들고, 차례마다 하나를 공용 탑에 올립니다. 낸 만큼 주머니에서 보충합니다.',
    '탑의 합이 한도를 넘기면, 그 돌을 올린 사람이 탑의 돌을 전부 가져가고 개수만큼 벌점을 받습니다.',
    '합이 한도에 딱 맞으면 퍼펙트! 벌점 −2. 어느 쪽이든 탑은 새 한도로 다시 시작합니다.',
    '모든 손패는 공개됩니다. 돌이 모두 떨어지면 끝나고, 벌점이 가장 적은 사람이 승리합니다.',
  ],
  mount,
};
export default game;

const MODE_OPTIONS = MODES.map((m) => (m.id === 'pvp' ? { ...m, label: '파티 (한 폰 2~4인)' } : m));
const stone = (v, cls = '', props = {}) => h(props.onClick ? 'button' : 'span', { class: `stone-chip v${v} ${cls}`, type: props.onClick ? 'button' : null, ...props }, String(v));

function mount(root, ctx) {
  let alive = true;
  let config = { mode: 'ai-normal', bots: '2', players: '3', ...ctx.initial, ...ctx.preset?.config };

  const showSetup = () => replace(root, setupView({
    game,
    fields: [
      { key: 'mode', label: '상대', options: MODE_OPTIONS, value: config.mode },
      { key: 'bots', label: 'AI 상대 수 (AI 대전)', options: ['1', '2', '3'].map((id) => ({ id, label: `${id}명` })), value: config.bots },
      { key: 'players', label: '파티 인원 (파티 모드)', options: ['2', '3', '4'].map((id) => ({ id, label: `${id}명` })), value: config.players },
    ],
    onStart: (v) => { config = v; start(); },
  }));

  function start() {
    removeOverlays();
    const settle = ctx.settle();
    const mode = config.mode;
    const party = !isAI(mode);
    const names = party
      ? Array.from({ length: Number(config.players) }, (_, i) => `플레이어 ${i + 1}`)
      : ['나', ...BOT_NAMES.slice(0, Number(config.bots))];
    let st = S.createStones({ players: names.length, rng: Math.random });
    let busy = false;
    let swapMode = false;
    let fx = null; // 'bust' | 'perfect'
    const dealer = dealerBar(`${T.intro} ${T.limit(st.limit)}`, 'smug');
    const board = h('section', { class: 'play stones-game' });
    replace(root, board);
    const human = () => party || st.turn === 0;

    async function place(idx) {
      if (busy || st.over) return;
      if (swapMode) {
        swapMode = false;
        updateProfile((p) => useItem(p, 'swap'));
        st = S.swapStone(st, idx);
        sfx('reveal');
        dealer.say(pickLine(LINES.itemUsed), 'smug');
        render();
        return;
      }
      busy = true;
      const who = st.turn;
      st = S.play(st, idx, Math.random);
      const last = st.last;
      if (last.type === 'bust') {
        fx = 'bust'; sfx('lose'); vibrate([60, 40, 100]);
        dealer.say(`${T.bust(names[who], last.taken)} ${T.limit(st.limit)}`, 'surprised');
      } else if (last.type === 'perfect') {
        fx = 'perfect'; sfx('win'); vibrate([20, 30, 20]);
        dealer.say(`${T.perfect(names[who])} ${T.limit(st.limit)}`, 'smile');
      } else {
        sfx('select'); vibrate(10);
        if (S.space(st) <= 2) dealer.say(T.tight, 'smug');
      }
      render();
      await sleep(fx ? 900 : 350);
      if (!alive) return;
      fx = null;
      busy = false;
      render();
      runAI();
    }

    async function runAI() {
      if (party || st.over || st.turn === 0 || busy) return;
      busy = true;
      render();
      await sleep(650);
      if (!alive) return;
      const idx = S.aiPick(st, aiLevel(mode), Math.random);
      busy = false;
      await place(idx);
    }

    function render() {
      const sum = S.towerSum(st);
      const room = st.limit - sum;
      const parts = [dealer.el];
      parts.push(h('div', { class: 'st-players' }, names.map((nm, k) => h('div', {
        class: `st-player pc${k + 1}${k === st.turn && !st.over ? ' active' : ''}`,
      },
      h('span', { class: 'st-name' }, nm, st.perfects[k] ? h('small', { class: 'perfect-badge' }, ` ✦${st.perfects[k]}`) : null),
      h('b', { class: 'st-pen' }, `벌점 ${st.penalties[k]}`),
      h('span', { class: 'st-hand' }, st.hands[k].map((v) => stone(v, 'tiny')))))));

      if (st.over) {
        const order = names.map((_, k) => k).sort((a, b) => st.penalties[a] - st.penalties[b]);
        let winner = S.winner(st);
        if (!party && winner === null) {
          const min = st.penalties[order[0]];
          winner = st.penalties[0] === min ? null : order[0];
        }
        parts.push(finishView({
          ctx, settle, mode, winner, dealer, names,
          detail: order.map((k, i) => `${i + 1}위 ${names[k]} 벌점 ${st.penalties[k]}`).join(' · '),
          onRematch: start, onSetup: showSetup,
        }));
        replace(board, parts);
        return;
      }

      parts.push(h('div', { class: `st-stage${fx ? ` ${fx}` : ''}` },
        h('div', { class: 'st-meter' },
          h('p', { class: 'kicker' }, 'LIMIT'),
          h('p', { class: 'st-limit' }, String(st.limit)),
          h('p', { class: 'st-sum' }, '현재 ', h('strong', {}, String(sum))),
          h('p', { class: `st-room${room <= 2 ? ' danger' : ''}` }, '여유 ', h('strong', {}, String(room))),
          h('p', { class: 'muted small' }, `주머니 ${st.bag.length}개`)),
        h('div', { class: 'st-tower', 'aria-label': `탑: ${st.tower.join(', ') || '비어 있음'}` },
          h('div', { class: 'st-fill', style: { height: `${Math.min(100, (sum / st.limit) * 100)}%` } }),
          [...st.tower].reverse().map((v, i) => stone(v, i === 0 ? 'top' : '')),
          !st.tower.length ? h('span', { class: 'muted small' }, '빈 탑') : null),
        fx === 'bust' ? h('div', { class: 'st-fx', 'aria-hidden': 'true' }, '와르르!') : null,
        fx === 'perfect' ? h('div', { class: 'st-fx good', 'aria-hidden': 'true' }, 'PERFECT') : null));

      parts.push(h('div', { class: `turn pc${st.turn + 1}` }, human() ? `${names[st.turn]} 차례 — 돌을 고르세요` : `${names[st.turn]} 고민 중…`));
      if (human()) {
        const hand = st.hands[st.turn];
        parts.push(h('div', { class: 'st-myhand' }, hand.map((v, i) => {
          const tag = v === room ? '퍼펙트' : v > room ? '넘침' : `여유 ${room - v}`;
          return h('div', { class: 'st-option' },
            stone(v, `big${v > room ? ' over' : ''}${v === room ? ' exact' : ''}${swapMode ? ' swapping' : ''}`, { disabled: busy, onClick: () => place(i), 'aria-label': `돌 ${v} (${tag})` }),
            h('small', { class: v > room ? 'over' : v === room ? 'exact' : '' }, swapMode ? '교체' : tag));
        })));
        if (!party) {
          const count = getProfile().inventory.swap || 0;
          parts.push(h('div', { class: 'items' }, h('button', {
            class: 'item-btn', type: 'button', disabled: busy || !st.bag.length || (count === 0 && !swapMode),
            onClick: () => {
              if (swapMode) { swapMode = false; render(); return; }
              if (!count) return;
              swapMode = true;
              toast('바꿀 돌을 고르세요');
              render();
            },
          }, h('span', {}, ITEMS.swap.icon), h('span', {}, swapMode ? '교체 취소' : ITEMS.swap.name),
          h('span', { class: 'item-count' }, count ? `×${count}` : '딜러룸에서 구매'))));
        }
      }
      replace(board, parts);
    }
    render();
  }

  if (ctx.preset) start(); else showSetup();
  return () => { alive = false; removeOverlays(); };
}
