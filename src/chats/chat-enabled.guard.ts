import { CanActivate, Injectable, NotFoundException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";

export function isChatEnabled(config: ConfigService): boolean {
  return config.get<string>("CHAT_ENABLED") === "true";
}

@Injectable()
export class ChatEnabledGuard implements CanActivate {
  constructor(private readonly config: ConfigService) {}

  canActivate(): boolean {
    if (!isChatEnabled(this.config)) throw new NotFoundException();
    return true;
  }
}
