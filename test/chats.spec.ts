import { INestApplication, ValidationPipe } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Test } from "@nestjs/testing";
import { JwtService } from "@nestjs/jwt";
import { getRepositoryToken } from "@nestjs/typeorm";
import { randomUUID } from "crypto";
import { io, Socket } from "socket.io-client";
import request = require("supertest");
import { ChatStore } from "../src/chats/chat.store";
import { ChatsService } from "../src/chats/chats.service";
import { ChatsController } from "../src/chats/chats.controller";
import { ChatSocket } from "../src/chats/chat.socket";
import { ChatEvents } from "../src/chats/chat.events";
import { JwtStrategy } from "../src/auth/strategies/jwt.strategy";
import { UsersService } from "../src/users/users.service";
import { User } from "@entities/user.entity";
import { NotificationsService } from "../src/notifications/notifications.service";

const uri = process.env.CHAT_TEST_URI;
(uri ? describe : describe.skip)("Direct chats (MongoDB replica set)", () => {
  const [a, b, c] = [randomUUID(), randomUUID(), randomUUID()];
  const secret = randomUUID();
  const push = jest.fn().mockResolvedValue(undefined);
  const jwt = new JwtService({ secret, signOptions: { expiresIn: 60 } });
  const token = (sub: string) => jwt.sign({ sub });
  const text = (content = "hello") => ({ clientMessageId: randomUUID(), content });
  let app: INestApplication;
  let store: ChatStore;
  let chats: ChatsService;
  let socket: Socket;
  const post = (id: string, path: string, body = {}) =>
    request(app.getHttpServer())
      .post("/api/chats/" + path)
      .auth(token(id), { type: "bearer" })
      .send(body);
  beforeAll(async () => {
    const url = new URL(uri);
    url.pathname = "/chat_test_" + randomUUID();
    const module = await Test.createTestingModule({
      controllers: [ChatsController],
      providers: [
        ChatsService,
        ChatStore,
        ChatSocket,
        ChatEvents,
        JwtStrategy,
        { provide: JwtService, useValue: jwt },
        {
          provide: ConfigService,
          useValue: new ConfigService({
            CHAT_ENABLED: "true",
            CHAT_MONGODB_URI: url.toString(),
            JWT_SECRET: secret,
          }),
        },
        {
          provide: UsersService,
          useValue: { findById: async (id: string) => ({ id, status: "active" }) },
        },
        {
          provide: getRepositoryToken(User),
          useValue: {
            countBy: async ({ id }) => id.value.filter((x) => [a, b, c].includes(x)).length,
            findBy: async () => [],
            findOne: async () => ({ type: "member" }),
          },
        },
        { provide: NotificationsService, useValue: { enqueueChat: push } },
      ],
    }).compile();
    app = module.createNestApplication();
    app.setGlobalPrefix("api");
    app.useGlobalPipes(new ValidationPipe({ transform: true, whitelist: true }));
    await app.listen(0, "127.0.0.1");
    store = app.get(ChatStore);
    chats = app.get(ChatsService);
    await store.connect();
  }, 15000);
  afterAll(async () => {
    socket?.close();
    try {
      if (store) {
        const db = (await store.connect()).db();
        if (db.databaseName.startsWith("chat_test_")) await db.dropDatabase();
      }
    } finally {
      await app?.close();
    }
  });
  it("rejects an invalid socket token", async () => {
    const invalid = io(await app.getUrl(), {
      path: "/api/chats/socket.io",
      transports: ["websocket"],
      auth: { token: "invalid" },
      reconnection: false,
    });
    try {
      const error = await new Promise<Error>((resolve, reject) =>
        invalid
          .once("connect_error", resolve)
          .once("connect", () => reject(new Error("unauthorized connection"))),
      );
      expect(error.message).toBe("Unauthorized");
    } finally {
      invalid.close();
    }
  });
  it("validates requests and blocks before first contact", async () => {
    await request(app.getHttpServer()).get("/api/chats/rooms").expect(401);
    await post(a, "direct", { userId: a, ...text() }).expect(400);
    await post(a, "direct", { userId: b, ...text(" ") }).expect(400);
    await post(a, "direct", { userId: c, ...text("https://example.org") }).expect(400);
    await post(c, "blocks/" + a).expect(201);
    await post(a, "direct", { userId: c, ...text() }).expect(403);
    expect(await chats.list(a, 1)).toEqual([]);
    expect(await chats.blocks(c)).toEqual([a]);
  });
  it("serializes concurrent first sends, accepts only by recipient and syncs over socket", async () => {
    socket = io(await app.getUrl(), {
      path: "/api/chats/socket.io",
      transports: ["websocket"],
      auth: { token: token(b) },
    });
    await new Promise<void>((resolve, reject) =>
      socket.once("connect", resolve).once("connect_error", reject),
    );
    const received = new Promise((resolve) => socket.once("message:new", resolve));
    const dto = { userId: b, ...text() };
    const [one, two] = await Promise.all([
      post(a, "direct", dto).expect(201),
      post(a, "direct", dto).expect(201),
    ]);
    expect(one.body).toEqual(two.body);
    expect(await received).toEqual(one.body);
    expect(push).toHaveBeenCalledTimes(1);
    const id = one.body.roomId;
    await post(a, "rooms/" + id + "/accept").expect(403);
    await post(a, "rooms/" + id + "/messages", text()).expect(409);
    await post(c, "rooms/" + id + "/messages", text()).expect(404);
    await post(b, "rooms/" + id + "/accept").expect(201);
    const emit = (event: string, data: unknown) => socket.timeout(3000).emitWithAck(event, data);
    expect(await emit("message:read", { roomId: id, seq: 1 })).toMatchObject({ status: 200 });
    expect(await chats.unread(b)).toEqual({ count: 0 });
    expect(await emit("message:send", { roomId: id, ...text(), senderId: a })).toMatchObject({
      status: 400,
    });
    expect(await emit("message:send", { roomId: id, ...text("hi") })).toMatchObject({
      status: 200,
      data: { seq: 2, senderId: b },
    });
    await chats.change(b, id, "mute", true);
    const png = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
      "base64",
    );
    const image = await request(app.getHttpServer())
      .post("/api/chats/rooms/" + id + "/images")
      .auth(token(a), { type: "bearer" })
      .field("clientMessageId", randomUUID())
      .attach("file", png, "test.png")
      .expect(201);
    expect((await chats.download(b, image.body._id)).toString("ascii", 8, 12)).toBe("WEBP");
    await expect(chats.download(c, image.body._id)).rejects.toMatchObject({ status: 404 });
    await post(b, "messages/" + image.body._id + "/report", { reason: "spam" }).expect(201);
    expect(await chats.reports(1)).toHaveLength(1);
    expect(push).toHaveBeenCalledTimes(2);
    await chats.change(b, id, "leave");
    await chats.send(a, id, text("welcome back"));
    expect((await chats.history(b, id)).map((m) => m.seq)).toEqual([4]);
    expect((await chats.history(a, id, 4)).map((m) => m.seq)).toEqual([3, 2, 1]);
    await expect(chats.download(b, image.body._id)).rejects.toMatchObject({ status: 404 });
    await chats.change(b, id, "read", 4);
    await expect(chats.change(b, id, "read", 2)).rejects.toMatchObject({ status: 400 });
    expect((await chats.detail(b, id)).readSeq).toBe(4);
    await chats.block(a, b, true);
    await expect(chats.send(b, id, text())).rejects.toMatchObject({ status: 403 });
    await expect(chats.send(a, id, text())).rejects.toMatchObject({ status: 403 });
  }, 15000);
  it("rejects a request and enforces cooldown", async () => {
    const { roomId } = await chats.start(c, b, text());
    await chats.change(b, roomId, "reject");
    await expect(chats.start(c, b, text())).rejects.toMatchObject({ status: 409 });
    expect(await chats.list(c, 1)).toEqual([]);
  });
});
