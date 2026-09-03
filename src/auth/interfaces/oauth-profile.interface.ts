export interface OAuthProfile {
  providerUserId: string;
  /** 애플처럼 이메일을 안 주는 플랫폼이 있어 null 을 허용한다. */
  email: string | null;
}
