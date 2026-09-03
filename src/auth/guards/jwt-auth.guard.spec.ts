import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtAuthGuard } from './jwt-auth.guard';
import { JwtPayload } from '../interfaces/jwt-payload.interface';

describe('JwtAuthGuard — 게스트 허용 규칙', () => {
  const user: JwtPayload = { sub: 'user-123' };

  const contextWith = (authorization?: string) =>
    ({
      getHandler: () => jest.fn(),
      getClass: () => jest.fn(),
      switchToHttp: () => ({
        getRequest: () => ({ headers: authorization ? { authorization } : {} }),
      }),
    }) as unknown as ExecutionContext;

  const guardWith = (allowGuest: boolean) => {
    const reflector = { getAllAndOverride: jest.fn().mockReturnValue(allowGuest) };
    return new JwtAuthGuard(reflector as unknown as Reflector);
  };

  describe('@AllowGuest() 가 붙은 라우트', () => {
    it('Authorization 헤더가 없으면 user 없이 통과시킨다', () => {
      const result = guardWith(true).handleRequest(null, false, null, contextWith());

      expect(result).toBeUndefined();
    });

    it('토큰이 유효하면 평소대로 user 를 넘긴다', () => {
      const result = guardWith(true).handleRequest(null, user, null, contextWith('Bearer ok'));

      expect(result).toEqual(user);
    });

    it('헤더가 있는데 토큰이 유효하지 않으면 401 — 게스트로 강등하지 않는다', () => {
      // 만료 토큰을 조용히 게스트로 처리하면 클라이언트가 재발급할 기회를 잃는다.
      expect(() =>
        guardWith(true).handleRequest(null, false, null, contextWith('Bearer expired')),
      ).toThrow(UnauthorizedException);
    });

    it('전략이 에러를 던졌으면 헤더가 없어도 통과시키지 않는다', () => {
      const err = new UnauthorizedException('withdrawn');

      expect(() => guardWith(true).handleRequest(err, false, null, contextWith())).toThrow(err);
    });
  });

  describe('일반 라우트', () => {
    it('헤더가 없으면 401', () => {
      expect(() => guardWith(false).handleRequest(null, false, null, contextWith())).toThrow(
        UnauthorizedException,
      );
    });

    it('유효한 토큰이면 통과', () => {
      const result = guardWith(false).handleRequest(null, user, null, contextWith('Bearer ok'));

      expect(result).toEqual(user);
    });
  });
});
