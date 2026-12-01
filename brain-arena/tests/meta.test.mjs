import { test } from 'node:test';
import assert from 'node:assert/strict';
import { seeded } from '../js/core/rng.js';
import * as eco from '../js/logic/economy.js';
import * as season from '../js/logic/season.js';
import * as hl from '../js/logic/highlow.js';
import * as ret from '../js/logic/retention.js';
import { revealClue } from '../js/logic/codebreaker.js';
import { peekLevel } from '../js/logic/bid.js';
import * as bx from '../js/logic/boxes.js';

// ---------- 경제 ----------
test('economy: 구매 → 칩 차감, 인벤토리 증가 / 부족하면 거부', () => {
  let p = eco.newProfile();
  p = eco.buyItem(p, 'safe');
  assert.equal(p.chips, eco.START_CHIPS - eco.ITEMS.safe.price);
  assert.equal(p.inventory.safe, 1);
  p = { ...p, chips: 1 };
  assert.throws(() => eco.buyItem(p, 'clue'), /부족/);
  assert.throws(() => eco.buyItem(p, 'nope'));
});

test('economy: 사용 → 인벤토리 감소 / 없으면 거부', () => {
  let p = eco.buyItem(eco.newProfile(), 'peek');
  p = eco.useItem(p, 'peek');
  assert.equal(p.inventory.peek, 0);
  assert.throws(() => eco.useItem(p, 'peek'));
});

test('economy: 원본 프로필을 변경하지 않는다 (불변)', () => {
  const p = eco.newProfile();
  eco.buyItem(p, 'safe');
  assert.equal(p.chips, eco.START_CHIPS);
  assert.equal(p.inventory.safe, 0);
});

test('economy: 손상된 저장 데이터 복구', () => {
  const p = eco.normalizeProfile({ chips: -5, inventory: { clue: 2, safe: 'x' }, junk: 1 });
  assert.equal(p.chips, eco.START_CHIPS);
  assert.equal(p.inventory.clue, 2);
  assert.equal(p.inventory.safe, 0);
  assert.equal(p.inventory.whisper, 0);
  assert.deepEqual(eco.normalizeProfile(null), eco.newProfile());
  assert.deepEqual(eco.normalizeProfile('garbage'), eco.newProfile());
});

test('economy: 구제 칩은 0칩일 때 하루 한 번', () => {
  let p = { ...eco.newProfile(), chips: 0 };
  assert.ok(eco.canReceiveCharity(p, '2026-01-01'));
  p = eco.receiveCharity(p, '2026-01-01');
  assert.equal(p.chips, eco.CHARITY_CHIPS);
  p = { ...p, chips: 0 };
  assert.equal(eco.canReceiveCharity(p, '2026-01-01'), false);
  assert.ok(eco.canReceiveCharity(p, '2026-01-02'));
  assert.equal(eco.canReceiveCharity({ ...p, chips: 3 }, '2026-01-02'), false);
});

test('economy: 자유 대전 보상은 AI 승리에만', () => {
  assert.equal(eco.freePlayReward('ai-hard', 'win'), 12);
  assert.equal(eco.freePlayReward('ai-hard', 'loss'), 0);
  assert.equal(eco.freePlayReward('pvp', 'win'), 0);
});

test('economy: 모든 아이템이 실제 게임에 연결됨', () => {
  const games = new Set(season.SEASON_GAMES);
  for (const it of Object.values(eco.ITEMS)) assert.ok(games.has(it.game), it.id);
});

// ---------- 시즌 ----------
test('season: 4연승 → 클리어 + 보너스', () => {
  let s = season.createSeason(seeded(1));
  assert.equal(s.order.length, season.STAGES);
  assert.equal(new Set(s.order).size, season.STAGES, '스테이지 게임 중복 없음');
  for (const g of s.order) assert.ok(season.SEASON_GAMES.includes(g));
  for (const g of season.SEASON_GAMES) assert.ok(season.SEASON_OPTIONS[g], `시즌 옵션 누락: ${g}`);
  let total = 0;
  for (let i = 0; i < 4; i++) {
    assert.equal(season.currentStage(s).mode, season.ROUND_MODES[i]);
    const r = season.applyResult(s, 'win');
    s = r.season; total += r.chips;
  }
  assert.equal(s.status, 'cleared');
  assert.equal(total, season.ROUND_REWARDS.reduce((a, b) => a + b, 0) + season.CLEAR_BONUS);
  assert.equal(s.earned, total);
  assert.equal(season.currentStage(s), null);
  assert.throws(() => season.applyResult(s, 'win'));
});

test('season: 패배하면 목숨 감소 후 같은 라운드 재도전, 0이면 탈락', () => {
  let s = season.createSeason(seeded(2));
  s = season.applyResult(s, 'win').season;
  const game = season.currentStage(s).game;
  s = season.applyResult(s, 'loss').season;
  assert.equal(s.lives, season.START_LIVES - 1);
  assert.equal(s.round, 1);
  assert.equal(season.currentStage(s).game, game);
  s = season.applyResult(s, 'draw').season;
  assert.equal(s.lives, season.START_LIVES - 1, '무승부는 목숨 유지');
  const r = season.applyResult(s, 'loss');
  assert.equal(r.season.status, 'eliminated');
  assert.equal(r.chips, 0);
});

test('season: 최고 기록 갱신', () => {
  let s = season.createSeason(seeded(3));
  for (let i = 0; i < 4; i++) s = season.applyResult(s, 'win').season;
  assert.deepEqual(season.updateBest({ clears: 1, maxRound: 2 }, s), { clears: 2, maxRound: 4, played: 1 });
});

// ---------- 하이로우 ----------
test('highlow: 정산 규칙 (같은 숫자는 딜러 승)', () => {
  assert.deepEqual(hl.settle({ shown: 5, next: 9, guess: 'high', bet: 10 }), { win: true, delta: 10 });
  assert.deepEqual(hl.settle({ shown: 5, next: 2, guess: 'high', bet: 10 }), { win: false, delta: -10 });
  assert.deepEqual(hl.settle({ shown: 5, next: 5, guess: 'low', bet: 3 }), { win: false, delta: -3 });
  assert.throws(() => hl.settle({ shown: 5, next: 6, guess: 'mid', bet: 3 }));
  assert.throws(() => hl.settle({ shown: 5, next: 6, guess: 'high', bet: 0 }));
  assert.equal(hl.maxBet(200), hl.MAX_BET);
  assert.equal(hl.maxBet(7), 7);
});

test('highlow: 카드 범위와 승률', () => {
  const rng = seeded(4);
  for (let i = 0; i < 500; i++) { const c = hl.drawCard(rng); assert.ok(c >= 1 && c <= 13); }
  assert.equal(hl.winChance(1, 'low'), 0);
  assert.equal(hl.winChance(13, 'high'), 0);
  assert.equal(hl.winChance(7, 'high'), 6 / 13);
});

// ---------- 아이템 효과 ----------
test('item: 단서 카드는 공개되지 않은 자리만, 다 공개되면 null', () => {
  const rng = seeded(5);
  const revealed = [];
  for (let i = 0; i < 4; i++) {
    const c = revealClue('5809', revealed, rng);
    assert.ok(!revealed.includes(c.pos));
    assert.equal('5809'[c.pos], c.digit);
    revealed.push(c.pos);
  }
  assert.equal(revealClue('5809', revealed, rng), null);
});

test('item: 엿보기 렌즈 등급', () => {
  const hand = [1, 2, 3, 4, 5, 6, 7];
  assert.equal(peekLevel(7, hand), 'high');
  assert.equal(peekLevel(1, hand), 'low');
  assert.equal(peekLevel(4, hand), 'mid');
  assert.equal(peekLevel(3, [3]), 'low');
});

test('item: 안전 표시등은 세 번째 변을 만들지 않는 선만', () => {
  let s = bx.createBoxes({ rows: 2, cols: 2 });
  s = bx.applyMove(s, { t: 'h', r: 0, c: 0 });
  s = bx.applyMove(s, { t: 'v', r: 0, c: 0 });
  for (const e of bx.safeMoves(s)) {
    const after = bx.applyMove(s, e);
    for (let r = 0; r < 2; r++) for (let c = 0; c < 2; c++) assert.ok(bx.sides(after, r, c) <= 2);
  }
  assert.ok(bx.safeMoves(s).length > 0);
});

// ---------- 딜러 가면 ----------
test('mask: 기본은 볼토, 구매하면 즉시 장착, 중복·부족 거부', () => {
  let p = eco.newProfile();
  assert.deepEqual(p.masks, ['volto']);
  assert.equal(p.mask, 'volto');
  p = eco.buyMask(p, 'hahoe');
  assert.equal(p.chips, eco.START_CHIPS - eco.MASK_PRICES.hahoe);
  assert.equal(p.mask, 'hahoe');
  assert.throws(() => eco.buyMask(p, 'hahoe'), /이미/);
  assert.throws(() => eco.buyMask(p, 'visor'), /부족/);
  assert.throws(() => eco.buyMask(p, 'nope'));
  p = eco.equipMask(p, 'volto');
  assert.equal(p.mask, 'volto');
  assert.throws(() => eco.equipMask(p, 'visor'), /가지고/);
});

test('mask: 손상된 저장 데이터 복구 (볼토는 항상 보유, 잘못된 장착은 볼토로)', () => {
  const p = eco.normalizeProfile({ chips: 5, masks: ['visor', 'fake', 'visor'], mask: 'fake' });
  assert.deepEqual(p.masks, ['volto', 'visor']);
  assert.equal(p.mask, 'volto');
  assert.equal(eco.normalizeProfile({ masks: ['hahoe'], mask: 'hahoe' }).mask, 'hahoe');
});

// ---------- 재방문 지표 ----------
test('retention: 첫 방문 → first-visit, 다음 날 → return-d1 한 번만', () => {
  let r = ret.onVisit(null, '2026-12-01');
  assert.deepEqual(r.events, ['first-visit', 'active-day']);
  r = ret.onVisit(r.meta, '2026-12-01');
  assert.deepEqual(r.events, [], '같은 날 재방문은 이벤트 없음');
  r = ret.onVisit(r.meta, '2026-12-02');
  assert.deepEqual(r.events, ['active-day', 'return-d1']);
  r = ret.onVisit({ ...r.meta, lastActive: '2026-12-01' }, '2026-12-02');
  assert.deepEqual(r.events, ['active-day'], 'D1은 한 번만');
});

test('retention: 월말·연말 경계와 D7', () => {
  assert.equal(ret.daysBetween('2026-12-31', '2027-01-01'), 1);
  assert.equal(ret.daysBetween('2026-02-28', '2026-03-01'), 1);
  const r = ret.onVisit({ first: '2026-12-01', lastActive: '2026-12-02', sent: ['return-d1'] }, '2026-12-08');
  assert.deepEqual(r.events, ['active-day', 'return-d7']);
});

test('retention: 유입 경로 태그는 안전한 값만 허용', () => {
  assert.equal(ret.sourceTag('?ref=shorts'), 'shorts');
  assert.equal(ret.sourceTag('?ref=insta-reels&x=1'), 'insta-reels');
  assert.equal(ret.sourceTag('?ref=<script>'), null);
  assert.equal(ret.sourceTag('?ref=AAA'), null);
  assert.equal(ret.sourceTag(''), null);
});
