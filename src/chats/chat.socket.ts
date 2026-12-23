import {
  HttpException,
  Injectable,
  OnModuleDestroy,
  OnModuleInit,
  ValidationPipe,
} from "@nestjs/common";
import { HttpAdapterHost } from "@nestjs/core";
import { JwtService } from "@nestjs/jwt";
import { isChatEnabled } from "./chat-enabled.guard";
import { ConfigService } from "@nestjs/config";
import { Server } from "socket.io";
import { IsUUID } from "class-validator";
import { ChatEvents } from "./chat.events";
import { ChatsService } from "./chats.service";
import { ReadChat, SendText } from "./chat.dto";

class SocketText extends SendText {
  @IsUUID("4") roomId: string;
}
class SocketRead extends ReadChat {
  @IsUUID("4") roomId: string;
}

@Injectable()
export class ChatSocket implements OnModuleInit, OnModuleDestroy {
  constructor(
    private host: HttpAdapterHost,
    private config: ConfigService,
    private jwt: JwtService,
    private events: ChatEvents,
    private chats: ChatsService,
  ) {}

  onModuleInit() {
    if (!isChatEnabled(this.config) || !this.config.get("CHAT_MONGODB_URI")) return;
    const io = (this.events.server = new Server(this.host.httpAdapter.getHttpServer(), {
      path: "/api/chats/socket.io",
      transports: ["websocket"],
      maxHttpBufferSize: 16384,
    }));
    const pipe = new ValidationPipe({
      transform: true,
      whitelist: true,
      forbidNonWhitelisted: true,
    });
    io.use(async (socket, next) => {
      try {
        const { sub, exp } = await this.jwt.verifyAsync(socket.handshake.auth.token, {
          secret: this.config.getOrThrow("JWT_SECRET"),
          algorithms: ["HS256"],
        });
        if (typeof sub !== "string" || !Number.isInteger(exp)) throw new Error();
        await this.chats.requireMembers(sub);
        socket.data = { sub, exp };
        next();
      } catch {
        next(new Error("Unauthorized"));
      }
    });
    io.on("connection", (socket) => {
      const { sub, exp } = socket.data;
      socket.join(sub);
      const timeout = setTimeout(
        () => socket.disconnect(true),
        Math.max(0, exp * 1000 - Date.now()),
      );
      socket.once("disconnect", () => clearTimeout(timeout));
      let budget = 60;
      let reset = Date.now() + 60000;
      for (const event of ["message:send", "message:read"]) {
        socket.on(event, async (data, ack) => {
          if (typeof ack !== "function") return;
          if (Date.now() >= reset) {
            budget = 60;
            reset = Date.now() + 60000;
          }
          if (--budget < 0) return ack({ status: 429 });
          try {
            if (Date.now() >= exp * 1000) return ack({ status: 401 });
            const dto = await pipe.transform(data, {
              type: "body",
              metatype: event === "message:send" ? SocketText : SocketRead,
            });
            if (event === "message:read") await this.chats.requireMembers(sub);
            const result =
              event === "message:send"
                ? await this.chats.send(sub, dto.roomId, dto)
                : await this.chats.change(sub, dto.roomId, "read", dto.seq);
            ack({ status: 200, data: result });
          } catch (error) {
            ack({ status: error instanceof HttpException ? error.getStatus() : 500 });
          }
        });
      }
    });
  }

  onModuleDestroy() {
    this.events.server?.disconnectSockets(true);
  }
}
