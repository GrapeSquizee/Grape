import * as B from '../logic/blocks.js';
import {
  h, replace, removeOverlays, MODES, isAI, aiLevel, toast,
} from '../core/ui.js';
import { setupView, finishView, itemButton } from '../core/game-kit.js';
import { dealerBar } from '../core/dealer.js';
import { GAME_LINES } from '../core/dialogue.js';
import { sfx, vibrate, roundIntro } from '../core/fx.js';

const T = GAME_LINES.blocks;
const SIZE = 6;
const AI_ROUND_MS = 60000;
const PARTY_ROUND_MS = 90000;
const BUZZ_MS = 8000;
const WRONG_LOCK_MS = 1500; // AI 대전: 오답 후 잠금
const BUZZ_LOCK_MS = 3000; // 파티: 오답·시간초과 후 버저 잠금
const BOT_NAMES = ['카이', '노바', '렉스'];

const game = {
  id: 'blocks',
  title: '블록 헌트',
  emoji: '🧱',
  tagline: '숫자 속 직사각형을 모두가 동시에 찾는다',
  isNew: true,
  rules: [
    '6×6 숫자 격자에서, 안의 숫자 합이 목표 합과 같은 직사각형(2칸 이상)을 찾습니다.',
    '모서리 칸을 누른 채 반대쪽 모서리까지 끌거나, 두 모서리를 차례로 탭해 고릅니다.',
    '먼저 찾은 사람이 가져가고 칸 수만큼 점수를 얻습니다. 틀리면 −1점.',
    'AI 대전은 라이벌이 실시간으로 동시에 찾고, 파티 모드는 버저를 먼저 누른 사람이 8초 안에 고릅니다.',
    '3라운드 합산 점수가 가장 높은 사람이 승리합니다.',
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

    for (let i = 0; i < B.ROUND_TARGETS.length; i++) {
      const target = B.ROUND_TARGETS[i];
      await roundIntro(`ROUND ${i + 1} / ${B.ROUND_TARGETS.length}`, `목표 합 ${target}`, party ? '버저를 누르고 찾으세요' : '라이벌보다 먼저!');
      if (!alive) return;
      const scores = await playRound(i, target);
      if (!alive) return;
      scores.forEach((s, k) => { totals[k] += s; });
    }

    // 최종 결과
    const max = Math.max(...totals);
    const top = totals.map((s, k) => [s, k]).filter(([s]) => s === max).map(([, k]) => k);
    let winner;
    if (top.length === 1) winner = top[0];
    else if (party) winner = null; // 공동 1위 = 무승부
    else winner = top.includes(0) ? null : top[0]; // 내가 공동 1위면 무승부, 아니면 패배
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

    /** 한 라운드 진행. 라운드 점수 배열로 resolve */
    function playRound(index, target) {
      return new Promise((resolve) => {
        const board = B.createBoard(Math.random, { size: SIZE, target });
        let round = B.createRound({ board, players: n });
        let timeLeft = party ? PARTY_ROUND_MS : AI_ROUND_MS;
        let last = performance.now();
        let anchor = null;
        let cur = null;
        let dragging = false;
        let moved = false;
        let lockUntil = 0; // AI 대전: 나의 잠금
        const buzzLock = Array(n).fill(0);
        let buzz = null; // { player, until }
        let scan = null;
        let ended = false;
        let rivalWarned = false;
        const botNext = names.map(() => performance.now() + B.botDelay(aiLevel(mode), Math.random));
        const feed = [];

        dealer.say(T.round(index + 1, target), 'neutral');

        // ---- DOM (라운드 동안 유지, 부분 갱신) ----
        const cells = [];
        const grid = h('div', { class: 'bh-grid', style: { gridTemplateColumns: `repeat(${SIZE}, 1fr)` } });
        for (let r = 0; r < SIZE; r++) for (let c = 0; c < SIZE; c++) {
          const cell = h('div', { class: 'bh-cell', 'data-r': r, 'data-c': c }, String(board.grid[r * SIZE + c]));
          cells.push(cell);
          grid.append(cell);
        }
        const overlay = h('div', { class: 'bh-overlay', 'aria-hidden': 'true' });
        const gridWrap = h('div', { class: 'bh-wrap' }, grid, overlay);
        const timerBar = h('div', { class: 'bh-timer-fill' });
        const timerText = h('span', { class: 'bh-time' });
        const scoreRow = h('div', { class: 'bh-scores' });
        const foundText = h('span', { class: 'muted small' });
        const feedEl = h('ul', { class: 'bh-feed', 'aria-live': 'polite' });
        const status = h('p', { class: 'bh-status' });
        const buzzRow = h('div', { class: `bh-buzzers n${n}` });
        const itemsEl = h('div', { class: 'items' });

        const header = h('div', { class: 'bh-head' },
          h('div', {}, h('p', { class: 'kicker' }, `ROUND ${index + 1}`), h('p', { class: 'bh-target' }, '목표 합 ', h('strong', {}, String(target)))),
          h('div', { class: 'bh-clock' }, timerText, foundText));

        replace(root, h('section', { class: 'play blocks' },
          dealer.el, header,
          h('div', { class: 'bh-timer' }, timerBar),
          scoreRow, status, gridWrap,
          party ? buzzRow : itemsEl,
          feedEl));

        // ---- 선택 입력 ----
        const cellAt = (x, y) => document.elementFromPoint(x, y)?.closest?.('.bh-cell');
        const rc = (el) => ({ r: Number(el.dataset.r), c: Number(el.dataset.c) });
        const canSelect = () => !ended && (party ? !!buzz : performance.now() >= lockUntil);
        const selector = () => (party ? buzz?.player : 0);

        grid.addEventListener('pointerdown', (e) => {
          const el = e.target.closest('.bh-cell');
          if (!el || !canSelect()) return;
          e.preventDefault();
          const p = rc(el);
          if (anchor && !dragging) { // 두 번째 탭
            commit({ r1: anchor.r, c1: anchor.c, r2: p.r, c2: p.c });
            return;
          }
          anchor = p; cur = p; dragging = true; moved = false;
          grid.setPointerCapture?.(e.pointerId);
          sfx('tap');
          paintSelection();
        });
        grid.addEventListener('pointermove', (e) => {
          if (!dragging || !cur) return;
          const el = cellAt(e.clientX, e.clientY);
          if (!el) return;
          const p = rc(el);
          if (p.r !== cur.r || p.c !== cur.c) { cur = p; moved = true; paintSelection(); }
        });
        const endDrag = () => {
          if (!dragging) return;
          dragging = false;
          if (moved && anchor && cur) commit({ r1: anchor.r, c1: anchor.c, r2: cur.r, c2: cur.c });
        };
        grid.addEventListener('pointerup', endDrag);
        grid.addEventListener('pointercancel', () => { dragging = false; clearSel(); });

        // 라운드 종료·버저 시간초과로 드래그 도중 초기화될 수 있으므로 드래그 상태도 함께 해제
        function clearSel() { anchor = null; cur = null; dragging = false; paintSelection(); }

        function commit(rect) {
          const player = selector();
          if (player === undefined) return;
          const res = B.claim(round, player, rect);
          round = res.round;
          clearSel();
          if (res.result === 'small') return;
          if (res.result === 'ok') {
            sfx('good'); vibrate(20);
            pushFeed(player, `+${res.points}`);
            const area = B.rectArea(rect);
            if (area >= 6) dealer.say(T.big(area), 'surprised');
          } else if (res.result === 'taken') {
            sfx('select');
            dealer.say(T.taken, 'smug');
          } else {
            sfx('bad'); vibrate(60);
            pushFeed(player, '−1');
            dealer.say(T.wrong, 'smug');
            if (party) buzzLock[player] = performance.now() + BUZZ_LOCK_MS;
            else lockUntil = performance.now() + WRONG_LOCK_MS;
          }
          if (party) buzz = null;
          paint();
        }

        function pushFeed(player, text) {
          feed.unshift({ player, text });
          feed.length = Math.min(feed.length, 4);
        }

        function press(player) {
          if (ended || buzz || performance.now() < buzzLock[player]) return;
          buzz = { player, until: performance.now() + BUZZ_MS };
          sfx('round'); vibrate([30, 30, 30]);
          dealer.say(T.buzz(names[player]), 'surprised');
          paint();
        }

        function useScan() {
          const left = B.remaining(round);
          if (!left.length) { toast('남은 직사각형이 없습니다.'); return false; }
          scan = { rect: left[Math.floor(Math.random() * left.length)], until: performance.now() + 2500 };
          dealer.say('저쪽을 보시죠. 오래 비춰 드리진 않습니다.', 'smug');
          setTimeout(paint);
          return 'quiet';
        }

        // ---- 그리기 ----
        const box = (r, cls) => h('div', {
          class: cls,
          style: {
            left: `${(r.c1 / SIZE) * 100}%`, top: `${(r.r1 / SIZE) * 100}%`,
            width: `${((r.c2 - r.c1 + 1) / SIZE) * 100}%`, height: `${((r.r2 - r.r1 + 1) / SIZE) * 100}%`,
          },
        });

        function paintSelection() {
          const sel = anchor && cur ? B.normRect({ r1: anchor.r, c1: anchor.c, r2: cur.r, c2: cur.c }) : null;
          cells.forEach((el) => {
            const r = Number(el.dataset.r); const c = Number(el.dataset.c);
            el.classList.toggle('sel', !!sel && r >= sel.r1 && r <= sel.r2 && c >= sel.c1 && c <= sel.c2);
            el.classList.toggle('anchor', !!anchor && !dragging && anchor.r === r && anchor.c === c);
          });
        }

        let paintedClaims = 0; // 새로 찾은 직사각형만 애니메이션
        function paintOverlay() {
          const parts = round.claims.map((cl, i) => box(cl.rect, `bh-claim pc${cl.player + 1}${i >= paintedClaims ? ' fresh' : ''}`));
          paintedClaims = round.claims.length;
          if (ended) B.remaining(round).forEach((s) => parts.push(box(s, 'bh-missed')));
          if (scan && performance.now() < scan.until) parts.push(box(scan.rect, 'bh-scan'));
          replace(overlay, parts);
        }

        function paintItems() {
          if (party) return;
          replace(itemsEl, itemButton('scan', useScan, { dealer, disabled: ended || !!(scan && performance.now() < scan.until) }));
        }

        function paint() {
          paintOverlay();
          paintSelection();
          replace(scoreRow, names.map((nm, k) => h('span', { class: `bh-score pc${k + 1}${buzz?.player === k ? ' active' : ''}` },
            nm, h('b', {}, String(totals[k] + round.scores[k])))));
          foundText.textContent = `찾음 ${round.claims.length}/${round.solutions.length}`;
          replace(feedEl, feed.map((f) => h('li', { class: `pc${f.player + 1}` }, `${names[f.player]} ${f.text}`)));
          if (party) {
            const now = performance.now();
            replace(buzzRow, names.map((nm, k) => h('button', {
              class: `bh-buzzer pc${k + 1}${buzz?.player === k ? ' active' : ''}`, type: 'button',
              disabled: ended || (!!buzz && buzz.player !== k) || now < buzzLock[k],
              onPointerdown: (e) => { e.preventDefault(); press(k); },
            }, h('span', {}, nm), h('small', {}, now < buzzLock[k] ? '잠김' : '버저'))));
            status.textContent = buzz ? `${names[buzz.player]} 선택 중…` : '찾았다면 버저!';
          } else {
            status.textContent = performance.now() < lockUntil ? '오답! 잠시 대기…' : '드래그하거나 두 모서리를 탭하세요';
          }
          paintItems();
        }

        function paintClock() {
          const total = party ? PARTY_ROUND_MS : AI_ROUND_MS;
          timerBar.style.width = `${Math.max(0, (timeLeft / total) * 100)}%`;
          timerBar.classList.toggle('low', timeLeft < 10000);
          timerText.textContent = `${Math.ceil(timeLeft / 1000)}초`;
          if (buzz) status.textContent = `${names[buzz.player]} 선택 중… ${Math.ceil((buzz.until - performance.now()) / 1000)}초`;
        }

        function finish(reason) {
          if (ended) return;
          ended = true;
          stopTick();
          buzz = null;
          clearSel();
          dealer.say(reason === 'all' ? T.allFound : T.timeUp, 'neutral');
          sfx('reveal');
          paint();
          const next = h('button', { class: 'btn primary block', type: 'button', onClick: () => resolve(round.scores) },
            index === B.ROUND_TARGETS.length - 1 ? '최종 결과 보기' : '다음 라운드');
          status.replaceWith(h('div', { class: 'card bh-summary' },
            h('p', {}, `라운드 ${index + 1} 결과 — `, names.map((nm, k) => `${nm} ${round.scores[k] >= 0 ? '+' : ''}${round.scores[k]}`).join(' · ')),
            B.remaining(round).length ? h('p', { class: 'muted small' }, `점선은 아무도 찾지 못한 직사각형입니다 (${B.remaining(round).length}개).`) : null,
            next));
        }

        // ---- 게임 루프 ----
        paint();
        paintClock();
        tick = setInterval(() => {
          if (!alive) { stopTick(); return; }
          const now = performance.now();
          const dt = now - last;
          last = now;
          if (party && buzz) {
            if (now >= buzz.until) { // 시간 초과 = 오답
              const p = buzz.player;
              round = { ...round, scores: round.scores.map((s, k) => (k === p ? s - B.WRONG_PENALTY : s)) };
              pushFeed(p, '시간초과 −1');
              buzzLock[p] = now + BUZZ_LOCK_MS;
              buzz = null;
              clearSel();
              sfx('bad');
              paint();
            }
          } else {
            timeLeft -= dt;
          }
          if (!party) {
            for (let k = 1; k < n; k++) {
              if (now < botNext[k]) continue;
              botNext[k] = now + B.botDelay(aiLevel(mode), Math.random);
              const pickRect = B.botPick(round, Math.random);
              if (!pickRect) continue;
              const res = B.claim(round, k, pickRect);
              round = res.round;
              pushFeed(k, `+${res.points}`);
              sfx('chip');
              if (!rivalWarned && round.scores[k] - round.scores[0] >= 8) { rivalWarned = true; dealer.say(T.rivalRun(names[k]), 'smug'); }
              paint();
            }
          }
          if (scan && now >= scan.until) { scan = null; paint(); }
          if (!party && lockUntil && now >= lockUntil) { lockUntil = 0; paint(); }
          if (party && buzzLock.some((t) => t && now >= t)) { buzzLock.forEach((t, k) => { if (t && now >= t) buzzLock[k] = 0; }); paint(); }
          paintClock();
          if (B.isComplete(round)) finish('all');
          else if (timeLeft <= 0) finish('time');
        }, 100);
      });
    }
  }

  if (ctx.preset) start(); else showSetup();
  return () => { alive = false; stopTick(); removeOverlays(); };
}
