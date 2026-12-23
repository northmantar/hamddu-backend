import { ConfigService } from "@nestjs/config";
import { Test } from "@nestjs/testing";
import { JwtService } from "@nestjs/jwt";
import { Job } from "bullmq";
import request = require("supertest");
import { AdminGuard } from "../src/common/guards/admin.guard";
import { ChatEvents } from "../src/chats/chat.events";
import { ChatSocket } from "../src/chats/chat.socket";
import { ChatStore } from "../src/chats/chat.store";
import { ChatsController } from "../src/chats/chats.controller";
import { ChatsService } from "../src/chats/chats.service";
import { NotificationProcessor } from "../src/notifications/notification.processor";
import { NotificationsService } from "../src/notifications/notifications.service";

describe("CHAT_ENABLED", () => {
  const job = { name: "chat", data: { userId: "recipient" } } as Job;
  const configFor = (flag?: string) => {
    const values = { CHAT_ENABLED: flag, CHAT_MONGODB_URI: "mongodb://localhost/chat" };
    return { get: (key: string) => values[key] } as ConfigService;
  };

  it.each([undefined, "false", "1", "TRUE"])("disables chats for %p", async (flag) => {
    const config = configFor(flag);
    const module = await Test.createTestingModule({
      controllers: [ChatsController],
      providers: [
        ChatSocket, ChatEvents, ChatStore,
        { provide: ConfigService, useValue: config },
        { provide: JwtService, useValue: {} },
        { provide: ChatsService, useValue: {} },
      ],
    }).overrideGuard(AdminGuard).useValue({ canActivate: () => true }).compile();
    const app = module.createNestApplication();
    try {
      await app.listen(0, "127.0.0.1");
      await request(app.getHttpServer()).get("/chats/rooms").expect(404);
      await request(app.getHttpServer()).post("/chats/direct").expect(404);
      await request(app.getHttpServer()).get("/chats/reports").expect(404);
      expect(app.get(ChatEvents).server).toBeUndefined();
      await expect(app.get(ChatStore).connect()).rejects.toMatchObject({ status: 503 });
      const sendToUser = jest.fn();
      const worker = new NotificationProcessor({ sendToUser } as unknown as NotificationsService, config);
      await worker.process(job);
      expect(sendToUser).not.toHaveBeenCalled();
    } finally {
      await app.close();
    }
  });

  it("delivers queued chat notifications when enabled", async () => {
    const sendToUser = jest.fn();
    const worker = new NotificationProcessor(
      { sendToUser } as unknown as NotificationsService,
      configFor("true"),
    );
    await worker.process(job);
    expect(sendToUser).toHaveBeenCalledTimes(1);
  });
});
