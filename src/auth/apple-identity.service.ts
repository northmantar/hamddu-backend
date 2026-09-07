import { Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { createPublicKey, JsonWebKey, KeyObject } from 'crypto';
import axios from 'axios';

const APPLE_ISSUER = 'https://appleid.apple.com';
const APPLE_JWKS_URL = 'https://appleid.apple.com/auth/keys';
/** JWKS 캐시 수명. 애플은 키를 주기적으로 교체한다. */
const JWKS_TTL_MS = 24 * 60 * 60 * 1000;
/** 모르는 kid가 와도 이 간격 안에서는 재조회하지 않는다 (JWKS 폭주 방지). */
const JWKS_REFETCH_COOLDOWN_MS = 60 * 1000;

type AppleJwk = JsonWebKey & { kid?: string };

/** 애플이 서명한 ID 토큰의 클레임. email 계열은 최초 인증에서만 내려올 수 있다. */
export interface AppleIdTokenClaims {
  iss: string;
  aud: string;
  sub: string;
  exp: number;
  iat: number;
  nonce?: string;
  email?: string;
  email_verified?: boolean | string;
  is_private_email?: boolean | string;
}

/**
 * 애플 네이티브 로그인의 identity token(JWT)을 애플 공개키로 검증한다.
 * 앱이 `ASAuthorizationAppleIDCredential.identityToken` 을 그대로 보내면
 * 여기서 서명 / iss / aud / exp 를 확인하고 `sub`(애플 유저 ID)를 얻는다.
 */
@Injectable()
export class AppleIdentityService {
  private readonly logger = new Logger(AppleIdentityService.name);
  private keyCache = new Map<string, KeyObject>();
  private cacheExpiresAt = 0;
  private lastFetchedAt = 0;
  private inFlight: Promise<void> | null = null;

  constructor(
    private readonly config: ConfigService,
    private readonly jwtService: JwtService,
  ) {}

  /** 허용 audience 목록. 앱 번들 ID와 웹 서비스 ID를 콤마로 나열할 수 있다. */
  private get allowedAudiences(): string[] {
    return (this.config.get<string>('APPLE_CLIENT_ID') ?? '')
      .split(',')
      .map((id) => id.trim())
      .filter(Boolean);
  }

  async verifyIdentityToken(
    identityToken: string,
    expectedNonce?: string,
  ): Promise<AppleIdTokenClaims> {
    const audiences = this.allowedAudiences;
    if (audiences.length === 0) {
      this.logger.error('APPLE_CLIENT_ID 가 설정되지 않아 애플 토큰을 검증할 수 없습니다.');
      throw new UnauthorizedException('애플 로그인 설정이 올바르지 않습니다.');
    }

    const kid = this.readKeyId(identityToken);
    const publicKey = await this.getPublicKey(kid);

    let claims: AppleIdTokenClaims;
    try {
      claims = await this.jwtService.verifyAsync<AppleIdTokenClaims>(identityToken, {
        // 애플 공개키는 `publicKey` 가 아니라 `secret` 으로 넘겨야 한다.
        // JwtService 는 키를 고를 때 `options.secret → 모듈의 secret → options.publicKey`
        // 순으로 보므로, JwtModule 에 JWT_SECRET 이 있으면 publicKey 가 무시되고
        // HMAC 용 시크릿으로 RS256 을 검증하려다 항상 실패한다.
        secret: publicKey.export({ type: 'spki', format: 'pem' }) as string,
        algorithms: ['RS256'],
        issuer: APPLE_ISSUER,
        audience: audiences,
      });
    } catch (err) {
      this.logger.warn(`애플 identity token 검증 실패: ${(err as Error).message}`);
      throw new UnauthorizedException('유효하지 않은 애플 토큰입니다.');
    }

    // 앱이 nonce를 보냈다면 애플이 되돌려준 값과 같아야 한다(재사용 공격 방지).
    if (expectedNonce && claims.nonce !== expectedNonce) {
      throw new UnauthorizedException('유효하지 않은 애플 토큰입니다.');
    }

    if (!claims.sub) {
      throw new UnauthorizedException('유효하지 않은 애플 토큰입니다.');
    }

    return claims;
  }

  /**
   * 검증된 클레임에서 저장 가능한 이메일을 뽑는다.
   * 애플은 최초 1회만 주거나 아예 주지 않으므로 없으면 null이다.
   */
  static extractEmail(claims: AppleIdTokenClaims): string | null {
    if (!claims.email) return null;
    // email_verified 는 boolean 또는 "true" 문자열로 온다.
    const verified = claims.email_verified;
    const isVerified = verified === true || verified === 'true' || verified === undefined;
    return isVerified ? claims.email : null;
  }

  private readKeyId(token: string): string {
    const [rawHeader] = token.split('.');
    if (!rawHeader) throw new UnauthorizedException('유효하지 않은 애플 토큰입니다.');

    try {
      const header = JSON.parse(Buffer.from(rawHeader, 'base64url').toString('utf8'));
      if (typeof header?.kid !== 'string') {
        throw new Error('kid 없음');
      }
      return header.kid;
    } catch {
      throw new UnauthorizedException('유효하지 않은 애플 토큰입니다.');
    }
  }

  private async getPublicKey(kid: string): Promise<KeyObject> {
    if (Date.now() >= this.cacheExpiresAt) {
      await this.refreshKeys();
    }

    let key = this.keyCache.get(kid);
    if (!key && Date.now() - this.lastFetchedAt > JWKS_REFETCH_COOLDOWN_MS) {
      // 키 교체 직후일 수 있으니 한 번 더 받아본다.
      await this.refreshKeys();
      key = this.keyCache.get(kid);
    }

    if (!key) throw new UnauthorizedException('유효하지 않은 애플 토큰입니다.');
    return key;
  }

  private async refreshKeys(): Promise<void> {
    // 동시 요청이 몰려도 JWKS는 한 번만 받는다.
    if (this.inFlight) return this.inFlight;

    this.inFlight = (async () => {
      try {
        const { data } = await axios.get<{ keys: AppleJwk[] }>(APPLE_JWKS_URL, {
          timeout: 5000,
        });

        const next = new Map<string, KeyObject>();
        for (const jwk of data.keys ?? []) {
          if (jwk.kty !== 'RSA' || !jwk.kid) continue;
          next.set(jwk.kid, createPublicKey({ key: jwk, format: 'jwk' }));
        }

        if (next.size > 0) {
          this.keyCache = next;
          this.cacheExpiresAt = Date.now() + JWKS_TTL_MS;
        }
      } catch (err) {
        // 조회에 실패해도 이전 캐시가 남아 있으면 그걸로 계속 검증한다.
        this.logger.error(`애플 JWKS 조회 실패: ${(err as Error).message}`);
      } finally {
        this.lastFetchedAt = Date.now();
        this.inFlight = null;
      }
    })();

    return this.inFlight;
  }
}
