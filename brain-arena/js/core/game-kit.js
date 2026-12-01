// 게임 화면 공통 부품: 설정 화면, 결과 화면(보상·딜러 반응·연출), 아이템 버튼.
import { h, chips, outcomeText, isAI, toast } from './ui.js';
import { dealerBar } from './dealer.js';
import { LINES, GAME_LINES, pickLine } from './dialogue.js';
import { sfx, vibrate, confetti } from './fx.js';
import { getProfile, updateProfile } from './profile.js';
import { ITEMS, useItem } from '../logic/economy.js';

/** 설정 화면: 딜러 소개 + 규칙 + 옵션 */
export function setupView({ game, fields, onStart }) {
  const values = Object.fromEntries(fields.map((f) => [f.key, f.value]));
  const dealer = dealerBar(GAME_LINES[game.id]?.intro || '', 'smile');
  return h('section', { class: 'setup' },
    dealer.el,
    h('div', { class: 'card rules' },
      h('h2', {}, '규칙'),
      h('ol', {}, game.rules.map((r) => h('li', {}, r)))),
    h('div', { class: 'card' },
      fields.map((f) => chips({ ...f, onChange: (v) => { values[f.key] = v; } })),
      h('button', { class: 'btn primary block', type: 'button', onClick: () => { sfx('select'); onStart({ ...values }); } }, '게임 시작')));
}

/**
 * 결과 카드. 최초 호출 시에만 전적 기록·칩 지급·딜러 반응·연출을 실행한다(재렌더 안전).
 */
export function finishView({ ctx, settle, mode, winner, detail, dealer, onRematch, onSetup, names }) {
  const o = outcomeText(mode, winner, names);
  const { chips: reward, first, event } = settle(mode, o.outcome);
  if (first) {
    const celebrate = !isAI(mode) || o.outcome === 'win';
    if (celebrate) { sfx('win'); vibrate([30, 40, 30]); confetti(); } else if (o.outcome === 'loss') { sfx('lose'); vibrate(80); }
    if (dealer) {
      const pool = !isAI(mode) ? LINES.pvpEnd : LINES[o.outcome];
      dealer.say(pickLine(pool), o.outcome === 'win' ? 'surprised' : o.outcome === 'loss' ? 'smug' : 'neutral');
    }
  }
  const actions = ctx.preset
    ? [h('button', { class: 'btn primary', type: 'button', onClick: () => ctx.exit(o.outcome) }, '시즌으로 돌아가기 →')]
    : [
      h('button', { class: 'btn primary', type: 'button', onClick: onRematch }, '다시 하기'),
      h('button', { class: 'btn', type: 'button', onClick: onSetup }, '설정 바꾸기'),
    ];
  return h('div', { class: `card result ${o.tone}`, role: 'status' },
    h('h2', {}, o.title),
    detail ? h('p', {}, detail) : null,
    reward ? h('p', { class: 'reward' }, `🪙 +${reward} 칩`, event ? h('small', { class: 'event-tag' }, ` ${event}`) : null) : null,
    h('div', { class: 'row' }, actions));
}

/**
 * 아이템 사용 버튼 (AI 대전에서만 노출).
 * onUse()가 false를 돌려주면 소모하지 않음, 'quiet'를 돌려주면 딜러 기본 대사를 생략(직접 말한 경우).
 */
export function itemButton(itemId, onUse, { disabled = false, dealer } = {}) {
  const item = ITEMS[itemId];
  const count = getProfile().inventory[itemId] || 0;
  return h('button', {
    class: 'item-btn', type: 'button', disabled: disabled || count === 0,
    title: item.desc,
    onClick: () => {
      const r = onUse();
      if (r === false) return;
      updateProfile((p) => useItem(p, itemId));
      sfx('reveal');
      if (r !== 'quiet') dealer?.say(pickLine(LINES.itemUsed), 'smug');
    },
  },
  h('span', { 'aria-hidden': 'true' }, item.icon),
  h('span', {}, item.name),
  h('span', { class: 'item-count' }, count ? `×${count}` : '딜러룸에서 구매'));
}

export function noItemToast() {
  toast('지금은 사용할 수 없습니다.');
}
