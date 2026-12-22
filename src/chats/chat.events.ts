import { Injectable } from "@nestjs/common";
import { Server } from "socket.io";

@Injectable()
export class ChatEvents {
  server?: Server;

  publish(users: string[], event: string, payload: unknown) {
    this.server?.to(users).emit(event, payload);
  }
}
