import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { UnauthorizedException } from '@nestjs/common';
import { generateKeyPairSync } from 'crypto';
import axios from 'axios';
import { AppleIdentityService } from './apple-identity.service';

jest.mock('axios');

const mockedGet = axios.get as jest.Mock;

const APPLE_ISSUER = 'https://appleid.apple.com';
const CLIENT_ID = 'online.hamddu.app';
const KID = 'test-kid';

describe('AppleIdentityService', () => {
  const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const privatePem = privateKey.export({ type: 'pkcs8', format: 'pem' }) as string;
  const jwk = { ...publicKey.export({ format: 'jwk' }), kid: KID, alg: 'RS256', use: 'sig' };

  /** 토큰 서명용 — 애플 역할. */
  const signer = new JwtService({});
  /** 서비스에 주입되는 인스턴스. 운영과 같이 앱의 JWT_SECRET 이 걸려 있다. */
  const appJwtService = new JwtService({ secret: 'app-jwt-secret' });
  let service: AppleIdentityService;

  /** 애플이 발급한 것과 같은 형태의 identity token 을 로컬 키로 만든다. */
  const signToken = (
    payload: Record<string, unknown> = {},
    options: Record<string, unknown> = {},
  ): string =>
    signer.sign(
      { iss: APPLE_ISSUER, aud: CLIENT_ID, sub: 'apple-sub-1', ...payload },
      { privateKey: privatePem, algorithm: 'RS256', keyid: KID, expiresIn: '5m', ...options },
    );

  const configWith = (clientId: string | undefined) =>
    ({ get: jest.fn().mockReturnValue(clientId) }) as unknown as ConfigService;

  beforeEach(() => {
    mockedGet.mockReset();
    mockedGet.mockResolvedValue({ data: { keys: [jwk] } });
    service = new AppleIdentityService(configWith(CLIENT_ID), appJwtService);
  });

  it('애플 공개키로 서명이 검증되면 클레임을 돌려준다', async () => {
    const claims = await service.verifyIdentityToken(signToken());

    expect(claims.sub).toBe('apple-sub-1');
    expect(claims.aud).toBe(CLIENT_ID);
  });

  it('JWKS 는 한 번 받아서 캐시한다', async () => {
    await service.verifyIdentityToken(signToken());
    await service.verifyIdentityToken(signToken());

    expect(mockedGet).toHaveBeenCalledTimes(1);
  });

  it('APPLE_CLIENT_ID 는 콤마로 여러 개를 허용한다 (앱 번들 ID + 웹 서비스 ID)', async () => {
    service = new AppleIdentityService(configWith(`other.service.id, ${CLIENT_ID}`), appJwtService);

    await expect(service.verifyIdentityToken(signToken())).resolves.toMatchObject({
      sub: 'apple-sub-1',
    });
  });

  it('audience 가 다르면 거부한다', async () => {
    await expect(
      service.verifyIdentityToken(signToken({ aud: 'someone.else.app' })),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('issuer 가 애플이 아니면 거부한다', async () => {
    await expect(
      service.verifyIdentityToken(signToken({ iss: 'https://evil.example.com' })),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('만료된 토큰은 거부한다', async () => {
    await expect(
      service.verifyIdentityToken(signToken({}, { expiresIn: '-1s' })),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('다른 키로 서명한 토큰은 거부한다', async () => {
    const attacker = generateKeyPairSync('rsa', { modulusLength: 2048 });
    const forged = signer.sign(
      { iss: APPLE_ISSUER, aud: CLIENT_ID, sub: 'apple-sub-1' },
      {
        privateKey: attacker.privateKey.export({ type: 'pkcs8', format: 'pem' }) as string,
        algorithm: 'RS256',
        keyid: KID,
        expiresIn: '5m',
      },
    );

    await expect(service.verifyIdentityToken(forged)).rejects.toThrow(UnauthorizedException);
  });

  it('JWKS 에 없는 kid 면 거부한다', async () => {
    const unknownKid = signer.sign(
      { iss: APPLE_ISSUER, aud: CLIENT_ID, sub: 'apple-sub-1' },
      { privateKey: privatePem, algorithm: 'RS256', keyid: 'unknown-kid', expiresIn: '5m' },
    );

    await expect(service.verifyIdentityToken(unknownKid)).rejects.toThrow(UnauthorizedException);
  });

  it('nonce 를 넘기면 토큰의 nonce 와 일치해야 한다', async () => {
    const token = signToken({ nonce: 'nonce-abc' });

    await expect(service.verifyIdentityToken(token, 'nonce-abc')).resolves.toBeDefined();
    await expect(service.verifyIdentityToken(token, 'nonce-xyz')).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('APPLE_CLIENT_ID 가 없으면 검증을 시도하지 않는다', async () => {
    service = new AppleIdentityService(configWith(undefined), appJwtService);

    await expect(service.verifyIdentityToken(signToken())).rejects.toThrow(UnauthorizedException);
    expect(mockedGet).not.toHaveBeenCalled();
  });

  it('JWT 형식이 아니면 거부한다', async () => {
    await expect(service.verifyIdentityToken('not-a-jwt')).rejects.toThrow(UnauthorizedException);
  });

  describe('extractEmail', () => {
    it('검증된 이메일만 돌려준다', () => {
      expect(
        AppleIdentityService.extractEmail({
          email: 'a@b.com',
          email_verified: 'true',
        } as never),
      ).toBe('a@b.com');

      expect(
        AppleIdentityService.extractEmail({
          email: 'a@b.com',
          email_verified: false,
        } as never),
      ).toBeNull();
    });

    it('이메일이 없으면 null (애플은 최초 1회만 주거나 안 준다)', () => {
      expect(AppleIdentityService.extractEmail({ sub: 'x' } as never)).toBeNull();
    });
  });
});
