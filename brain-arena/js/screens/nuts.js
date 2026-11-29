import * as P from '../logic/poker.js';
import {
  h, replace, removeOverlays, MODES, isAI, aiLevel,
} from '../core/ui.js';
import { setupView, finishView, itemButton } from '../core/game-kit.js';
import { dealerBar } from '../core/dealer.js';
import { GAME_LINES } from '../core/dialogue.js';
import { sfx, vibrate } from '../core/fx.js';

const T = GAME_LINES.nuts;
const BOT_NAMES = ['카이', '노바', '렉스'];
const BUZZ_MS = 6000;

const game = {
  id: 'nuts',
  title: '너트 헌터',
  emoji: '🂡',
  tagline: '공개된 다섯 장, 가장 강한 패를 먼저 찾아라',
  isNew: true,
  rules: [
    '보드에 카드 5장이 공개됩니다. 여기에 홀카드 2장을 더해 만들 수 있는 가장 강한 패(너트)를 찾습니다.',
    '보기 4개 중 너트를 만드는 2장을 고르세요. 각자 한 번만 답할 수 있습니다.',
    '맞힌 순서대로 3점 · 2점 · 1점, 틀리면 −1점입니다.',
    '파티 모드는 버저를 먼저 누른 사람이 6초 안에 답합니다. 맞히면 3점, 틀리면 −1점이고 그 문제에서 빠집니다.',
    `총 ${P.QUESTIONS}문제, 점수가 가장 높은 사람이 승리합니다.`,
  ],
  mount,
};
export default game;

const MODE_OPTIONS = MODES.map((m) => (m.id === 'pvp' ? { ...m, label: '파티 (한 폰 2~4인)' } : m));

const cardEl = (c, cls = '') => h('span', { class: `pcard ${P.isRed(c) ? 'red' : 'black'} ${cls}` },
  h('b', {}, P.RANKS[P.rankOf(c)]), h('i', {}, P.SUITS[P.suitOf(c)]));

function mount(root, ctx) {
  let alive = true;
  let tick = null;
  let config = { mode: 'ai-normal', bots: '2', players: '3', ...ctx.initial, ...ctx.preset?.config };
  const stopTick = () => { if (tick) { clearInterval(tick); tick = null; } };

  const showSetup = () => replace(root, setupView({
    game,
    fields: [
      { key: 'mode', label: '상대', options: MODE_OPTIONS, value: config.mode },
      { key: 'bots', label: 'AI 라이벌 수 (AI 대전)', options: ['1', '2', '3'].map((id) => ({ id, label: `${id}명` })), value: config.bots },
      { key: 'players', label: '파티 인원 (파티 모드)', options: ['2', '3', '4'].map((id) => ({ id, label: `${id}명` })), value: config.players },
    ],
    onStart: (v) => { config = v; start(); },
  }));

  async function start() {
    removeOverlays();
    stopTick();
    const settle = ctx.settle();
    const mode = config.mode;
    const party = !isAI(mode);
    const names = party
      ? Array.from({ length: Number(config.players) }, (_, i) => `플레이어 ${i + 1}`)
      : ['나', ...BOT_NAMES.slice(0, Number(config.bots))];
    const n = names.length;
    const totals = Array(n).fill(0);
    const dealer = dealerBar(T.intro, 'smile');

    for (let i = 0; i < P.QUESTIONS; i++) {
      const q = P.createQuestion(Math.random);
      const gained = await ask(i, q);
      if (!alive) return;
      gained.forEach((g, k) => { totals[k] += g; });
    }

    const max = Math.max(...totals);
    const top = totals.map((s, k) => [s, k]).filter(([s]) => s === max).map(([, k]) => k);
    let winner;
    if (top.length === 1) winner = top[0];
    else if (party) winner = null;
    else winner = top.includes(0) ? null : top[0];
    const ranking = totals.map((s, k) => ({ s, k })).sort((a, b) => b.s - a.s);
    replace(root, h('section', { class: 'play' },
      dealer.el,
      finishView({
        ctx, settle, mode, winner, dealer, names,
        detail: ranking.map((r, idx) => `${idx + 1}위 ${names[r.k]} ${r.s}점`).join(' · '),
        onRematch: start, onSetup: showSetup,
      }),
      h('ol', { class: 'ranking' }, ranking.map((r, idx) => h('li', { class: `pc${r.k + 1}` },
        h('span', { class: 'rank' }, `${idx + 1}`), h('span', {}, names[r.k]), h('strong', {}, `${r.s}점`))))));

    /** 한 문제. 각 플레이어가 얻은 점수 배열로 resolve */
    function ask(index, q) {
      return new Promise((resolve) => {
        const gained = Array(n).fill(0);
        const answers = Array(n).fill(null); // 선택한 보기 번호
        const out = Array(n).fill(false); // 파티: 이 문제에서 빠짐
        let correctCount = 0;
        let timeLeft = P.QUESTION_MS;
        let last = performance.now();
        let buzz = null;
        let ended = false;
        const removed = [];
        const bots = party ? [] : names.map((_, k) => (k === 0 ? null : { ...P.botAnswer(q, aiLevel(mode), Math.random), at: performance.now() }));
        bots.forEach((b) => { if (b) b.at += b.delay; });
        dealer.say(T.question(index + 1), 'neutral');

        const timerFill = h('div', { class: 'bh-timer-fill' });
        const timeText = h('span', { class: 'bh-time' });
        const scoreRow = h('div', { class: 'bh-scores' });
        const optionsEl = h('div', { class: 'nut-options' });
        const statusEl = h('p', { class: 'bh-status' });
        const bottom = h('div', {});

        replace(root, h('section', { class: 'play nuts' },
          dealer.el,
          h('div', { class: 'bh-head' },
            h('div', {}, h('p', { class: 'kicker' }, `QUESTION ${index + 1} / ${P.QUESTIONS}`), h('p', { class: 'bh-target' }, '너트를 찾아라')),
            h('div', { class: 'bh-clock' }, timeText)),
          h('div', { class: 'bh-timer' }, timerFill),
          scoreRow,
          h('div', { class: 'felt board5' }, q.board.map((c, i) => cardEl(c, `deal d${i}`))),
          statusEl, optionsEl, bottom));

        function answer(player, choice) {
          if (ended || answers[player] !== null || out[player]) return;
          answers[player] = choice;
          const ok = choice === q.answer;
          if (ok) {
            const pts = party ? 3 : P.pointsFor(correctCount);
            correctCount += 1;
            gained[player] += pts;
            if (correctCount === 1) dealer.say(T.first(names[player]), 'surprised');
          } else {
            gained[player] += P.WRONG_POINTS;
          }
          if (player === 0 || party) { sfx(ok ? 'good' : 'bad'); vibrate(ok ? 20 : 60); } else sfx('chip');
          if (party) {
            buzz = null;
            if (ok) { finish(); return; }
            out[player] = true;
            if (out.every(Boolean)) { finish(); return; }
          } else if (answers.every((a) => a !== null)) { finish(); return; }
          paint();
        }

        function press(player) {
          if (ended || buzz || out[player]) return;
          buzz = { player, until: performance.now() + BUZZ_MS };
          sfx('round'); vibrate([30, 30, 30]);
          dealer.say(`${names[player]}! 6초 드리죠.`, 'surprised');
          paint();
        }

        function useHint() {
          const x = P.eliminateOne(q, removed, Math.random);
          if (x === null) return false;
          removed.push(x);
          setTimeout(paint);
          return true;
        }

        function paint() {
          replace(scoreRow, names.map((nm, k) => h('span', { class: `bh-score pc${k + 1}${buzz?.player === k ? ' active' : ''}` },
            nm, answers[k] !== null && !ended ? h('small', { class: 'answered' }, '✓') : null, h('b', {}, String(totals[k] + gained[k])))));
          const canAnswer = !ended && (party ? !!buzz : answers[0] === null);
          replace(optionsEl, q.options.map((o, i) => {
            const mine = !party && answers[0] === i;
            const cls = ['nut-opt'];
            if (removed.includes(i)) cls.push('removed');
            if (mine) cls.push('picked');
            if (ended && i === q.answer) cls.push('correct');
            if (ended && mine && i !== q.answer) cls.push('wrong');
            return h('button', {
              class: cls.join(' '), type: 'button', disabled: !canAnswer || removed.includes(i),
              onClick: () => answer(party ? buzz.player : 0, i),
            },
            h('span', { class: 'opt-label' }, 'ABCD'[i]),
            h('span', { class: 'opt-cards' }, o.hole.map((c) => cardEl(c, 'small'))),
            ended ? h('span', { class: 'opt-name' }, P.describe(o.score)) : null);
          }));
          if (ended) return;
          if (party) {
            statusEl.textContent = buzz ? `${names[buzz.player]} 답변 중…` : '알았다면 버저!';
            replace(bottom, h('div', { class: `bh-buzzers n${n}` }, names.map((nm, k) => h('button', {
              class: `bh-buzzer pc${k + 1}${buzz?.player === k ? ' active' : ''}`, type: 'button',
              disabled: (!!buzz && buzz.player !== k) || out[k],
              onPointerdown: (e) => { e.preventDefault(); press(k); },
            }, h('span', {}, nm), h('small', {}, out[k] ? '탈락' : '버저')))));
          } else {
            statusEl.textContent = answers[0] === null ? '너트를 만드는 두 장을 고르세요' : '다른 사람을 기다리는 중…';
            replace(bottom, h('div', { class: 'items' }, itemButton('hint', useHint, { dealer, disabled: answers[0] !== null || removed.length > 0 })));
          }
        }

        function finish() {
          if (ended) return;
          ended = true;
          stopTick();
          buzz = null;
          if (correctCount === 0) dealer.say(`${T.nobody} ${T.reveal(q.nutName)}`, 'smug');
          else dealer.say(T.reveal(q.nutName), 'neutral');
          sfx('reveal');
          paint();
          statusEl.textContent = `너트: ${q.nutName}${q.nutCount > 1 ? ` (만드는 조합 ${q.nutCount}가지)` : ''}`;
          replace(bottom,
            h('p', { class: 'nut-results' }, names.map((nm, k) => h('span', { class: `pc${k + 1}` }, `${nm} ${gained[k] > 0 ? '+' : ''}${gained[k]}`))),
            h('button', { class: 'btn primary block', type: 'button', onClick: () => resolve(gained) }, index === P.QUESTIONS - 1 ? '최종 결과 보기' : '다음 문제'));
        }

        paint();
        tick = setInterval(() => {
          if (!alive) { stopTick(); return; }
          const now = performance.now();
          const dt = now - last;
          last = now;
          if (party && buzz) {
            if (now >= buzz.until) answer(buzz.player, -1); // 시간 초과 = 오답
          } else {
            timeLeft -= dt;
          }
          bots.forEach((b, k) => { if (b && answers[k] === null && now >= b.at) answer(k, b.choice); });
          timerFill.style.width = `${Math.max(0, (timeLeft / P.QUESTION_MS) * 100)}%`;
          timerFill.classList.toggle('low', timeLeft < 5000);
          timeText.textContent = `${Math.max(0, Math.ceil(timeLeft / 1000))}초`;
          if (buzz) statusEl.textContent = `${names[buzz.player]} 답변 중… ${Math.ceil((buzz.until - now) / 1000)}초`;
          if (timeLeft <= 0) finish();
        }, 100);
      });
    }
  }

  if (ctx.preset) start(); else showSetup();
  return () => { alive = false; stopTick(); removeOverlays(); };
}
