import * as L from '../logic/bid.js';
import {
  h, replace, setupScreen, handoff, removeOverlays, resultCard, outcomeText,
  MODES, isAI, aiLevel, playerNames,
} from '../core/ui.js';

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

const cardsRow = (cards, cls = '') => h('div', { class: `mini-cards ${cls}` },
  cards.length ? [...cards].sort((a, b) => a - b).map((c) => h('span', { class: 'mini-card' }, String(c))) : h('span', { class: 'muted' }, '없음'));

function mount(root, ctx) {
  let alive = true;
  let config = { mode: 'ai-normal', size: '9' };

  const showSetup = () => replace(root, setupScreen({
    game,
    fields: [
      { key: 'mode', label: '상대', options: MODES, value: config.mode },
      { key: 'size', label: '카드 수', options: [{ id: '5', label: '5장 (빠른)' }, { id: '7', label: '7장' }, { id: '9', label: '9장' }], value: config.size },
    ],
    onStart: (v) => { config = v; start(); },
  }));

  async function start() {
    const record = ctx.once();
    removeOverlays();
    const mode = config.mode;
    const names = playerNames(mode);
    let s = L.createBid({ size: Number(config.size), rng: Math.random });

    const status = () => h('div', { class: 'scorebar' },
      h('span', { class: 'p1' }, names[0], h('b', { class: 'score' }, String(s.scores[0]))),
      h('span', { class: 'muted' }, `라운드 ${Math.min(s.round + 1, s.size)}/${s.size}`),
      h('span', { class: 'p2' }, names[1], h('b', { class: 'score' }, String(s.scores[1]))));

    const prizePanel = () => h('div', { class: 'card prize' },
      h('div', { class: 'big-card', 'aria-label': `상품 ${L.currentPrize(s)}점` }, String(L.currentPrize(s))),
      s.pot.length ? h('p', { class: 'carry' }, `이월 +${s.pot.reduce((a, b) => a + b, 0)} → 이번 판 ${L.stakeValue(s)}점`) : h('p', { class: 'muted' }, `이번 판 ${L.stakeValue(s)}점`),
      h('div', { class: 'meta' }, h('span', { class: 'muted' }, '남은 상품'), cardsRow(s.prizes.slice(s.round + 1))));

    const historyTable = () => (s.history.length ? h('table', { class: 'bid-history' },
      h('thead', {}, h('tr', {}, h('th', {}, '상품'), h('th', {}, names[0]), h('th', {}, names[1]), h('th', {}, '결과'))),
      h('tbody', {}, [...s.history].reverse().map((r) => h('tr', {},
        h('td', {}, r.value === r.prize ? String(r.prize) : `${r.prize} (${r.value})`),
        h('td', { class: r.winner === 0 ? 'win' : '' }, String(r.bids[0])),
        h('td', { class: r.winner === 1 ? 'win' : '' }, String(r.bids[1])),
        h('td', {}, r.winner === null ? (r.discarded ? '소멸' : '이월') : names[r.winner]),
      )))) : null);

    function pick(player) {
      return new Promise((resolve) => {
        replace(root, h('section', { class: 'play' },
          status(),
          prizePanel(),
          h('div', { class: 'card' },
            h('h3', {}, `${names[player]}: 낼 카드를 고르세요`),
            h('div', { class: 'hand' }, [...s.hands[player]].sort((a, b) => a - b).map((c) => h('button', {
              class: 'hand-card', type: 'button', onClick: () => resolve(c),
            }, String(c)))),
            h('p', { class: 'muted' }, `${names[1 - player]}의 남은 카드`),
            cardsRow(s.hands[1 - player])),
          historyTable()));
      });
    }

    function reveal(b0, b1) {
      const r = s.history[s.history.length - 1];
      const msg = r.winner === null
        ? (r.discarded ? '동점! 상품이 사라졌습니다.' : `동점! ${r.value}점이 다음 라운드로 이월됩니다.`)
        : `${names[r.winner]}이(가) ${r.value}점 획득`;
      return new Promise((resolve) => {
        replace(root, h('section', { class: 'play' },
          status(),
          h('div', { class: 'card reveal' },
            h('div', { class: 'versus' },
              h('div', { class: `big-card p1${r.winner === 0 ? ' win' : ''}` }, String(b0)),
              h('span', { class: 'vs' }, 'VS'),
              h('div', { class: `big-card p2${r.winner === 1 ? ' win' : ''}` }, String(b1))),
            h('div', { class: 'versus-names' }, h('span', {}, names[0]), h('span', {}, names[1])),
            h('p', { class: 'reveal-msg' }, msg),
            h('button', { class: 'btn primary block', type: 'button', onClick: resolve }, s.over ? '결과 보기' : '다음 라운드')),
          historyTable()));
      });
    }

    while (!s.over) {
      let b0;
      let b1;
      if (isAI(mode)) {
        b0 = await pick(0);
        b1 = L.aiBid(s, 1, aiLevel(mode), Math.random);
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
      if (!alive) return;
    }

    const o = outcomeText(mode, L.finalWinner(s));
    record(mode, o.outcome);
    replace(root, h('section', { class: 'play' },
      status(),
      resultCard({ ...o, detail: `최종 점수 ${s.scores[0]} : ${s.scores[1]}`, onRematch: start, onSetup: showSetup }),
      historyTable()));
  }

  showSetup();
  return () => { alive = false; removeOverlays(); };
}
