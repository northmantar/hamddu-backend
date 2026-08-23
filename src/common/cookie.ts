import { ConfigService } from '@nestjs/config';

export const REFRESH_COOKIE_NAME = 'refresh_token';

/** 리프레시 토큰 쿠키 설정값. */
export function refreshCookieOptions(config: ConfigService) {
  return {
    httpOnly: true,
    secure: config.get('NODE_ENV') === 'production',
    sameSite: 'strict' as const,
    maxAge: 30 * 24 * 60 * 60 * 1000, // 30 days in ms
    path: '/',
  };
}

/**
 * 쿠키 삭제용 설정값. 설정할 때와 속성이 다르면 웹뷰 구현에 따라 안 지워질 수 있다.
 * maxAge 는 빼야 한다 — Express 가 이 값으로 expires 를 덮어써서 삭제가 무효화된다.
 */
export function clearRefreshCookieOptions(config: ConfigService) {
  const { maxAge: _maxAge, ...rest } = refreshCookieOptions(config);
  return rest;
}
