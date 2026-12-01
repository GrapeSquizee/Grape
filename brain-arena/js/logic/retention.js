// 재방문 지표 계산 (순수 함수). 사용자 식별자 없이, 기기에 '첫 방문일'만 저장해
// "첫 방문 N일 뒤에 다시 왔다"는 사실을 이벤트 한 번으로만 보낸다.

export const MILESTONES = [1, 3, 7, 30]; // D1, D3, D7, D30

/** 'YYYY-MM-DD' 두 날짜 사이 일수 (로컬 날짜 기준) */
export function daysBetween(a, b) {
  const [y1, m1, d1] = a.split('-').map(Number);
  const [y2, m2, d2] = b.split('-').map(Number);
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86400000);
}

/**
 * 방문 처리. meta: { first, lastActive, sent: [] } | null
 * 반환: { meta, events } — events는 보낼 이벤트 이름 목록
 */
export function onVisit(meta, today) {
  if (!meta || !meta.first) {
    return { meta: { first: today, lastActive: today, sent: [] }, events: ['first-visit', 'active-day'] };
  }
  const events = [];
  const sent = [...(meta.sent || [])];
  if (meta.lastActive !== today) events.push('active-day');
  const d = daysBetween(meta.first, today);
  for (const m of MILESTONES) {
    const name = `return-d${m}`;
    if (d === m && !sent.includes(name)) { events.push(name); sent.push(name); }
  }
  return { meta: { ...meta, lastActive: today, sent }, events };
}

/** 유입 경로 태그: 주소의 ?ref=값 (영문 소문자·숫자·하이픈 1~20자만 허용) */
export function sourceTag(search) {
  try {
    const v = new URLSearchParams(search).get('ref');
    return v && /^[a-z0-9-]{1,20}$/.test(v) ? v : null;
  } catch {
    return null;
  }
}
