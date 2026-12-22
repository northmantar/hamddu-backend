import { Module } from "@nestjs/common";
import { JwtModule } from "@nestjs/jwt";
import { TypeOrmModule } from "@nestjs/typeorm";
import { User } from "@entities/user.entity";
import { AdminGuard } from "../common/guards/admin.guard";
import { NotificationsModule } from "../notifications/notifications.module";
import { ChatsController } from "./chats.controller";
import { ChatsService } from "./chats.service";
import { ChatEvents } from "./chat.events";
import { ChatSocket } from "./chat.socket";
import { ChatStore } from "./chat.store";

@Module({
  imports: [TypeOrmModule.forFeature([User]), NotificationsModule, JwtModule.register({})],
  providers: [ChatsService, ChatStore, ChatEvents, ChatSocket, AdminGuard],
  controllers: [ChatsController],
})
export class ChatsModule {}
