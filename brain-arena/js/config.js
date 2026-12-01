// 운영 설정. 배포 전에 여기만 바꾸면 된다.

/**
 * 익명 사용 통계 (GoatCounter, 쿠키 없음).
 * https://www.goatcounter.com 에서 무료 가입 후 만든 사이트 코드를 넣으세요.
 * 예: 'brain-arena' → https://brain-arena.goatcounter.com
 * 빈 문자열이면 통계를 전혀 보내지 않습니다.
 */
export const GOATCOUNTER_CODE = '';

/**
 * 개발자 패널 (로비 하단 버전 글자 7번 탭 → #/dev).
 * ⚠️ 서버가 없는 앱이라 숨김일 뿐 보안이 아닙니다. 칩이 현금 가치가 없는 지금은 괜찮지만,
 *    유료 상품을 팔기 시작하면 반드시 false로 바꾸세요. (tests/release.test.mjs가 경고)
 */
export const DEV_TOOLS = true;

/** 실제 돈을 받는 유료 상품을 판매 중인지. true로 바꾸면 DEV_TOOLS는 반드시 false여야 함 (테스트가 강제) */
export const PAID_FEATURES = false;

/** 문의 창구 (개인정보처리방침·이용약관에 표시) */
export const CONTACT_URL = 'https://github.com/GrapeSquizee/Grape/issues';
