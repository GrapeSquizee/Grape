import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as O from '../js/logic/ops.js';
import * as S from '../js/logic/season.js';
import { seeded } from '../js/core/rng.js';

const GAMES = S.SEASON_GAMES;

test('ops: 비어 있거나 깨진 입력은 기본값', () => {
  for (const raw of [null, undefined, 'x', 42, [], {}]) {
    const o = O.normalizeOps(raw, GAMES);
    assert.equal(o.notice, null);
    assert.deepEqual(o.disabledGames, []);
    assert.equal(o.event, null);
    assert.equal(o.dealerLine, null);
  }
});

test('ops: 공지 — 길이 제한, 기간, 닫기', () => {
  const o = O.normalizeOps({ notice: { id: 'n1', text: '  점검 안내  ', level: 'warn', until: '2026-12-10' } }, GAMES);
  assert.deepEqual(o.notice, { id: 'n1', text: '점검 안내', level: 'warn', until: '2026-12-10' });
  assert.equal(O.noticeVisible(o, '2026-12-10', null), true);
  assert.equal(O.noticeVisible(o, '2026-12-11', null), false, '기간 지남');
  assert.equal(O.noticeVisible(o, '2026-12-01', 'n1'), false, '사용자가 닫음');
  assert.equal(O.normalizeOps({ notice: { text: 'x'.repeat(500) } }).notice.text.length, 200);
  assert.equal(O.normalizeOps({ notice: { text: '' } }).notice, null);
  assert.equal(O.normalizeOps({ notice: { text: 'a', until: '12/10' } }).notice.until, null, '잘못된 날짜 무시');
});

test('ops: 점검 게임 — 모르는 게임 id는 무시', () => {
  const o = O.normalizeOps({ disabledGames: ['nim', 'nim', 'hacked', 7] }, GAMES);
  assert.deepEqual(o.disabledGames, ['nim']);
  assert.equal(O.isGameEnabled(o, 'nim'), false);
  assert.equal(O.isGameEnabled(o, 'bid'), true);
});

test('ops: 이벤트 칩 배수 — 기간·상한·내림', () => {
  const o = O.normalizeOps({ event: { name: '주말 2배', chipMultiplier: 2, from: '2026-12-05', until: '2026-12-07' } }, GAMES);
  assert.equal(O.chipMultiplier(o, '2026-12-04'), 1);
  assert.equal(O.chipMultiplier(o, '2026-12-06'), 2);
  assert.equal(O.boostChips(7, o, '2026-12-06'), 14);
  assert.equal(O.normalizeOps({ event: { name: 'x', chipMultiplier: 99 } }).event.chipMultiplier, 5, '상한 5배');
  assert.equal(O.normalizeOps({ event: { name: 'x', chipMultiplier: 0.5 } }).event, null, '1배 미만 무시');
  assert.equal(O.boostChips(5, O.normalizeOps({ event: { name: 'x', chipMultiplier: 1.5 } }), '2026-01-01'), 7);
});

test('ops: 배포되는 ops.json이 유효하고 기본 상태', () => {
  const raw = JSON.parse(readFileSync(new URL('../ops.json', import.meta.url), 'utf8'));
  const o = O.normalizeOps(raw, GAMES);
  assert.ok(o);
  for (const g of raw.disabledGames || []) assert.ok(GAMES.includes(g), `ops.json의 알 수 없는 게임: ${g}`);
});

test('season: 점검 중인 게임은 시즌에서 제외', () => {
  const rng = seeded(1);
  for (let i = 0; i < 50; i++) {
    const s = S.createSeason(rng, 1, ['nim', 'bid', 'walls']);
    assert.ok(!s.order.some((g) => ['nim', 'bid', 'walls'].includes(g)));
    assert.equal(s.order.length, S.STAGES);
  }
  // 남는 게임이 4개 미만이면 전체 풀 사용 (시즌이 깨지지 않게)
  const s = S.createSeason(rng, 1, GAMES.slice(0, GAMES.length - 2));
  assert.equal(s.order.length, S.STAGES);
});
