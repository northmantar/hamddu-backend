import { ChatsModule } from "./chats/chats.module";
import { Module } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { ConfigModule, ConfigService } from "@nestjs/config";
import { ThrottlerGuard, ThrottlerModule } from "@nestjs/throttler";
import { TypeOrmModule } from "@nestjs/typeorm";
import { BullModule } from "@nestjs/bullmq";
import { SnakeNamingStrategy } from "typeorm-naming-strategies";
import { AuthModule } from "./auth/auth.module";
import { UsersModule } from "./users/users.module";
import { RedisModule } from "./redis/redis.module";
import { NicknamesModule } from "./nicknames/nicknames.module";
import { BoardsModule } from "./boards/boards.module";
import { ContentsModule } from "./contents/contents.module";
import { ChallengesModule } from "./challenges/challenges.module";
import { PointsModule } from "./points/points.module";
import { XpModule } from "./xp/xp.module";
import { ChannelsModule } from "./channels/channels.module";
import { RewardsModule } from "./rewards/rewards.module";
import { MediaModule } from "./media/media.module";
import { FeedbacksModule } from "./feedbacks/feedbacks.module";
import { User } from "./entities/user.entity";
import { NicknameAdjective } from "./entities/nickname-adjective.entity";
import { NicknameNoun } from "./entities/nickname-noun.entity";
import { NicknameBase } from "./entities/nickname-base.entity";
import { Board } from "./entities/board.entity";
import { BoardLike } from "./entities/board-like.entity";
import { BoardCategory } from "./entities/board-category.entity";
import { BoardComment } from "./entities/board-comment.entity";
import { BoardCommentLike } from "./entities/board-comment-like.entity";
import { BoardReport } from "./entities/board-report.entity";
import { CommentReport } from "./entities/comment-report.entity";
import { Channel } from "./entities/channel.entity";
import { ChannelLink } from "./entities/channel-link.entity";
import { Content } from "./entities/content.entity";
import { WatchHistory } from "./entities/watch-history.entity";
import { Challenge } from "./entities/challenge.entity";
import { PointWallet } from "./entities/point-wallet.entity";
import { PointTransaction } from "./entities/point-transaction.entity";
import { PointEarningPolicy } from "./entities/point-earning-policy.entity";
import { PointActionTypeEntity } from "./entities/point-action-type.entity";
import { PointUseDetail } from "./entities/point-use-detail.entity";
import { XpWallet } from "./entities/xp-wallet.entity";
import { XpTransaction } from "./entities/xp-transaction.entity";
import { XpLevelPolicy } from "./entities/xp-level-policy.entity";
import { XpEarningPolicy } from "./entities/xp-earning-policy.entity";
import { XpActionTypeEntity } from "./entities/xp-action-type.entity";
import { Media } from "./entities/media.entity";
import { BoardMedia } from "./entities/board-media.entity";
import { NotificationsModule } from "./notifications/notifications.module";
import { DeviceToken } from "./entities/device-token.entity";
import { NotificationCampaign } from "./entities/notification-campaign.entity";
import { NotificationTemplate } from "./entities/notification-template.entity";
import { Feedback } from "./entities/feedback.entity";

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    // Cloudflare Tunnel 뒤라 req.ip 는 전부 같은 값이다.
    // CF-Connecting-IP 는 Cloudflare 가 항상 덮어쓰므로 위조되지 않는다.
    ThrottlerModule.forRoot({
      throttlers: [{ ttl: 60_000, limit: 100 }],
      getTracker: (req) =>
        (req.headers["cf-connecting-ip"] as string) ?? req.ip ?? "unknown",
    }),
    BullModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        connection: {
          host: config.get('REDIS_HOST', 'localhost'),
          port: config.get<number>('REDIS_PORT', 6379),
          password: config.get('REDIS_PASSWORD') || undefined,
        },
      }),
    }),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        type: "postgres",
        host: config.get("DB_HOST"),
        port: config.get<number>("DB_PORT", 5432),
        username: config.get("DB_USER"),
        password: config.get("DB_PASSWORD"),
        database: config.get("DB_NAME"),
        entities: [
          User,
          NicknameAdjective,
          NicknameNoun,
          NicknameBase,
          Board,
          BoardLike,
          BoardCategory,
          BoardComment,
          BoardCommentLike,
          BoardReport,
          CommentReport,
          Channel,
          ChannelLink,
          Content,
          WatchHistory,
          Challenge,
          PointWallet,
          PointTransaction,
          PointEarningPolicy,
          PointActionTypeEntity,
          PointUseDetail,
          XpWallet,
          XpTransaction,
          XpLevelPolicy,
          XpEarningPolicy,
          XpActionTypeEntity,
          Media,
          BoardMedia,
          DeviceToken,
          NotificationCampaign,
          NotificationTemplate,
          Feedback,
        ],
        synchronize: false,
        namingStrategy: new SnakeNamingStrategy(),
        // migrations: ['src/migrations/*.ts'],
      }),
    }),
    RedisModule,
    AuthModule,
    UsersModule,
    NicknamesModule,
    BoardsModule,
    ContentsModule,
    ChallengesModule,
    PointsModule,
    XpModule,
    ChannelsModule,
    RewardsModule,
    MediaModule,
    NotificationsModule,
    FeedbacksModule,
    ChatsModule,
  ],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
