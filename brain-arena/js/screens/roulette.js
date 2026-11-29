import * as R from '../logic/roulette.js';
import {
  h, s as svg, replace, sleep, removeOverlays, MODES, isAI, aiLevel,
} from '../core/ui.js';
import { setupView, finishView, itemButton } from '../core/game-kit.js';
import { dealerBar } from '../core/dealer.js';
import { GAME_LINES } from '../core/dialogue.js';
import { sfx, vibrate } from '../core/fx.js';

const T = GAME_LINES.roulette;
const BOT_NAMES = ['카이', '노바', '렉스'];

const game = {
  id: 'roulette',
  title: '룰렛 챔버',
  emoji: '🎆',
  tagline: '여섯 칸 중 하나가 꽝. 멈출 줄 아는 자가 산다',
  isNew: true,
  rules: [
    '실린더 6칸 중 1칸이 꽝(폭죽)입니다. 위치는 아무도 모릅니다.',
    '차례마다 최소 한 번 당겨야 합니다. 살아남을 때마다 점수가 쌓이고, 남은 칸이 적을수록 점수가 큽니다. (6칸 1점 … 2칸 5점)',
    '원할 때 멈춰 점수를 확정합니다. 꽝이 나오면 이번 턴 점수와 목숨 1개를 잃고 실린더가 새로 장전됩니다.',
    '멈추면 남은 칸이 그대로 다음 사람에게 넘어갑니다. 패스 카드(1장)는 당기기 전에만 쓸 수 있습니다.',
    `목숨은 ${R.START_LIVES}개. 한 명만 남거나 모두 ${R.MAX_ROUNDS}턴을 마치면 끝나며, 생존자 중 점수가 높은 사람이 승리합니다.`,
  ],
  mount,
};
export default game;

const MODE_OPTIONS = MODES.map((m) => (m.id === 'pvp' ? { ...m, label: '파티 (한 폰 2~4인)' } : m));

function cylinder(st, { spinning = false, bang = false } = {}) {
  const cx = 80; const cy = 80; const R0 = 46;
  const parts = [
    s('circle', { cx, cy, r: 70, class: 'cyl-body' }),
    s('circle', { cx, cy, r: 16, class: 'cyl-hub' }),
  ];
  for (let i = 0; i < R.CHAMBERS; i++) {
    // 현재 칸(pos)이 맨 위(12시)에 오도록 배치
    const ang = ((i - st.pos) / R.CHAMBERS) * Math.PI * 2 - Math.PI / 2;
    const x = cx + R0 * Math.cos(ang);
    const y = cy + R0 * Math.sin(ang);
    const used = i < st.pos;
    parts.push(s('circle', { cx: x, cy: y, r: 15, class: `chamber${used ? ' used' : ''}${i === st.pos ? ' next' : ''}` }));
    if (!used) parts.push(s('text', { x, y: y + 6, 'text-anchor': 'middle', class: 'chamber-q' }, '?'));
  }
  parts.push(s('path', { d: 'M80 0 L88 12 L72 12 Z', class: 'cyl-pointer' }));
  return svg('svg', { viewBox: '0 0 160 160', class: `cylinder${spinning ? ' spin' : ''}${bang ? ' bang' : ''}`, role: 'img', 'aria-label': `남은 칸 ${R.remaining(st)}개` }, ...parts);
  function s(tag, attrs, ...kids) { return svg(tag, attrs, ...kids); }
}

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
    let st = R.createRoulette({ players: names.length, rng: Math.random });
    let busy = false;
    let fx = {};
    const dealer = dealerBar(T.intro, 'smug');
    const board = h('section', { class: 'play roulette' });
    replace(root, board);
    const human = () => party || st.turn === 0;

    async function act(kind) {
      if (busy || st.over) return;
      const who = st.turn;
      if (kind === 'pull') {
        busy = true;
        fx = { spinning: true };
        sfx('select');
        render();
        await sleep(450);
        if (!alive) return;
        const before = st;
        st = R.pull(st, Math.random);
        fx = {};
        if (st.last.type === 'bang') {
          fx = { bang: true };
          sfx('lose'); vibrate([80, 40, 120]);
          dealer.say(before.insured ? `${T.bang(names[who])} ${T.insured}` : T.bang(names[who]), 'surprised');
        } else {
          sfx('good'); vibrate(15);
          if (R.remaining(st) === 1) dealer.say(T.deadly, 'smug');
        }
        busy = false;
      } else if (kind === 'stop') {
        const v = st.bank;
        st = R.stop(st);
        sfx('chip');
        dealer.say(T.stop(names[who], v), 'neutral');
      } else if (kind === 'skip') {
        st = R.skip(st);
        sfx('tap');
        dealer.say(T.skip(names[who]), 'smug');
      }
      render();
      if (!st.over && st.turn !== who && st.last?.type !== 'bang') {
        // 차례가 넘어갈 때 안내
        setTimeout(() => { if (alive && !st.over) dealer.say(T.turn(names[st.turn], R.remaining(st)), 'neutral'); }, 900);
      }
      if (fx.bang) { await sleep(900); if (!alive) return; fx = {}; render(); }
      runAI();
    }

    async function runAI() {
      if (party || st.over || st.turn === 0 || busy) return;
      await sleep(700);
      if (!alive || st.over || st.turn === 0) return;
      const d = R.aiDecide(st, aiLevel(mode), Math.random);
      if (d === 'skip' && R.canSkip(st)) await act('skip');
      else if (d === 'stop' && R.canStop(st)) await act('stop');
      else await act('pull');
    }

    function useInsure() {
      if (st.insured) return false;
      st = R.insure(st);
      setTimeout(render);
      return true;
    }

    function render() {
      const r = R.remaining(st);
      const parts = [dealer.el];
      parts.push(h('div', { class: 'rl-players' }, st.players.map((p, k) => h('div', {
        class: `rl-player pc${k + 1}${k === st.turn && !st.over ? ' active' : ''}${p.alive ? '' : ' dead'}`,
      },
      h('span', { class: 'rl-name' }, names[k]),
      h('span', { class: 'hearts' }, Array.from({ length: R.START_LIVES }, (_, i) => h('span', { class: i < p.lives ? 'on' : 'off' }, i < p.lives ? '♥' : '♡'))),
      h('b', { class: 'rl-score' }, String(p.score)),
      h('small', { class: 'muted' }, `패스 ${p.skips} · ${p.turns}/${R.MAX_ROUNDS}턴`)))));

      if (st.over) {
        const order = R.standings(st);
        const w = R.winner(st);
        let winner = w;
        if (!party && w === null) winner = st.players[0].alive && order.slice(0, 2).includes(0) ? null : order[0];
        parts.push(finishView({
          ctx, settle, mode, winner, dealer, names,
          detail: order.map((k, idx) => `${idx + 1}위 ${names[k]}${st.players[k].alive ? '' : '(탈락)'} ${st.players[k].score}점`).join(' · '),
          onRematch: start, onSetup: showSetup,
        }));
        replace(board, parts);
        return;
      }

      parts.push(h('div', { class: 'rl-stage' },
        cylinder(st, fx),
        fx.bang ? h('div', { class: 'rl-boom', 'aria-hidden': 'true' }, '펑!') : null,
        h('div', { class: 'rl-stats' },
          h('p', {}, '남은 칸 ', h('strong', {}, String(r))),
          h('p', { class: r <= 2 ? 'danger' : '' }, '위험 ', h('strong', {}, `${Math.round(R.risk(r) * 100)}%`)),
          h('p', {}, '다음 보상 ', h('strong', {}, `+${R.pullReward(r)}`)),
          h('p', { class: 'bank' }, '이번 턴 ', h('strong', {}, `+${st.bank}`)),
          st.insured ? h('p', { class: 'insured' }, '🛡️ 보험 적용 중') : null)));

      parts.push(h('div', { class: `turn pc${st.turn + 1}` }, human() ? `${names[st.turn]} 차례` : `${names[st.turn]} 고민 중…`));
      if (human()) {
        parts.push(h('div', { class: 'row rl-actions' },
          h('button', { class: 'btn rl-pull', type: 'button', disabled: busy, onClick: () => act('pull') }, `당기기 (+${R.pullReward(r)})`),
          h('button', { class: 'btn primary', type: 'button', disabled: busy || !R.canStop(st), onClick: () => act('stop') }, `멈추기 (+${st.bank})`)));
        parts.push(h('button', { class: 'btn block', type: 'button', disabled: busy || !R.canSkip(st), onClick: () => act('skip') },
          `🃏 패스 (${st.players[st.turn].skips}장)`));
        if (!party) parts.push(h('div', { class: 'items' }, itemButton('insure', useInsure, { dealer, disabled: busy || st.insured })));
      }
      replace(board, parts);
    }
    render();
  }

  if (ctx.preset) start(); else showSetup();
  return () => { alive = false; removeOverlays(); };
}
