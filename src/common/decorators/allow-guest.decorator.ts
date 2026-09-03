import { SetMetadata } from "@nestjs/common";

export const ALLOW_GUEST_KEY = "allowGuest";

/**
 * `JwtAuthGuard` 가 걸린 라우트를 비로그인으로도 열어 준다.
 *
 * Authorization 헤더가 아예 없을 때만 통과시키고, 헤더가 있으면 평소대로 검증한다.
 * (만료 토큰을 조용히 게스트로 처리하면 클라이언트의 토큰 재발급 흐름이 깨진다.)
 *
 * 통과한 요청은 `req.user` 가 `undefined` 이므로 핸들러에서 `@CurrentUser()` 를
 * 옵셔널로 받아 좋아요 여부 같은 개인화 필드를 건너뛰어야 한다.
 */
export const AllowGuest = () => SetMetadata(ALLOW_GUEST_KEY, true);
