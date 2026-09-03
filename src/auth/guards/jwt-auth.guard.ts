import { ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthGuard } from '@nestjs/passport';
import { JwtPayload } from '../interfaces/jwt-payload.interface';
import { ALLOW_GUEST_KEY } from '../../common/decorators/allow-guest.decorator';

@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {
  constructor(private readonly reflector: Reflector) {
    super();
  }

  /**
   * 기본은 로그인 필수. `@AllowGuest()` 가 붙은 라우트만, 그리고 Authorization 헤더가
   * 아예 없을 때만 `req.user` 없이 통과시킨다. 헤더가 있으면 만료·위조 토큰은 그대로 401 —
   * 그래야 클라이언트가 토큰을 재발급하고, 게스트 응답을 로그인 응답으로 착각하지 않는다.
   */
  handleRequest<T = JwtPayload>(
    err: unknown,
    user: T | false,
    _info: unknown,
    context: ExecutionContext,
  ): T {
    if (!err && !user && this.isGuestAllowed(context)) {
      return undefined as T;
    }

    if (err || !user) {
      throw err instanceof Error ? err : new UnauthorizedException();
    }

    return user;
  }

  private isGuestAllowed(context: ExecutionContext): boolean {
    const allowGuest = this.reflector.getAllAndOverride<boolean>(ALLOW_GUEST_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!allowGuest) return false;

    const request = context.switchToHttp().getRequest();
    return !request.headers?.authorization;
  }
}
