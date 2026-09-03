import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { createHash, randomBytes } from 'crypto';
import * as bcrypt from 'bcrypt';
import { UsersService } from '../users/users.service';
import { RedisService } from '../redis/redis.service';
import { Platform, UserType } from '@enums/user.enum';
import { OAuthProfile } from './interfaces/oauth-profile.interface';
import { AppleIdentityService } from './apple-identity.service';
import { AppleLoginDto } from './dto/apple-login.dto';
import { User } from '@entities/user.entity';
const REFRESH_TOKEN_TTL_SECONDS = 60 * 60 * 24 * 180; // 180 days
const ADMIN_ACCESS_TOKEN_TTL = '3d';

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
    private readonly redis: RedisService,
    private readonly appleIdentity: AppleIdentityService,
  ) {}

  async handleOAuthLogin(platform: Platform, profile: OAuthProfile) {
    return this.usersService.findOrCreate(platform, profile.providerUserId, profile.email);
  }

  /**
   * 애플 네이티브 로그인. 앱이 받은 identity token 을 검증해 세션을 발급한다.
   * 애플은 이메일을 최초 1회만 주거나 아예 주지 않으므로 이메일 없이도 가입·재로그인된다.
   */
  async loginWithApple(dto: AppleLoginDto): Promise<{ user: User; tokens: TokenPair }> {
    const claims = await this.appleIdentity.verifyIdentityToken(dto.identityToken, dto.nonce);
    const email = AppleIdentityService.extractEmail(claims) ?? dto.email ?? null;

    const user = await this.usersService.findOrCreate(Platform.APPLE, claims.sub, email);
    const tokens = await this.issueTokens(user.id);

    return { user, tokens };
  }

  async issueTokens(userId: string): Promise<TokenPair> {
    const accessToken = this.jwtService.sign({ sub: userId });
    return this.buildTokenPair(userId, accessToken);
  }

  async issueAdminTokens(userId: string): Promise<TokenPair> {
    const accessToken = this.jwtService.sign(
      { sub: userId },
      { expiresIn: ADMIN_ACCESS_TOKEN_TTL },
    );
    return this.buildTokenPair(userId, accessToken);
  }

  private async buildTokenPair(userId: string, accessToken: string): Promise<TokenPair> {
    const refreshToken = randomBytes(32).toString('hex');
    const tokenHash = this.hash(refreshToken);

    // Store hash → userId with TTL
    await this.redis.set(`rt:${tokenHash}`, userId, REFRESH_TOKEN_TTL_SECONDS);
    // Track all hashes per user for bulk revocation on withdrawal
    await this.redis.sadd(`user_rts:${userId}`, tokenHash);

    return { accessToken, refreshToken };
  }

  /**
   * Validates the old refresh token, deletes it, and issues a new pair.
   * Any reuse of an already-rotated token returns 401.
   */
  async refreshTokens(oldRefreshToken: string): Promise<TokenPair> {
    const tokenHash = this.hash(oldRefreshToken);
    const userId = await this.redis.get(`rt:${tokenHash}`);

    if (!userId) {
      throw new UnauthorizedException('Invalid or expired refresh token');
    }

    // Rotate — delete old before issuing new
    await this.redis.del(`rt:${tokenHash}`);
    await this.redis.srem(`user_rts:${userId}`, tokenHash);

    return this.issueTokens(userId);
  }

  async logout(refreshToken: string): Promise<void> {
    const tokenHash = this.hash(refreshToken);
    const userId = await this.redis.get(`rt:${tokenHash}`);
    if (!userId) return; // already expired or invalid — idempotent

    await this.redis.del(`rt:${tokenHash}`);
    await this.redis.srem(`user_rts:${userId}`, tokenHash);
  }

  private hash(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  async adminLogin(email: string, password: string): Promise<{ user: User; tokens: TokenPair }> {
    const adminCount = await this.usersService.countAdmins();

    // 최초 어드민 가입: DB에 어드민이 없으면 슈퍼 유저 생성
    if (adminCount === 0) {
      const hashedPassword = await bcrypt.hash(password, 10);
      const user = await this.usersService.createAdminUser(email, hashedPassword);
      const tokens = await this.issueAdminTokens(user.id);
      return { user, tokens };
    }

    const user = await this.usersService.findAdminByEmail(email);
    if (!user || !user.password) {
      throw new UnauthorizedException('이메일 또는 비밀번호가 올바르지 않습니다.');
    }

    const isPasswordValid = await bcrypt.compare(password, user.password);
    if (!isPasswordValid) {
      throw new UnauthorizedException('이메일 또는 비밀번호가 올바르지 않습니다.');
    }

    const tokens = await this.issueAdminTokens(user.id);
    return { user, tokens };
  }

  async setAdminPassword(userId: string, password: string): Promise<void> {
    const user = await this.usersService.findByIdOrFail(userId);

    if (user.type !== UserType.ADMIN) {
      throw new ForbiddenException('어드민만 비밀번호를 설정할 수 있습니다.');
    }

    if (user.password) {
      throw new BadRequestException('비밀번호가 이미 설정되어 있습니다. 비밀번호 변경 API를 사용하세요.');
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    await this.usersService.setPassword(userId, hashedPassword);
  }

  async changeAdminPassword(
    userId: string,
    currentPassword: string,
    newPassword: string,
  ): Promise<void> {
    const user = await this.usersService.findByIdOrFail(userId);

    if (user.type !== UserType.ADMIN) {
      throw new ForbiddenException('어드민만 비밀번호를 변경할 수 있습니다.');
    }

    if (!user.password) {
      throw new BadRequestException('비밀번호가 설정되지 않았습니다. 먼저 비밀번호를 설정해주세요.');
    }

    const isPasswordValid = await bcrypt.compare(currentPassword, user.password);
    if (!isPasswordValid) {
      throw new UnauthorizedException('현재 비밀번호가 올바르지 않습니다.');
    }

    const hashedPassword = await bcrypt.hash(newPassword, 10);
    await this.usersService.setPassword(userId, hashedPassword);
  }

  async resetAdminPassword(
    callerId: string,
    targetId: string,
    newPassword: string,
  ): Promise<void> {
    if (callerId === targetId) {
      throw new BadRequestException('본인의 비밀번호는 비밀번호 변경 API를 사용하세요.');
    }

    await this.usersService.findAdminById(targetId);

    const hashedPassword = await bcrypt.hash(newPassword, 10);
    await this.usersService.setPassword(targetId, hashedPassword);
  }

  async deleteAdminUser(callerId: string, targetId: string): Promise<void> {
    if (callerId === targetId) {
      throw new BadRequestException('본인의 계정은 삭제할 수 없습니다.');
    }

    await this.usersService.findAdminById(targetId);

    const hashes = await this.redis.smembers(`user_rts:${targetId}`);
    await this.redis.del(...hashes.map((h) => `rt:${h}`), `user_rts:${targetId}`);

    await this.usersService.deleteAdmin(targetId);
  }
}
