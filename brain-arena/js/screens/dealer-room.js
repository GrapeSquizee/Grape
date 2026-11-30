// 딜러룸: 규칙 문답·연습 / 아이템 상점 / 하이 & 로우 내기
import { h, replace, sleep } from '../core/ui.js';
import { dealerSvg, DEALER_NAME, MASKS } from '../core/dealer.js';
import { LINES, FAQ, pickLine } from '../core/dialogue.js';
import { getProfile, updateProfile, today } from '../core/profile.js';
import { sfx, vibrate, confetti } from '../core/fx.js';
import { ITEMS, buyItem, addChips, canReceiveCharity, receiveCharity, buyMask, equipMask } from '../logic/economy.js';
import * as HL from '../logic/highlow.js';
import { GAMES, GAME_BY_ID } from '../games.js';

const TABS = [
  { id: 'rules', label: '📜 규칙 문답' },
  { id: 'shop', label: '🛒 상점' },
  { id: 'bet', label: '🎲 한 판' },
];

const cardLabel = (n) => ({ 1: 'A', 11: 'J', 12: 'Q', 13: 'K' }[n] || String(n));

export function mountDealerRoom(root, tab = 'rules') {
  let alive = true;
  let current = TABS.some((t) => t.id === tab) ? tab : 'rules';

  // 딜러 + 말풍선 (방 전체에서 공유)
  let avatar = dealerSvg('smile', { size: 132 });
  const avatarBox = h('div', { class: 'room-dealer' }, avatar);
  const speech = h('p', { class: 'room-speech', 'aria-live': 'polite' });
  const say = (text, mood = 'neutral') => {
    avatar.setMood(mood);
    speech.textContent = text;
    speech.classList.remove('pop'); void speech.offsetWidth; speech.classList.add('pop');
  };
  const panel = h('div', { class: 'room-panel' });
  const tabButtons = TABS.map((t) => h('button', {
    class: 'tab', type: 'button', role: 'tab', 'aria-selected': String(t.id === current),
    onClick: () => { sfx('tap'); history.replaceState(null, '', `#/dealer/${t.id}`); select(t.id); },
  }, t.label));

  replace(root, h('section', { class: 'room' },
    h('div', { class: 'room-scene' },
      h('div', { class: 'room-lamp', 'aria-hidden': 'true' }),
      avatarBox,
      h('div', { class: 'room-table', 'aria-hidden': 'true' }),
      h('div', { class: 'room-bubble' }, h('span', { class: 'bubble-name' }, DEALER_NAME), speech)),
    h('div', { class: 'tabs', role: 'tablist' }, tabButtons),
    panel));

  say(pickLine(LINES.roomEnter), 'smile');
  select(current, true);

  function select(id, initial = false) {
    current = id;
    tabButtons.forEach((b, i) => b.setAttribute('aria-selected', String(TABS[i].id === id)));
    if (id === 'rules') rulesTab(initial);
    if (id === 'shop') shopTab(initial);
    if (id === 'bet') betTab(initial);
  }

  // ---------- 규칙 문답 ----------
  function rulesTab(initial) {
    let gid = GAMES[0].id;
    if (!initial) say('어떤 게임이 궁금하신가요?', 'neutral');
    const draw = () => {
      const g = GAME_BY_ID[gid];
      replace(panel,
        h('div', { class: 'chips game-pick' }, GAMES.map((x) => h('button', {
          class: 'chip', type: 'button', 'aria-pressed': String(x.id === gid),
          onClick: () => { gid = x.id; sfx('tap'); say(`${x.title}이군요. 무엇이든 물어보시죠.`, 'neutral'); draw(); },
        }, `${x.emoji} ${x.title}`))),
        h('div', { class: 'qa' },
          h('button', { class: 'q', type: 'button', onClick: () => { sfx('tap'); say(g.rules.join(' '), 'neutral'); } }, '규칙을 처음부터 설명해 주세요'),
          FAQ[gid].map((f) => h('button', { class: 'q', type: 'button', onClick: () => { sfx('tap'); say(f.a, f.q.includes('팁') ? 'smug' : 'neutral'); } }, f.q))),
        h('a', { class: 'btn primary block', href: `#/play/${gid}/practice` }, `🎯 ${g.title} 연습하기 (AI 쉬움)`));
    };
    draw();
  }

  // ---------- 상점 ----------
  function shopTab(initial) {
    if (!initial) say('필요한 물건이 있으신가요? 거래는 칩으로만 받습니다.', 'smug');
    const draw = () => {
      const p = getProfile();
      replace(panel,
        h('p', { class: 'wallet' }, '보유 칩 ', h('strong', {}, `🪙 ${p.chips}`)),
        h('h3', { class: 'shop-title' }, '🎭 딜러 가면'),
        h('ul', { class: 'mask-shop' }, Object.entries(MASKS).map(([key, mk]) => {
          const owned = p.masks.includes(key);
          const worn = p.mask === key;
          return h('li', { class: `mask-item${worn ? ' worn' : ''}` },
            h('div', { class: 'mask-preview' }, dealerSvg('smile', { size: 84, mask: key, spotlight: false })),
            h('strong', {}, mk.name),
            h('span', { class: 'muted small' }, mk.desc),
            worn ? h('span', { class: 'mask-state' }, '착용 중')
              : h('button', {
                class: `btn ${owned ? '' : 'primary '}buy`, type: 'button', disabled: !owned && p.chips < mk.price,
                onClick: () => {
                  try {
                    updateProfile((pp) => (owned ? equipMask(pp, key) : buyMask(pp, key)));
                    sfx(owned ? 'select' : 'chip'); vibrate(15);
                    const fresh = dealerSvg('surprised', { size: 132 });
                    avatar.replaceWith(fresh);
                    avatar = fresh;
                    say(owned ? '가면을 바꿔 쓰겠습니다. 어울리나요?' : `${mk.name}… 새 얼굴이군요. 마음에 듭니다.`, 'smile');
                  } catch {
                    say(pickLine(LINES.shopPoor), 'smug');
                  }
                  draw();
                },
              }, owned ? '착용' : `🪙 ${mk.price}`));
        })),
        h('h3', { class: 'shop-title' }, '🎒 게임 아이템'),
        h('ul', { class: 'shop' }, Object.values(ITEMS).map((it) => h('li', { class: 'shop-item' },
          h('span', { class: 'shop-icon', 'aria-hidden': 'true' }, it.icon),
          h('span', { class: 'shop-body' },
            h('strong', {}, it.name, h('span', { class: 'owned' }, ` 보유 ${p.inventory[it.id]}`)),
            h('span', { class: 'muted small' }, `${GAME_BY_ID[it.game].emoji} ${GAME_BY_ID[it.game].title} · ${it.desc}`)),
          h('button', {
            class: 'btn primary buy', type: 'button', disabled: p.chips < it.price,
            onClick: () => {
              try {
                updateProfile((pp) => buyItem(pp, it.id));
                sfx('chip'); vibrate(15);
                say(pickLine(LINES.shopBuy), 'smile');
              } catch {
                say(pickLine(LINES.shopPoor), 'smug');
              }
              draw();
            },
          }, `🪙 ${it.price}`)))),
        h('p', { class: 'muted small' }, '아이템은 AI 대전(자유 대전·시즌)에서 각 게임 화면 아래 버튼으로 사용합니다.'));
    };
    draw();
  }

  // ---------- 하이 & 로우 ----------
  function betTab(initial) {
    let shown = HL.drawCard(Math.random);
    let bet = Math.min(5, HL.maxBet(getProfile().chips)) || 1;
    let busy = false;
    if (!initial) say(`하이 & 로우. 다음 카드가 ${cardLabel(shown)}보다 높을지, 낮을지. 같은 숫자는 제 몫입니다.`, 'smug');

    const draw = (result) => {
      const p = getProfile();
      const max = HL.maxBet(p.chips);
      bet = Math.max(1, Math.min(bet, max || 1));
      const nextCard = h('div', { class: 'flip table-card' },
        h('div', { class: 'flip-inner' },
          h('div', { class: 'flip-face flip-back', 'aria-hidden': 'true' }),
          h('div', { class: 'flip-face flip-front' }, result ? cardLabel(result.next) : '')));
      const stepper = h('div', { class: 'stepper' },
        h('button', { class: 'key', type: 'button', 'aria-label': '베팅 줄이기', disabled: busy || bet <= 1, onClick: () => { bet -= 1; draw(); } }, '−'),
        h('span', { class: 'bet-amount', 'aria-live': 'polite' }, `🪙 ${bet}`),
        h('button', { class: 'key', type: 'button', 'aria-label': '베팅 늘리기', disabled: busy || bet >= max, onClick: () => { bet += 1; draw(); } }, '+'));
      const quick = h('div', { class: 'chips quick' }, [1, 5, 10, 25].filter((v) => v <= max).map((v) => h('button', {
        class: 'chip', type: 'button', 'aria-pressed': String(bet === v), disabled: busy, onClick: () => { bet = v; sfx('tap'); draw(); },
      }, String(v))), max > 25 ? h('button', { class: 'chip', type: 'button', disabled: busy, onClick: () => { bet = max; draw(); } }, `최대 ${max}`) : null);

      const body = [
        h('p', { class: 'wallet' }, '보유 칩 ', h('strong', {}, `🪙 ${p.chips}`)),
        h('div', { class: 'felt' },
          h('div', { class: 'felt-slot' }, h('span', { class: 'muted small' }, '딜러 카드'), h('div', { class: 'big-card table-card face' }, cardLabel(shown))),
          h('div', { class: 'felt-slot' }, h('span', { class: 'muted small' }, '다음 카드'), nextCard)),
      ];

      if (p.chips <= 0 && !result) {
        const can = canReceiveCharity(p, today());
        body.push(h('div', { class: 'card center' },
          h('p', {}, '칩이 없으시군요.'),
          can
            ? h('button', {
              class: 'btn primary block', type: 'button',
              onClick: () => { updateProfile((pp) => receiveCharity(pp, today())); sfx('chip'); say(pickLine(LINES.charity), 'smile'); draw(); },
            }, '딜러에게 구제 칩 받기 (하루 1회)')
            : h('p', { class: 'muted' }, '아레나에서 칩을 벌어 오시거나, 내일 다시 찾아오세요.')));
      } else if (result) {
        body.push(h('p', { class: `bet-result ${result.win ? 'good' : 'bad'}` }, result.win ? `+${result.bet} 칩!` : `−${result.bet} 칩`));
        body.push(h('button', {
          class: 'btn primary block', type: 'button',
          onClick: () => { shown = result.next; sfx('tap'); say(`다음 판입니다. 기준은 ${cardLabel(shown)}.`, 'neutral'); draw(); },
        }, '한 판 더'));
      } else {
        body.push(h('p', { class: 'field-label' }, '베팅'), stepper, quick);
        body.push(h('div', { class: 'row hl' },
          h('button', { class: 'btn hl-btn high', type: 'button', disabled: busy || HL.winChance(shown, 'high') === 0, onClick: () => play('high') },
            '▲ HIGH', h('small', {}, `${Math.round(HL.winChance(shown, 'high') * 100)}%`)),
          h('button', { class: 'btn hl-btn low', type: 'button', disabled: busy || HL.winChance(shown, 'low') === 0, onClick: () => play('low') },
            '▼ LOW', h('small', {}, `${Math.round(HL.winChance(shown, 'low') * 100)}%`))));
      }
      body.push(h('p', { class: 'muted small' }, '칩은 게임 안에서만 쓰는 가상 재화입니다. 현금 구매·환전은 없습니다. 한 판 최대 50칩.'));
      replace(panel, ...body);
      if (result) requestAnimationFrame(() => requestAnimationFrame(() => nextCard.classList.add('flipped')));
    };

    async function play(guess) {
      if (busy) return;
      busy = true;
      const next = HL.drawCard(Math.random);
      const r = HL.settle({ shown, next, guess, bet });
      draw();
      say('카드를 뒤집겠습니다…', 'smug');
      sfx('reveal');
      await sleep(600);
      if (!alive) return;
      updateProfile((p) => addChips(p, r.delta));
      busy = false;
      draw({ next, win: r.win, bet });
      if (r.win) { sfx('win'); vibrate([20, 30, 20]); if (bet >= 25) confetti(40); say(pickLine(LINES.betWin), 'surprised'); }
      else { sfx('lose'); say(pickLine(next === shown ? LINES.betTie : LINES.betLose), 'smug'); }
    }

    draw();
  }

  return () => { alive = false; };
}
