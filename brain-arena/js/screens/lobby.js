// 로비(아레나 홀): 시즌 도전 / 딜러룸 / 자유 대전
import { h, s, replace } from '../core/ui.js';
import { dealerBar } from '../core/dealer.js';
import { LINES, pickLine } from '../core/dialogue.js';
import { getProfile } from '../core/profile.js';
import { summary, resetStats } from '../core/storage.js';
import { GAMES } from '../games.js';
import { START_LIVES } from '../logic/season.js';
import { analyticsConfigured, isOptedOut, setOptOut } from '../core/analytics.js';
import { getOps, dismissedNotice, dismissNotice } from '../core/ops.js';
import { activeEvent, noticeVisible, isGameEnabled } from '../logic/ops.js';
import { today } from '../core/profile.js';

function doorArt() {
  return s('svg', { viewBox: '0 0 64 80', width: 52, height: 64, 'aria-hidden': 'true', class: 'door-art' },
    s('path', { d: 'M6 78 V30 A26 26 0 0 1 58 30 V78 Z', fill: '#1f1a2b', stroke: '#d4af37', 'stroke-width': 2.5 }),
    s('path', { d: 'M14 78 V32 A18 18 0 0 1 50 32 V78 Z', fill: '#120f19' }),
    s('path', { d: 'M31 78 V22 h2 V78 Z', fill: '#f5d77a', class: 'door-gap' }),
    s('circle', { cx: 40, cy: 52, r: 2.4, fill: '#d4af37' }));
}

const hearts = (n) => '♥'.repeat(Math.max(0, n)) + '♡'.repeat(Math.max(0, START_LIVES - n));

export function mountLobby(root) {
  const p = getProfile();
  const season = p.season;
  const playing = season && season.status === 'playing';
  const ops = getOps();
  const day = today();
  const dealer = dealerBar(ops.dealerLine || pickLine(LINES.lobbyGreet), 'smile');
  const ev = activeEvent(ops, day);
  const notice = noticeVisible(ops, day, dismissedNotice()) ? ops.notice : null;
  const banners = [
    notice ? h('div', { class: `notice-banner ${notice.level}`, role: 'status' },
      h('span', {}, notice.level === 'warn' ? '⚠️ ' : '📢 ', notice.text),
      h('button', { class: 'notice-close', type: 'button', 'aria-label': '공지 닫기', onClick: (e) => { dismissNotice(notice.id); e.target.closest('.notice-banner').remove(); } }, '✕')) : null,
    ev ? h('div', { class: 'event-banner', role: 'status' }, `🎉 ${ev.name} — 칩 획득 ×${ev.chipMultiplier}`, ev.until ? h('small', {}, ` (~${ev.until.slice(5).replace('-', '/')})`) : null) : null,
  ];

  replace(root,
    h('section', { class: 'lobby' },
      banners,
      h('div', { class: 'stage-hero' },
        h('p', { class: 'hero-kicker' }, 'BRAIN SURVIVAL SHOW'),
        h('h2', { class: 'logo' }, 'BRAIN', h('span', {}, 'ARENA')),
        h('p', { class: 'hero-sub' }, '수읽기, 블러핑, 추리. 마지막까지 살아남아라.')),
      dealer.el,
      h('a', { class: 'cta season-cta', href: '#/season' },
        h('span', { class: 'cta-icon', 'aria-hidden': 'true' }, '🏆'),
        h('span', { class: 'cta-body' },
          h('strong', {}, playing ? `시즌 ${season.number} 이어하기` : '시즌 도전'),
          h('span', { class: 'muted' }, playing
            ? `스테이지 ${season.round + 1}/4 · ${hearts(season.lives)}`
            : `4개 스테이지 생존 서바이벌${p.best.clears ? ` · 우승 ${p.best.clears}회` : ''}`)),
        h('span', { class: 'chev', 'aria-hidden': 'true' }, '›')),
      h('a', { class: 'cta room-cta', href: '#/dealer' },
        h('span', { class: 'cta-icon door', 'aria-hidden': 'true' }, doorArt()),
        h('span', { class: 'cta-body' },
          h('strong', {}, '딜러룸 입장'),
          h('span', { class: 'muted' }, '규칙 문답 · 아이템 상점 · 딜러와 한 판')),
        h('span', { class: 'chev', 'aria-hidden': 'true' }, '›')),
      h('h3', { class: 'section-title' }, '자유 대전'),
      h('ul', { class: 'stage-grid' }, GAMES.map((g) => {
        const t = summary(g.id);
        const played = t.win + t.loss + t.draw;
        const off = !isGameEnabled(ops, g.id);
        return h('li', {},
          h('a', { class: `stage-tile${off ? ' off' : ''}`, href: `#/play/${g.id}` },
            h('span', { class: 'tile-emoji', 'aria-hidden': 'true' }, g.emoji),
            h('strong', {}, g.title, off ? h('span', { class: 'off-badge' }, '점검 중') : g.isNew ? h('span', { class: 'new-badge' }, 'NEW') : null),
            h('span', { class: 'tile-tag' }, g.tagline),
            played ? h('span', { class: 'record' }, `${t.win}승 ${t.loss}패 ${t.draw}무`) : null));
      })),
      h('footer', { class: 'foot' },
        h('button', {
          class: 'link', type: 'button',
          onClick: () => { if (confirm('자유 대전 전적을 모두 지울까요? (칩과 아이템은 유지됩니다)')) { resetStats(); mountLobby(root); } },
        }, '전적 초기화'),
        h('p', { class: 'muted small' },
          '모든 게임은 고전 퍼블릭 도메인 게임을 바탕으로 새로 만든 오리지널 콘텐츠이며, 특정 방송 프로그램과 관련이 없습니다. 칩은 게임 안에서만 쓰는 가상 재화로 구매·환전할 수 없습니다.'),
        h('p', { class: 'foot-links small' },
          h('a', { href: './privacy.html' }, '개인정보처리방침'), ' · ',
          h('a', { href: './terms.html' }, '이용약관'),
          analyticsConfigured() ? [' · ', h('button', {
            class: 'link small', type: 'button',
            onClick: (e) => { setOptOut(!isOptedOut()); e.target.textContent = isOptedOut() ? '익명 통계 켜기' : '익명 통계 끄기'; },
          }, isOptedOut() ? '익명 통계 켜기' : '익명 통계 끄기')] : null),
        h('p', { class: 'muted small version' }))));
}
