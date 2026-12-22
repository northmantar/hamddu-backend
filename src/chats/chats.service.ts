import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { In, Repository } from "typeorm";
import { Binary, ClientSession, MongoServerError } from "mongodb";
import { randomUUID } from "crypto";
import sharp = require("sharp");
import { User } from "@entities/user.entity";
import { UserStatus, UserType } from "@enums/user.enum";
import { ReportStatus } from "@enums/report.enum";
import { CreateReportDto } from "../boards/dto/create-report.dto";
import { NotificationsService } from "../notifications/notifications.service";
import { ChatStore, Message, Room } from "./chat.store";
import { ChatEvents } from "./chat.events";
import { SendText } from "./chat.dto";

const PAGE_SIZE = 30;
const peer = (room: Room, me: string) => room.users.find((id) => id !== me);

@Injectable()
export class ChatsService {
  private readonly logger = new Logger(ChatsService.name);

  constructor(
    private store: ChatStore,
    @InjectRepository(User) private users: Repository<User>,
    private notifications: NotificationsService,
    private events: ChatEvents,
  ) {}

  async requireMembers(...ids: string[]) {
    const count = await this.users.countBy({
      id: In(ids),
      status: UserStatus.ACTIVE,
      type: UserType.MEMBER,
    });
    if (count !== ids.length) throw new ForbiddenException("채팅할 수 없는 회원입니다.");
  }

  // Block and send always write the same pair document, even before first contact.
  private async pair(me: string, other: string) {
    if (me === other) throw new BadRequestException("본인에게 보낼 수 없습니다.");
    await this.requireMembers(me, other);
    await this.store.connect();
    const users = [me, other].sort();
    const pair = users.join(":");
    const member = { read: 0, hidden: 0, unread: 0, muted: false, blocked: false };
    const room: Room = {
      _id: randomUUID(),
      pair,
      users,
      state: "empty",
      members: { [me]: member, [other]: member },
    };
    try {
      return await this.store.rooms.findOneAndUpdate(
        { pair },
        { $setOnInsert: room },
        { upsert: true, returnDocument: "after" },
      );
    } catch (error) {
      // A simultaneous first request may have won the unique pair insert.
      if (!(error instanceof MongoServerError) || error.code !== 11000) throw error;
      const existing = await this.store.rooms.findOne({ pair });
      if (!existing) throw error;
      return existing;
    }
  }

  private async load(me: string, roomId: string, session?: ClientSession, includeHidden = false) {
    const room = await this.store.rooms.findOne({ _id: roomId, users: me }, { session });
    if (!room || (!includeHidden && (!room.last || room.last.seq <= room.members[me].hidden)))
      throw new NotFoundException();
    return room;
  }

  private checkOpen(room: Room) {
    if (room.users.some((id) => room.members[id].blocked))
      throw new ForbiddenException("메시지를 보낼 수 없습니다.");
  }

  async start(me: string, other: string, dto: SendText) {
    const room = await this.pair(me, other.toLowerCase());
    return this.send(me, room._id, dto, undefined, true);
  }

  async image(me: string, roomId: string, clientMessageId: string, file: Express.Multer.File) {
    if (!file) throw new BadRequestException("이미지가 필요합니다.");
    await this.store.connect();
    const room = await this.load(me, roomId);
    this.checkOpen(room);
    if (room.state !== "active") throw new ForbiddenException();
    let data: Buffer;
    try {
      const image = (
        sharp as unknown as (input: Buffer, options: sharp.SharpOptions) => sharp.Sharp
      )(file.buffer, { limitInputPixels: 40000000 });
      if (!["jpeg", "png", "webp"].includes((await image.metadata()).format)) throw new Error();
      data = await image
        .rotate()
        .resize(2048, 2048, { fit: "inside", withoutEnlargement: true })
        .webp({ quality: 88 })
        .toBuffer();
    } catch {
      throw new BadRequestException("JPG, PNG, WebP 이미지만 가능합니다.");
    }
    return this.send(me, roomId, { clientMessageId, content: "" }, data);
  }

  async send(me: string, roomId: string, dto: SendText, image?: Buffer, first = false) {
    const client = await this.store.connect();
    const current = await this.load(me, roomId, undefined, first);
    const other = peer(current, me);
    await this.requireMembers(me, other);
    const clientMessageId = dto.clientMessageId.toLowerCase();
    const content = dto.content.trim();
    const result = await client.withSession((s) =>
      s.withTransaction(async () => {
        const room = await this.load(me, roomId, s, first);
        this.checkOpen(room);
        const previous = await this.store.messages.findOne(
          { roomId, senderId: me, clientMessageId },
          { session: s },
        );
        if (previous) {
          if (previous.seq <= room.members[me].hidden || previous.content !== content)
            throw new ConflictException();
          return { message: previous, created: false, push: false };
        }
        if (room.state !== "active") {
          if (!first || room.state === "pending" || (room.retryAt && room.retryAt > new Date()))
            throw new ConflictException("채팅 요청을 보낼 수 없습니다.");
          if (image || /(?:[a-z]+:\/\/|www\.|[\p{L}\d-]+\.[\p{L}]{2,})/iu.test(content))
            throw new BadRequestException("요청에는 링크를 보낼 수 없습니다.");
          room.state = "pending";
          room.requester = me;
          delete room.retryAt;
        }
        const message: Message = {
          _id: randomUUID(),
          roomId,
          senderId: me,
          clientMessageId,
          content,
          type: image ? "IMAGE" : "TEXT",
          seq: (room.last?.seq ?? 0) + 1,
          createdAt: new Date(),
        };
        room.last = message;
        room.members[other].unread++;
        await this.store.rooms.replaceOne({ _id: roomId }, room, { session: s });
        await this.store.messages.insertOne(message, { session: s });
        if (image)
          await this.store.images.insertOne(
            { _id: message._id, data: new Binary(image) },
            { session: s },
          );
        return { message, created: true, push: !room.members[other].muted };
      }),
    );
    if (result.created) {
      this.events.publish(current.users, "message:new", result.message);
      if (result.push)
        void this.notifications
          .enqueueChat(other)
          .catch(() => this.logger.warn("채팅 알림 등록 실패"));
    }
    return result.message;
  }

  private visible(me: string) {
    return {
      users: me,
      "last.seq": { $exists: true },
      $expr: { $gt: ["$last.seq", "$members." + me + ".hidden"] },
    };
  }

  private async summarize(me: string, rooms: Room[]) {
    const users = await this.users.findBy({
      id: In(rooms.map((r) => peer(r, me))),
      status: UserStatus.ACTIVE,
    });
    return rooms.map((r) => {
      const id = peer(r, me);
      const user = users.find((u) => u.id === id);
      const member = r.members[me];
      return {
        roomId: r._id,
        state: r.state,
        incoming: r.state === "pending" && r.requester !== me,
        peer: { id, nickname: user?.nickname ?? null, profileUrl: user?.profileMedia?.url ?? null },
        lastMessage: r.last,
        unread: member.unread,
        readSeq: member.read,
        peerReadSeq:
          r.state === "active" && !member.blocked && !r.members[id].blocked
            ? r.members[id].read
            : 0,
        muted: member.muted,
        blocked: member.blocked,
      };
    });
  }

  async list(me: string, page: number) {
    await this.store.connect();
    const rooms = await this.store.rooms
      .find(this.visible(me))
      .sort({ "last.createdAt": -1, _id: -1 })
      .skip((page - 1) * PAGE_SIZE)
      .limit(PAGE_SIZE)
      .toArray();
    return this.summarize(me, rooms);
  }

  async detail(me: string, id: string) {
    await this.store.connect();
    return (await this.summarize(me, [await this.load(me, id)]))[0];
  }

  async unread(me: string) {
    await this.store.connect();
    const [total] = await this.store.rooms
      .aggregate([
        { $match: this.visible(me) },
        { $group: { _id: null, count: { $sum: "$members." + me + ".unread" } } },
      ])
      .toArray();
    return { count: total?.count ?? 0 };
  }

  async history(me: string, id: string, before = Number.MAX_SAFE_INTEGER) {
    await this.store.connect();
    const room = await this.load(me, id);
    return this.store.messages
      .find({ roomId: id, seq: { $gt: room.members[me].hidden, $lt: before, $lte: room.last.seq } })
      .sort({ seq: -1 })
      .limit(PAGE_SIZE)
      .toArray();
  }

  async change(
    me: string,
    id: string,
    action: "accept" | "reject" | "leave" | "read" | "mute",
    value?: number | boolean,
  ) {
    const client = await this.store.connect();
    const room = await client.withSession((s) =>
      s.withTransaction(async () => {
        const r = await this.load(me, id, s);
        const member = r.members[me];
        if (action === "mute") member.muted = Boolean(value);
        if (action === "read") {
          const seq = Number(value);
          if (seq <= member.hidden || seq > r.last.seq) throw new BadRequestException();
          if (seq <= member.read) return r;
          if (r.users.some((id) => r.members[id].blocked)) throw new ForbiddenException();
          member.read = seq;
          member.unread = await this.store.messages.countDocuments(
            { roomId: id, senderId: peer(r, me), seq: { $gt: seq } },
            { session: s },
          );
        }
        if (action === "accept" || action === "reject") {
          if (r.state !== "pending" || r.requester === me) throw new ForbiddenException();
          if (action === "accept") {
            this.checkOpen(r);
            await this.requireMembers(...r.users);
            r.state = "active";
          }
        }
        if (action === "reject" || (action === "leave" && r.state === "pending")) {
          r.state = "rejected";
          r.retryAt = new Date(Date.now() + 86400000);
          for (const m of Object.values(r.members)) {
            m.hidden = r.last.seq;
            m.unread = 0;
          }
        } else if (action === "leave") {
          member.hidden = r.last.seq;
          member.unread = 0;
        }
        await this.store.rooms.replaceOne({ _id: id }, r, { session: s });
        return r;
      }),
    );
    const shared =
      action === "accept" ||
      room.state === "rejected" ||
      (action === "read" &&
        room.state === "active" &&
        !room.users.some((u) => room.members[u].blocked));
    this.events.publish(
      shared ? room.users : [me],
      action === "read" ? "message:read-updated" : "room:updated",
      action === "read" ? { roomId: id, userId: me, seq: room.members[me].read } : { roomId: id },
    );
    return { roomId: id };
  }

  async block(me: string, id: string, blocked: boolean) {
    const room = await this.pair(me, id.toLowerCase());
    await this.store.rooms.updateOne(
      { _id: room._id },
      { $set: { ["members." + me + ".blocked"]: blocked } },
    );
    this.events.publish([me], "room:updated", { roomId: room._id });
    return { blocked };
  }

  async blocks(me: string) {
    await this.store.connect();
    const rooms = await this.store.rooms
      .find({ users: me, ["members." + me + ".blocked"]: true }, { projection: { users: 1 } })
      .toArray();
    return rooms.map((r) => peer(r, me));
  }

  private async visibleMessage(me: string, id: string) {
    await this.store.connect();
    const message = await this.store.messages.findOne({ _id: id });
    if (!message) throw new NotFoundException();
    const room = await this.load(me, message.roomId);
    if (message.seq <= room.members[me].hidden) throw new NotFoundException();
    return message;
  }

  async download(me: string, id: string) {
    await this.visibleMessage(me, id);
    return this.imageData(id);
  }

  private async imageData(id: string) {
    const image = await this.store.images.findOne({ _id: id });
    if (!image) throw new NotFoundException();
    return Buffer.from(image.data.buffer);
  }

  async report(me: string, id: string, dto: CreateReportDto) {
    const message = await this.visibleMessage(me, id);
    if (message.senderId === me) throw new BadRequestException();
    const report = await this.store.reports.findOneAndUpdate(
      { reporter: me, "message._id": id },
      {
        $setOnInsert: {
          _id: randomUUID(),
          reporter: me,
          message,
          reason: dto.reason,
          description: dto.description,
          status: ReportStatus.PENDING,
          createdAt: new Date(),
        },
      },
      { upsert: true, returnDocument: "after" },
    );
    return { id: report._id };
  }

  async reports(page: number) {
    await this.store.connect();
    return this.store.reports
      .find()
      .sort({ createdAt: -1 })
      .skip((page - 1) * PAGE_SIZE)
      .limit(PAGE_SIZE)
      .toArray();
  }

  async reportImage(id: string) {
    await this.store.connect();
    const report = await this.store.reports.findOne({ _id: id });
    if (!report) throw new NotFoundException();
    return this.imageData(report.message._id);
  }

  async resolve(id: string, status: ReportStatus) {
    await this.store.connect();
    const result = await this.store.reports.updateOne({ _id: id }, { $set: { status } });
    if (!result.matchedCount) throw new NotFoundException();
    return { status };
  }
}
