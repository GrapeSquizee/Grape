import * as L from '../logic/bid.js';
import {
  h, replace, sleep, handoff, removeOverlays, MODES, isAI, aiLevel, playerNames,
} from '../core/ui.js';
import { setupView, finishView, itemButton } from '../core/game-kit.js';
import { dealerBar } from '../core/dealer.js';
import { GAME_LINES } from '../core/dialogue.js';
import { sfx, vibrate } from '../core/fx.js';

const T = GAME_LINES.bid;

const game = {
  id: 'bid',
  title: '블라인드 경매',
  emoji: '🃏',
  tagline: '같은 카드, 다른 선택 — 언제 크게 걸 것인가',
  rules: [
    '두 사람은 똑같이 1부터 N까지의 숫자 카드를 가집니다.',
    '매 라운드 상품 카드가 공개되면, 각자 비밀리에 카드 한 장을 냅니다.',
    '더 높은 카드를 낸 쪽이 상품 점수를 가져갑니다. 동점이면 상품이 다음 라운드로 이월됩니다.',
    '낸 카드는 다시 쓸 수 없습니다. 모든 라운드가 끝나면 점수가 높은 쪽이 승리합니다.',
  ],
  mount,
};
export default game;

const PEEK_TEXT = { high: '높은 편', mid: '중간', low: '낮은 편' };

const cardsRow = (cards) => h('div', { class: 'mini-cards' },
  cards.length ? [...cards].sort((a, b) => a - b).map((c) => h('span', { class: 'mini-card' }, String(c))) : h('span', { class: 'muted small' }, '없음'));

function flipCard(value, cls) {
  return h('div', { class: `flip ${cls}` },
    h('div', { class: 'flip-inner' },
      h('div', { class: 'flip-face flip-back', 'aria-hidden': 'true' }),
      h('div', { class: 'flip-face flip-front' }, String(value))));
}

function mount(root, ctx) {
  let alive = true;
  let config = { mode: 'ai-normal', size: '9', ...ctx.initial, ...ctx.preset?.config };

  const showSetup = () => replace(root, setupView({
    game,
    fields: [
      { key: 'mode', label: '상대', options: MODES, value: config.mode },
      { key: 'size', label: '카드 수', options: [{ id: '5', label: '5장 (빠른)' }, { id: '7', label: '7장' }, { id: '9', label: '9장' }], value: config.size },
    ],
    onStart: (v) => { config = v; start(); },
  }));

  async function start() {
    removeOverlays();
    const settle = ctx.settle();
    const mode = config.mode;
    const names = playerNames(mode);
    let s = L.createBid({ size: Number(config.size), rng: Math.random });
    const dealer = dealerBar(T.intro, 'smile');

    const status = () => h('div', { class: 'scorebar' },
      h('span', { class: 'p1' }, names[0], h('b', { class: 'score' }, String(s.scores[0]))),
      h('span', { class: 'muted' }, `라운드 ${Math.min(s.round + 1, s.size)}/${s.size}`),
      h('span', { class: 'p2' }, names[1], h('b', { class: 'score' }, String(s.scores[1]))));

    const prizePanel = () => h('div', { class: 'card prize' },
      h('p', { class: 'kicker' }, '이번 상품'),
      h('div', { class: 'big-card prize-card', 'aria-label': `상품 ${L.currentPrize(s)}점` }, String(L.currentPrize(s))),
      s.pot.length
        ? h('p', { class: 'carry' }, `이월 +${s.pot.reduce((a, b) => a + b, 0)} → 이번 판 ${L.stakeValue(s)}점`)
        : h('p', { class: 'muted' }, `이번 판 ${L.stakeValue(s)}점`),
      h('div', { class: 'meta' }, h('span', { class: 'muted small' }, '남은 상품'), cardsRow(s.prizes.slice(s.round + 1))));

    const historyTable = () => (s.history.length ? h('table', { class: 'bid-history' },
      h('thead', {}, h('tr', {}, h('th', {}, '상품'), h('th', {}, names[0]), h('th', {}, names[1]), h('th', {}, '결과'))),
      h('tbody', {}, [...s.history].reverse().map((r) => h('tr', {},
        h('td', {}, r.value === r.prize ? String(r.prize) : `${r.prize} (${r.value})`),
        h('td', { class: r.winner === 0 ? 'win' : '' }, String(r.bids[0])),
        h('td', { class: r.winner === 1 ? 'win' : '' }, String(r.bids[1])),
        h('td', {}, r.winner === null ? (r.discarded ? '소멸' : '이월') : names[r.winner]),
      )))) : null);

    /** aiCard: AI 모드에서 이미 정해진 AI 입찰 (엿보기용) */
    function pick(player, aiCard) {
      return new Promise((resolve) => {
        let peeked = null;
        const draw = () => replace(root, h('section', { class: 'play' },
          dealer.el,
          status(),
          prizePanel(),
          h('div', { class: 'card' },
            h('h3', {}, `${names[player]}: 낼 카드를 고르세요`),
            h('div', { class: 'hand' }, [...s.hands[player]].sort((a, b) => a - b).map((c) => h('button', {
              class: 'hand-card', type: 'button', onClick: () => { sfx('select'); vibrate(10); resolve(c); },
            }, String(c)))),
            aiCard !== undefined ? h('div', { class: 'items' },
              peeked
                ? h('p', { class: 'peek' }, `👁️ AI는 이번에 손패 중 `, h('strong', {}, PEEK_TEXT[peeked]), ' 카드를 냈습니다.')
                : itemButton('peek', () => {
                  peeked = L.peekLevel(aiCard, s.hands[1]);
                  setTimeout(draw);
                  return true;
                }, { dealer })) : null,
            h('p', { class: 'muted small' }, `${names[1 - player]}의 남은 카드`),
            cardsRow(s.hands[1 - player])),
          historyTable()));
        draw();
      });
    }

    function reveal(b0, b1) {
      const r = s.history[s.history.length - 1];
      const msg = r.winner === null
        ? (r.discarded ? '동점! 상품이 사라졌습니다.' : `동점! ${r.value}점이 다음 라운드로 이월됩니다.`)
        : `${names[r.winner]}이(가) ${r.value}점 획득`;
      return new Promise((resolve) => {
        const c0 = flipCard(b0, `p1${r.winner === 0 ? ' win' : ''}`);
        const c1 = flipCard(b1, `p2${r.winner === 1 ? ' win' : ''}`);
        const msgEl = h('p', { class: 'reveal-msg hidden' }, msg);
        const next = h('button', { class: 'btn primary block', type: 'button', disabled: true, onClick: resolve }, s.over ? '결과 보기' : '다음 라운드');
        replace(root, h('section', { class: 'play' },
          dealer.el,
          status(),
          h('div', { class: 'card reveal' },
            h('p', { class: 'kicker' }, `상품 ${r.value}점을 두고`),
            h('div', { class: 'versus' }, c0, h('span', { class: 'vs' }, 'VS'), c1),
            h('div', { class: 'versus-names' }, h('span', {}, names[0]), h('span', {}, names[1])),
            msgEl, next),
          historyTable()));
        (async () => {
          await sleep(350); if (!alive) return;
          c0.classList.add('flipped'); sfx('reveal');
          await sleep(450); if (!alive) return;
          c1.classList.add('flipped'); sfx('reveal');
          await sleep(500); if (!alive) return;
          msgEl.classList.remove('hidden');
          next.disabled = false;
          if (r.winner === null) {
            dealer.say(r.discarded ? T.discard : T.tie(r.value), 'surprised');
            sfx('chip');
          } else {
            sfx(isAI(mode) && r.winner === 1 ? 'bad' : 'good');
          }
        })();
      });
    }

    while (!s.over) {
      if (!alive) return;
      dealer.say(T.round(s.round + 1, L.stakeValue(s)), 'neutral');
      let b0;
      let b1;
      if (isAI(mode)) {
        b1 = L.aiBid(s, 1, aiLevel(mode), Math.random);
        b0 = await pick(0, b1);
      } else {
        await handoff('플레이어 1 차례', '입찰할 카드를 고릅니다. 플레이어 2는 보지 마세요.');
        if (!alive) return;
        b0 = await pick(0);
        await handoff('플레이어 2에게 넘겨주세요', '입찰할 카드를 고릅니다. 플레이어 1은 보지 마세요.');
        if (!alive) return;
        b1 = await pick(1);
        await handoff('공개!', '두 사람이 함께 화면을 보세요.');
      }
      if (!alive) return;
      s = L.resolveRound(s, b0, b1);
      await reveal(b0, b1);
    }
    if (!alive) return;

    replace(root, h('section', { class: 'play' },
      dealer.el,
      status(),
      finishView({
        ctx, settle, mode, winner: L.finalWinner(s), dealer,
        detail: `최종 점수 ${s.scores[0]} : ${s.scores[1]}`,
        onRematch: start, onSetup: showSetup,
      }),
      historyTable()));
  }

  if (ctx.preset) start(); else showSetup();
  return () => { alive = false; removeOverlays(); };
}
