import { Injectable, Logger, OnModuleInit } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import * as admin from "firebase-admin";

/** FCM 전송 원시 기능. 자격증명 없으면 no-op 으로 동작(로컬/개발 부팅 허용). */
@Injectable()
export class FirebaseService implements OnModuleInit {
  private readonly logger = new Logger(FirebaseService.name);
  private messaging: admin.messaging.Messaging | null = null;

  constructor(private readonly config: ConfigService) {}

  onModuleInit(): void {
    const raw = this.config.get<string>("FIREBASE_SERVICE_ACCOUNT");
    if (!raw) {
      this.logger.warn(
        "FIREBASE_SERVICE_ACCOUNT 미설정 → 푸시 발송 비활성화(no-op)",
      );
      return;
    }
    try {
      const serviceAccount = JSON.parse(raw);
      const app = admin.apps.length
        ? admin.app()
        : admin.initializeApp({
            credential: admin.credential.cert(serviceAccount),
          });
      this.messaging = app.messaging();
      this.logger.log(
        `Firebase Admin 초기화 완료(project=${serviceAccount.project_id})`,
      );
    } catch (e) {
      this.logger.error(
        `Firebase 초기화 실패: ${(e as Error).message} → 발송 비활성화`,
      );
    }
  }

  get enabled(): boolean {
    return this.messaging !== null;
  }

  /** 토픽 전체 브로드캐스트 (공지/배치). */
  async sendToTopic(
    topic: string,
    notification: { title: string; body: string },
  ): Promise<void> {
    if (!this.messaging) return;
    const messageId = await this.messaging.send({ topic, notification });
    this.logger.log(`FCM 토픽 발송 성공(topic=${topic}, messageId=${messageId})`);
  }

  /** 디바이스 토큰 다건 발송. 등록만료/무효 토큰을 반환 → 호출측이 삭제. */
  async sendToTokens(
    tokens: string[],
    notification: { title: string; body: string },
  ): Promise<{ invalidTokens: string[] }> {
    if (!this.messaging || tokens.length === 0) return { invalidTokens: [] };
    const res = await this.messaging.sendEachForMulticast({
      tokens,
      notification,
    });
    const messageIds = res.responses.flatMap((r) => (r.messageId ? [r.messageId] : []));
    this.logger.log(
      `FCM 디바이스 발송 결과(success=${res.successCount}, failure=${res.failureCount}, messageIds=${messageIds.join(",")})`,
    );
    const invalidTokens: string[] = [];
    res.responses.forEach((r, i) => {
      if (r.success) return;
      const code = r.error?.code ?? "unknown";
      this.logger.warn(
        `FCM 디바이스 발송 실패(token=${tokens[i].slice(0, 12)}…, code=${code}): ${r.error?.message ?? ""}`,
      );
      // invalid-argument 는 페이로드 오류일 수도 있어 삭제 대상에서 제외
      if (
        code === "messaging/registration-token-not-registered" ||
        code === "messaging/invalid-registration-token"
      ) {
        invalidTokens.push(tokens[i]);
      }
    });
    return { invalidTokens };
  }

  /** 디바이스를 전체 브로드캐스트 토픽에 구독. */
  async subscribeToTopic(token: string, topic: string): Promise<void> {
    if (!this.messaging) return;
    const res = await this.messaging.subscribeToTopic([token], topic);
    if (res.failureCount > 0) {
      const codes = res.errors.map(({ error }) => error.code).join(", ");
      throw new Error(
        `FCM 토픽 구독 실패(topic=${topic}, success=${res.successCount}, failure=${res.failureCount}, codes=${codes})`,
      );
    }
    this.logger.log(`FCM 토픽 구독 성공(topic=${topic}, success=${res.successCount})`);
  }
}
