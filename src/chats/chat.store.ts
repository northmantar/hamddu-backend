import { Injectable, OnModuleDestroy, ServiceUnavailableException } from "@nestjs/common";
import { isChatEnabled } from "./chat-enabled.guard";
import { ConfigService } from "@nestjs/config";
import { Binary, MongoClient } from "mongodb";
import { ReportReason, ReportStatus } from "@enums/report.enum";

export interface Message {
  _id: string;
  roomId: string;
  senderId: string;
  clientMessageId: string;
  seq: number;
  type: "TEXT" | "IMAGE";
  content: string;
  createdAt: Date;
}

export interface Room {
  _id: string;
  pair: string;
  users: string[];
  state: "empty" | "pending" | "active" | "rejected";
  requester?: string;
  retryAt?: Date;
  last?: Message;
  members: Record<
    string,
    {
      read: number;
      hidden: number;
      muted: boolean;
      blocked: boolean;
      unread: number;
    }
  >;
}

export interface Report {
  _id: string;
  reporter: string;
  reason: ReportReason;
  description?: string;
  message: Message;
  status: ReportStatus;
  createdAt: Date;
}

@Injectable()
export class ChatStore implements OnModuleDestroy {
  private client?: MongoClient;
  private ready?: Promise<void>;

  constructor(private config: ConfigService) {}

  get rooms() {
    return this.client.db().collection<Room>("rooms");
  }
  get messages() {
    return this.client.db().collection<Message>("messages");
  }
  get images() {
    return this.client.db().collection<{ _id: string; data: Binary }>("images");
  }
  get reports() {
    return this.client.db().collection<Report>("reports");
  }

  // Keep the rest of the API available during a staged rollout.
  async connect() {
    const uri = this.config.get<string>("CHAT_MONGODB_URI");
    if (!isChatEnabled(this.config) || !uri)
      throw new ServiceUnavailableException("채팅이 활성화되지 않았습니다.");
    this.client ??= new MongoClient(uri, { maxPoolSize: 15, serverSelectionTimeoutMS: 5000 });
    try {
      await (this.ready ??= this.initialize());
      return this.client;
    } catch {
      this.ready = undefined;
      throw new ServiceUnavailableException("채팅 서버에 연결할 수 없습니다.");
    }
  }

  private async initialize() {
    await this.client.connect();
    await this.rooms.createIndex({ pair: 1 }, { unique: true });
    await this.rooms.createIndex({ users: 1, "last.createdAt": -1, _id: -1 });
    await this.messages.createIndex({ roomId: 1, seq: -1 }, { unique: true });
    await this.messages.createIndex(
      { roomId: 1, senderId: 1, clientMessageId: 1 },
      { unique: true },
    );
    await this.reports.createIndex({ reporter: 1, "message._id": 1 }, { unique: true });
    await this.reports.createIndex({ createdAt: -1 });
  }

  async onModuleDestroy() {
    await this.client?.close();
  }
}
