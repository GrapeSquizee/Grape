// 시즌 허브: 진행 현황, 스테이지 입장, 결과 처리(기권 포함)
import { h, replace, MODES } from '../core/ui.js';
import { dealerBar, cutscene } from '../core/dealer.js';
import { LINES, pickLine } from '../core/dialogue.js';
import { getProfile, updateProfile } from '../core/profile.js';
import { sfx, confetti, roundIntro } from '../core/fx.js';
import { addChips } from '../logic/economy.js';
import * as S from '../logic/season.js';
import { GAME_BY_ID } from '../games.js';
import { track } from '../core/analytics.js';
import { getOps } from '../core/ops.js';
import { boostChips, isGameEnabled } from '../logic/ops.js';
import { today } from '../core/profile.js';

const modeLabel = (id) => MODES.find((m) => m.id === id)?.label ?? id;
const hearts = (n) => h('span', { class: 'hearts', 'aria-label': `목숨 ${n}개` },
  Array.from({ length: S.START_LIVES }, (_, i) => h('span', { class: i < n ? 'on' : 'off' }, i < n ? '♥' : '♡')));

/** 스테이지 화면에 들어갈 때 호출 (app.js) — 이탈 시 기권 처리를 위해 표시 */
export function markRoundEntered() {
  updateProfile((p) => ({ ...p, season: { ...p.season, inRound: true, pending: null } }));
}

/** 스테이지 게임이 끝났을 때 (결과 카드 표시 시점) 결과를 임시 저장 */
export function markRoundPending(outcome) {
  updateProfile((p) => (p.season?.inRound ? { ...p, season: { ...p.season, pending: outcome } } : p));
}

/** 허브 진입 시: 진행 중이던 스테이지 결과를 반영. 반환: 반영된 결과 종류 */
function resolvePendingRound() {
  const season = getProfile().season;
  if (!season?.inRound) return null;
  const outcome = season.pending || 'loss';
  const kind = season.pending ? outcome : 'forfeit';
  const clean = { ...season, inRound: false, pending: null };
  const { season: next, chips: base } = S.applyResult(clean, outcome);
  const chips = boostChips(base, getOps(), today());
  updateProfile((p) => {
    let np = addChips({ ...p, season: next }, chips);
    if (next.status !== 'playing') np = { ...np, best: S.updateBest(p.best, next) };
    return np;
  });
  if (next.status !== 'playing') track(`season-${next.status}`);
  return { kind, chips, season: next };
}

export async function mountSeason(root) {
  const res = resolvePendingRound();
  const dealer = dealerBar('', 'neutral');

  if (res) {
    const { kind, chips, season } = res;
    if (season.status === 'cleared') {
      sfx('win'); confetti(120);
      render(); // 배경에 결과 화면을 깔고 컷신
      await cutscene(LINES.seasonCleared, { title: `시즌 ${season.number} 우승` });
    } else if (season.status === 'eliminated') {
      sfx('lose');
      render();
      await cutscene(LINES.seasonEliminated, { title: `시즌 ${season.number} 탈락` });
    } else if (kind === 'win') {
      sfx('chip');
      dealer.say(`${pickLine(LINES.seasonRoundWin)} 보상 ${chips}칩을 드리죠.`, 'smile');
    } else if (kind === 'draw') {
      dealer.say(pickLine(LINES.seasonRoundDraw), 'neutral');
    } else if (kind === 'forfeit') {
      sfx('bad');
      dealer.say(`${pickLine(LINES.seasonForfeit)} 목숨이 하나 줄었습니다.`, 'smug');
    } else {
      sfx('bad');
      dealer.say(pickLine(LINES.seasonRoundLoss), 'smug');
    }
  }
  render();

  function render() {
    const p = getProfile();
    const season = p.season;
    const parts = [dealer.el];

    if (!season) {
      if (!res) dealer.say('시즌에 도전하시겠습니까? 네 개의 무대, 두 번의 기회뿐입니다.', 'smug');
      parts.push(h('div', { class: 'card season-intro' },
        h('h2', {}, '🏆 시즌 도전'),
        h('ul', { class: 'bullets' },
          h('li', {}, `${S.SEASON_GAMES.length}개 게임 중 4개가 무작위 순서의 스테이지로 등장합니다.`),
          h('li', {}, '스테이지가 올라갈수록 AI가 강해집니다. (쉬움 → 보통 → 보통 → 어려움)'),
          h('li', {}, `패배하면 목숨을 잃고 재도전합니다. 목숨은 ${S.START_LIVES}개.`),
          h('li', {}, `스테이지 보상 ${S.ROUND_REWARDS.join(' / ')}칩, 우승 보너스 ${S.CLEAR_BONUS}칩.`),
          h('li', {}, '스테이지 도중 나가면 기권(패배)으로 처리됩니다.')),
        p.best.played ? h('p', { class: 'muted small' }, `기록: 도전 ${p.best.played}회 · 우승 ${p.best.clears}회 · 최고 ${p.best.maxRound}스테이지`) : null,
        h('button', { class: 'btn primary block', type: 'button', onClick: begin }, '시즌 시작')));
      replace(root, h('section', { class: 'season' }, parts));
      return;
    }

    const done = season.status !== 'playing';
    parts.push(h('div', { class: `card season-head ${season.status}` },
      h('div', {},
        h('p', { class: 'kicker' }, `SEASON ${season.number}`),
        h('h2', {}, season.status === 'cleared' ? '🏆 우승!' : season.status === 'eliminated' ? '탈락' : `스테이지 ${season.round + 1} / 4`)),
      h('div', { class: 'season-stats' }, hearts(season.lives), h('span', { class: 'earned' }, `🪙 ${season.earned}`))));

    parts.push(h('ol', { class: 'track' }, season.order.map((gid, i) => {
      const g = GAME_BY_ID[gid];
      const state = i < season.round ? 'cleared' : i === season.round && !done ? 'current' : (season.status === 'eliminated' && i === season.round ? 'failed' : 'locked');
      const known = i <= season.round || done;
      return h('li', { class: `track-node ${state}` },
        h('span', { class: 'node-dot', 'aria-hidden': 'true' }, state === 'cleared' ? '✓' : state === 'failed' ? '✕' : String(i + 1)),
        h('span', { class: 'node-body' },
          h('strong', {}, known ? `${g.emoji} ${g.title}` : '❓ 비공개 스테이지'),
          h('span', { class: 'muted small' }, `${modeLabel(S.ROUND_MODES[i])} · 보상 ${S.ROUND_REWARDS[i]}칩`)));
    })));

    if (!done) {
      if (!res) dealer.say(`다음 무대는 ${GAME_BY_ID[season.order[season.round]].title}입니다. 준비되셨나요?`, 'neutral');
      parts.push(h('button', { class: 'btn primary block big', type: 'button', onClick: enter }, `스테이지 ${season.round + 1} 입장`));
      parts.push(h('a', { class: 'btn block', href: '#/dealer/shop' }, '🚪 딜러룸에서 준비하기'));
      parts.push(h('button', {
        class: 'link center-block', type: 'button',
        onClick: () => {
          if (!confirm('시즌을 포기할까요? 지금까지 얻은 칩은 유지됩니다.')) return;
          updateProfile((pp) => ({ ...pp, season: null, best: S.updateBest(pp.best, { ...season, status: 'eliminated' }) }));
          dealer.say('포기도 선택입니다. 다음 시즌에 뵙죠.', 'neutral');
          render();
        },
      }, '시즌 포기'));
    } else {
      parts.push(h('div', { class: 'card center' },
        h('p', {}, `획득 칩 ${season.earned}개 · ${season.round}개 스테이지 통과`),
        h('button', {
          class: 'btn primary block', type: 'button',
          onClick: () => { updateProfile((pp) => ({ ...pp, season: null })); begin(); },
        }, '새 시즌 도전')));
    }
    replace(root, h('section', { class: 'season' }, parts));
  }

  async function begin() {
    await cutscene(LINES.seasonIntro, { title: '시즌 개막' });
    updateProfile((p) => ({ ...p, season: S.createSeason(Math.random, (p.best.played || 0) + 1, getOps().disabledGames) }));
    track('season-start');
    dealer.say('시즌이 시작되었습니다. 첫 무대로 모시죠.', 'smile');
    render();
  }

  async function enter() {
    const season = getProfile().season;
    const stage = S.currentStage(season);
    const g = GAME_BY_ID[stage.game];
    if (!isGameEnabled(getOps(), stage.game)) {
      dealer.say(`${g.title}은(는) 지금 점검 중입니다. 기다려 주시면 목숨은 잃지 않습니다.`, 'neutral');
      return;
    }
    await roundIntro(`SEASON ${season.number} · STAGE ${stage.round + 1}`, g.title, `${modeLabel(stage.mode)} · ${'♥'.repeat(season.lives)}`);
    location.hash = '#/season/round';
  }
}

/** app.js가 스테이지 게임을 띄울 때 쓰는 프리셋 */
export function currentPreset() {
  const season = getProfile().season;
  const stage = season && S.currentStage(season);
  if (!stage) return null;
  return { game: stage.game, config: { mode: stage.mode, ...stage.options } };
}
