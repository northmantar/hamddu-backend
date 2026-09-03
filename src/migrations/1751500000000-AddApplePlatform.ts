import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * 애플 로그인 추가에 따라 가입 플랫폼 enum에 'apple' 을 넣는다.
 * PG는 enum 값 제거를 지원하지 않으므로 down은 no-op이다.
 */
export class AddApplePlatform1751500000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TYPE "users_platform_enum" ADD VALUE IF NOT EXISTS 'apple'`,
    );
  }

  public async down(): Promise<void> {
    // PostgreSQL은 enum 값 삭제를 지원하지 않는다.
  }
}
