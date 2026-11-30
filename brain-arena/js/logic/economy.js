// 칩 경제: 보상, 아이템 가격, 구매. 모두 순수 함수 (프로필 객체를 받아 새 객체를 돌려줌).

export const START_CHIPS = 30;
export const CHARITY_CHIPS = 10;

export const ITEMS = {
  clue: { id: 'clue', game: 'codebreaker', name: '단서 카드', icon: '🔍', price: 15, desc: '상대 비밀 숫자 중 한 자리를 공개합니다.' },
  peek: { id: 'peek', game: 'bid', name: '엿보기 렌즈', icon: '👁️', price: 12, desc: '이번 라운드 AI의 입찰이 높은 카드인지 낮은 카드인지 알려줍니다.' },
  safe: { id: 'safe', game: 'boxes', name: '안전 표시등', icon: '💡', price: 10, desc: '상대에게 상자를 내주지 않는 안전한 선을 한 턴 동안 표시합니다.' },
  scan: { id: 'scan', game: 'blocks', name: '스캐너', icon: '📡', price: 12, desc: '아직 아무도 찾지 못한 직사각형 하나의 위치를 잠깐 비춰 줍니다.' },
  hint: { id: 'hint', game: 'nuts', name: '족보 힌트', icon: '🃏', price: 10, desc: '보기 중 틀린 패 하나를 지워 줍니다. (문제당 1회)' },
  insure: { id: 'insure', game: 'roulette', name: '보험', icon: '🛡️', price: 15, desc: '이번 턴에 꽝이 나와도 목숨을 잃지 않습니다. (쌓은 점수는 잃음)' },
  scout: { id: 'scout', game: 'walls', name: '정찰병', icon: '🔭', price: 18, desc: '딜러가 추천하는 이동과 벽 위치를 보여 줍니다.' },
  swap: { id: 'swap', game: 'stones', name: '돌 교체', icon: '🔁', price: 10, desc: '손에 든 돌 하나를 주머니의 새 돌과 바꿉니다.' },
  thread: { id: 'thread', game: 'flip', name: '실마리', icon: '🧵', price: 12, desc: '최소 정답에 들어가는 타일 하나를 표시합니다.' },
  whisper: { id: 'whisper', game: 'nim', name: '딜러의 귓속말', icon: '🤫', price: 20, desc: '지금 국면의 유불리와 추천 수를 딜러가 속삭여 줍니다.' },
};

/** 딜러 가면 (꾸미기 전용). 볼토는 기본 제공 */
export const MASK_PRICES = { volto: 0, hahoe: 30, visor: 40 };

export function buyMask(p, key) {
  if (!(key in MASK_PRICES)) throw new Error('없는 가면입니다.');
  if (p.masks.includes(key)) throw new Error('이미 가진 가면입니다.');
  if (p.chips < MASK_PRICES[key]) throw new Error('칩이 부족합니다.');
  return { ...p, chips: p.chips - MASK_PRICES[key], masks: [...p.masks, key], mask: key };
}

export function equipMask(p, key) {
  if (!p.masks.includes(key)) throw new Error('가지고 있지 않은 가면입니다.');
  return { ...p, mask: key };
}

/** 자유 대전 승리 보상 (AI 난이도별). 2인 모드는 보상 없음. */
export const FREE_PLAY_REWARD = { 'ai-easy': 3, 'ai-normal': 6, 'ai-hard': 12 };

export function freePlayReward(mode, outcome) {
  return outcome === 'win' ? (FREE_PLAY_REWARD[mode] ?? 0) : 0;
}

export function newProfile() {
  return {
    chips: START_CHIPS,
    inventory: Object.fromEntries(Object.keys(ITEMS).map((k) => [k, 0])),
    season: null,
    best: { clears: 0, maxRound: 0 },
    charityDate: null,
    muted: false,
    masks: ['volto'],
    mask: 'volto',
  };
}

/** 저장된 데이터가 손상되었거나 옛 버전이어도 안전하게 복구 */
export function normalizeProfile(raw) {
  const base = newProfile();
  if (!raw || typeof raw !== 'object') return base;
  const p = { ...base, ...raw };
  p.chips = Number.isFinite(raw.chips) && raw.chips >= 0 ? Math.floor(raw.chips) : base.chips;
  p.inventory = { ...base.inventory };
  for (const k of Object.keys(ITEMS)) {
    const n = raw.inventory?.[k];
    p.inventory[k] = Number.isInteger(n) && n >= 0 ? n : 0;
  }
  p.best = { ...base.best, ...(raw.best || {}) };
  const masks = Array.isArray(raw.masks) ? raw.masks.filter((k) => k in MASK_PRICES) : [];
  p.masks = [...new Set(['volto', ...masks])];
  p.mask = p.masks.includes(raw.mask) ? raw.mask : 'volto';
  return p;
}

export function addChips(p, n) {
  return { ...p, chips: Math.max(0, p.chips + n) };
}

export function buyItem(p, itemId) {
  const item = ITEMS[itemId];
  if (!item) throw new Error('없는 아이템입니다.');
  if (p.chips < item.price) throw new Error('칩이 부족합니다.');
  return { ...p, chips: p.chips - item.price, inventory: { ...p.inventory, [itemId]: p.inventory[itemId] + 1 } };
}

export function useItem(p, itemId) {
  if (!(p.inventory[itemId] > 0)) throw new Error('아이템이 없습니다.');
  return { ...p, inventory: { ...p.inventory, [itemId]: p.inventory[itemId] - 1 } };
}

/** 칩이 0이면 하루 한 번 딜러가 구제 칩을 준다. today: 'YYYY-MM-DD' */
export function canReceiveCharity(p, today) {
  return p.chips === 0 && p.charityDate !== today;
}

export function receiveCharity(p, today) {
  if (!canReceiveCharity(p, today)) throw new Error('지금은 받을 수 없습니다.');
  return { ...p, chips: p.chips + CHARITY_CHIPS, charityDate: today };
}
