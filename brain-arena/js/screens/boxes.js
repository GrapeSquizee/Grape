import * as L from '../logic/boxes.js';
import {
  h, s as svg, replace, sleep, setupScreen, removeOverlays, resultCard, outcomeText,
  MODES, isAI, aiLevel, playerNames,
} from '../core/ui.js';

const game = {
  id: 'boxes',
  title: '선긋기 점령전',
  emoji: '🔲',
  tagline: '네 번째 선을 긋는 자가 땅을 가진다',
  rules: [
    '번갈아 이웃한 두 점 사이에 선을 하나 긋습니다.',
    '상자의 네 번째 변을 그으면 그 상자를 차지하고, 한 번 더 둡니다.',
    '모든 상자가 채워지면 더 많이 차지한 쪽이 승리합니다.',
    '세 번째 변을 긋는 건 상대에게 상자를 내주는 셈이니 조심하세요.',
  ],
  mount,
};
export default game;

const GAP = 60;
const PAD = 18;

function mount(root, ctx) {
  let alive = true;
  let config = { mode: 'ai-normal', size: '3' };

  const showSetup = () => replace(root, setupScreen({
    game,
    fields: [
      { key: 'mode', label: '상대', options: MODES, value: config.mode },
      { key: 'size', label: '판 크기', options: [{ id: '3', label: '3×3' }, { id: '4', label: '4×4' }, { id: '5', label: '5×5' }], value: config.size },
    ],
    onStart: (v) => { config = v; start(); },
  }));

  function start() {
    const record = ctx.once();
    removeOverlays();
    const mode = config.mode;
    const names = playerNames(mode);
    const n = Number(config.size);
    let st = L.createBoxes({ rows: n, cols: n });
    let busy = false;
    const board = h('section', { class: 'play' });
    replace(root, board);

    const same = (a, b) => a && b && a.t === b.t && a.r === b.r && a.c === b.c;
    const coords = (e) => (e.t === 'h'
      ? [PAD + e.c * GAP, PAD + e.r * GAP, PAD + (e.c + 1) * GAP, PAD + e.r * GAP]
      : [PAD + e.c * GAP, PAD + e.r * GAP, PAD + e.c * GAP, PAD + (e.r + 1) * GAP]);

    async function play(e) {
      st = L.applyMove(st, e);
      render();
      while (isAI(mode) && !st.over && st.turn === 1) {
        busy = true;
        render();
        await sleep(450);
        if (!alive) return;
        st = L.applyMove(st, L.aiMove(st, aiLevel(mode), Math.random));
        busy = false;
        render();
      }
    }

    function render() {
      const human = !isAI(mode) || st.turn === 0;
      const size = PAD * 2 + n * GAP;
      const g = svg('svg', { viewBox: `0 0 ${size} ${size}`, class: 'boxes-board', role: 'img', 'aria-label': '선긋기 판' });
      st.boxes.forEach((owner, i) => {
        if (owner === -1) return;
        const r = Math.floor(i / n);
        const c = i % n;
        g.append(svg('rect', { x: PAD + c * GAP + 4, y: PAD + r * GAP + 4, width: GAP - 8, height: GAP - 8, rx: 6, class: `box p${owner + 1}` }));
        g.append(svg('text', { x: PAD + c * GAP + GAP / 2, y: PAD + r * GAP + GAP / 2 + 7, class: `box-label p${owner + 1}`, 'text-anchor': 'middle' }, owner === 0 ? '1' : '2'));
      });
      for (const e of L.allEdges(st)) {
        const [x1, y1, x2, y2] = coords(e);
        const drawn = L.isDrawn(st, e);
        g.append(svg('line', { x1, y1, x2, y2, class: `edge${drawn ? ' drawn' : ''}${same(e, st.lastMove) ? ' last' : ''}` }));
        if (!drawn && human && !busy && !st.over) {
          g.append(svg('line', { x1, y1, x2, y2, class: 'edge-hit', onClick: () => play(e) }));
        }
      }
      for (let r = 0; r <= n; r++) for (let c = 0; c <= n; c++) g.append(svg('circle', { cx: PAD + c * GAP, cy: PAD + r * GAP, r: 5, class: 'dot' }));

      const parts = [h('div', { class: 'scorebar' },
        h('span', { class: 'p1' }, names[0], h('b', { class: 'score' }, String(st.scores[0]))),
        h('span', { class: 'muted' }, `${n * n}칸`),
        h('span', { class: 'p2' }, names[1], h('b', { class: 'score' }, String(st.scores[1]))))];
      if (st.over) {
        const o = outcomeText(mode, L.winner(st));
        record(mode, o.outcome);
        parts.push(resultCard({ ...o, detail: `${st.scores[0]} : ${st.scores[1]}`, onRematch: start, onSetup: showSetup }));
      } else {
        parts.push(h('div', { class: `turn p${st.turn + 1}` }, busy ? 'AI가 생각 중…' : `${names[st.turn]} 차례`));
      }
      parts.push(h('div', { class: 'board-wrap' }, g));
      replace(board, parts);
    }
    render();
  }

  showSetup();
  return () => { alive = false; removeOverlays(); };
}
