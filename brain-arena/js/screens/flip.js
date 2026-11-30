import * as F from '../logic/flip.js';
import {
  h, replace, removeOverlays, MODES, isAI, aiLevel,
} from '../core/ui.js';
import { setupView, finishView, itemButton } from '../core/game-kit.js';
import { dealerBar } from '../core/dealer.js';
import { GAME_LINES } from '../core/dialogue.js';
import { sfx, vibrate } from '../core/fx.js';

const T = GAME_LINES.flip;
const BOT_NAMES = ['카이', '노바', '렉스'];
const BUZZ_MS = 12000;

const game = {
  id: 'flip',
  title: '플립 카운트',
  emoji: '🔄',
  tagline: '가장 적게 뒤집어 목표 합을 만들어라',
  isNew: true,
  rules: [
    `앞뒷면 숫자가 다른 타일 ${F.TILES}장이 앞면으로 놓여 있습니다. 모서리의 작은 숫자가 뒷면입니다.`,
    '타일을 탭해 뒤집어, 모든 타일의 합을 목표 숫자로 만드세요. 단, 뒤집는 횟수가 최소여야 정답입니다.',
    '먼저 푼 순서대로 3점 · 2점 · 1점. 틀리면 −1점, 합은 맞지만 최소가 아니면 0점입니다. 문제마다 한 번만 제출할 수 있습니다.',
    '파티 모드는 버저를 먼저 누른 사람이 12초 안에 뒤집고 제출합니다.',
    `총 ${F.QUESTIONS}문제, 점수가 가장 높은 사람이 승리합니다.`,
  ],
  mount,
};
export default game;

const MODE_OPTIONS = MODES.map((m) => (m.id === 'pvp' ? { ...m, label: '파티 (한 폰 2~4인)' } : m));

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

    for (let i = 0; i < F.QUESTIONS; i++) {
      const gained = await ask(i, F.createPuzzle(Math.random));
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

    function ask(index, p) {
      return new Promise((resolve) => {
        const gained = Array(n).fill(0);
        const done = Array(n).fill(false); // 제출 완료(또는 탈락)
        const verdicts = Array(n).fill(null);
        let solvedCount = 0;
        let flipped = new Set();
        let timeLeft = F.QUESTION_MS;
        let last = performance.now();
        let buzz = null;
        let ended = false;
        const clues = [];
        const bots = party ? [] : names.map((_, k) => (k === 0 ? null : (() => { const b = F.botAnswer(aiLevel(mode), Math.random); return { ...b, at: performance.now() + b.delay }; })()));
        dealer.say(T.question(index + 1, p.target), 'neutral');

        const timerFill = h('div', { class: 'bh-timer-fill' });
        const timeText = h('span', { class: 'bh-time' });
        const scoreRow = h('div', { class: 'bh-scores' });
        const tilesEl = h('div', { class: 'fl-tiles' });
        const sumEl = h('div', { class: 'fl-sum' });
        const statusEl = h('p', { class: 'bh-status' });
        const bottom = h('div', {});
        replace(root, h('section', { class: 'play flip-game' },
          dealer.el,
          h('div', { class: 'bh-head' },
            h('div', {}, h('p', { class: 'kicker' }, `QUESTION ${index + 1} / ${F.QUESTIONS}`), h('p', { class: 'bh-target' }, '목표 합 ', h('strong', {}, String(p.target)))),
            h('div', { class: 'bh-clock' }, timeText)),
          h('div', { class: 'bh-timer' }, timerFill),
          scoreRow, sumEl, tilesEl, statusEl, bottom));

        const canFlip = () => !ended && (party ? !!buzz : !done[0]);

        function submit(player, set) {
          if (ended || done[player]) return;
          done[player] = true;
          const v = F.judge(p, set);
          verdicts[player] = v;
          if (v === 'ok') {
            gained[player] += party ? 3 : F.pointsFor(solvedCount);
            solvedCount += 1;
            if (solvedCount === 1) dealer.say(T.first(names[player]), 'surprised');
          } else if (v === 'wrong') {
            gained[player] += F.WRONG_POINTS;
          } else if (player === 0 || party) dealer.say(T.notMin, 'smug');
          if (player === 0 || party) { sfx(v === 'ok' ? 'good' : 'bad'); vibrate(v === 'ok' ? 20 : 60); } else sfx('chip');
          if (party) {
            buzz = null;
            flipped = new Set();
            if (v === 'ok' || done.every(Boolean)) { finish(); return; }
          } else if (done.every(Boolean)) { finish(); return; }
          paint();
        }

        function press(player) {
          if (ended || buzz || done[player]) return;
          buzz = { player, until: performance.now() + BUZZ_MS };
          flipped = new Set();
          sfx('round'); vibrate([30, 30, 30]);
          dealer.say(`${names[player]}! 12초 드리죠.`, 'surprised');
          paint();
        }

        function toggle(i) {
          if (!canFlip()) return;
          if (flipped.has(i)) flipped.delete(i); else flipped.add(i);
          sfx('tap');
          paint();
        }

        function useThread() {
          const t = F.clueTile(p, clues, Math.random);
          if (t === null) return false;
          clues.push(t);
          setTimeout(paint);
          return true;
        }

        function paint() {
          const solution = ended ? F.maskToSet(p.ways[0], p.tiles.length) : null;
          const showSet = ended ? solution : flipped;
          replace(scoreRow, names.map((nm, k) => h('span', { class: `bh-score pc${k + 1}${buzz?.player === k ? ' active' : ''}` },
            nm, done[k] && !ended ? h('small', { class: 'answered' }, '✓') : null, h('b', {}, String(totals[k] + gained[k])))));
          replace(tilesEl, p.tiles.map((t, i) => {
            const isF = showSet.has(i);
            return h('button', {
              class: `fl-tile${isF ? ' flipped' : ''}${clues.includes(i) && !ended ? ' clue' : ''}${ended && isF ? ' sol' : ''}`,
              type: 'button', disabled: !canFlip(), onClick: () => toggle(i),
              'aria-label': `타일 ${i + 1}: 지금 ${F.faceValue(t, isF)}, 반대면 ${F.faceValue(t, !isF)}`,
            },
            h('span', { class: 'fl-inner' },
              h('span', { class: 'fl-face fl-front' }, h('b', {}, String(t.front)), h('small', {}, String(t.back))),
              h('span', { class: 'fl-face fl-back' }, h('b', {}, String(t.back)), h('small', {}, String(t.front)))));
          }));
          const sum = F.sumWith(p.tiles, showSet);
          replace(sumEl,
            h('span', {}, '현재 합 ', h('strong', { class: sum === p.target ? 'hit' : '' }, String(sum))),
            h('span', {}, '뒤집은 수 ', h('strong', {}, String(showSet.size))),
            h('span', {}, '목표와 차이 ', h('strong', {}, `${p.target - sum >= 0 ? '+' : ''}${p.target - sum}`)));
          if (ended) return;
          const actions = [];
          if (canFlip()) {
            actions.push(h('div', { class: 'row' },
              h('button', { class: 'btn', type: 'button', disabled: !flipped.size, onClick: () => { flipped = new Set(); paint(); } }, '초기화'),
              h('button', { class: 'btn primary', type: 'button', disabled: !flipped.size, onClick: () => submit(party ? buzz.player : 0, new Set(flipped)) }, `제출 (${flipped.size}번)`)));
          }
          if (party) {
            statusEl.textContent = buzz ? `${names[buzz.player]} 푸는 중…` : '풀었다면 버저!';
            actions.push(h('div', { class: `bh-buzzers n${n}` }, names.map((nm, k) => h('button', {
              class: `bh-buzzer pc${k + 1}${buzz?.player === k ? ' active' : ''}`, type: 'button',
              disabled: (!!buzz && buzz.player !== k) || done[k],
              onPointerdown: (e) => { e.preventDefault(); press(k); },
            }, h('span', {}, nm), h('small', {}, done[k] ? '완료' : '버저')))));
          } else {
            statusEl.textContent = done[0] ? '다른 사람을 기다리는 중…' : '타일을 탭해 뒤집으세요';
            if (!done[0]) actions.push(h('div', { class: 'items' }, itemButton('thread', useThread, { dealer, disabled: clues.length >= p.min })));
          }
          replace(bottom, actions);
        }

        function finish() {
          if (ended) return;
          ended = true;
          stopTick();
          buzz = null;
          dealer.say(solvedCount ? T.reveal(p.min) : `${T.nobody} ${T.reveal(p.min)}`, solvedCount ? 'neutral' : 'smug');
          sfx('reveal');
          paint();
          statusEl.textContent = `정답 예시: 빛나는 타일 ${p.min}장을 뒤집기${p.ways.length > 1 ? ` (최소 해 ${p.ways.length}가지)` : ''}`;
          const label = { ok: '정답', notMin: '최소 아님', wrong: '오답' };
          replace(bottom,
            h('p', { class: 'nut-results' }, names.map((nm, k) => h('span', { class: `pc${k + 1}` },
              `${nm} ${gained[k] > 0 ? '+' : ''}${gained[k]}${verdicts[k] ? ` (${label[verdicts[k]]})` : ''}`))),
            h('button', { class: 'btn primary block', type: 'button', onClick: () => resolve(gained) }, index === F.QUESTIONS - 1 ? '최종 결과 보기' : '다음 문제'));
        }

        paint();
        tick = setInterval(() => {
          if (!alive) { stopTick(); return; }
          const now = performance.now();
          const dt = now - last;
          last = now;
          if (party && buzz) {
            if (now >= buzz.until) submit(buzz.player, new Set(flipped)); // 시간 초과 시 그대로 제출
          } else {
            timeLeft -= dt;
          }
          bots.forEach((b, k) => {
            if (!b || done[k] || now < b.at) return;
            // 오답 AI는 타일 1장만 뒤집어 제출 (최소가 2 이상이므로 항상 오답)
            submit(k, b.correct ? F.maskToSet(p.ways[0], p.tiles.length) : new Set([k % p.tiles.length]));
          });
          timerFill.style.width = `${Math.max(0, (timeLeft / F.QUESTION_MS) * 100)}%`;
          timerFill.classList.toggle('low', timeLeft < 7000);
          timeText.textContent = `${Math.max(0, Math.ceil(timeLeft / 1000))}초`;
          if (buzz) statusEl.textContent = `${names[buzz.player]} 푸는 중… ${Math.ceil((buzz.until - now) / 1000)}초`;
          if (timeLeft <= 0) finish();
        }, 100);
      });
    }
  }

  if (ctx.preset) start(); else showSetup();
  return () => { alive = false; stopTick(); removeOverlays(); };
}
