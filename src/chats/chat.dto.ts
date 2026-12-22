import {
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
} from "class-validator";
import { Type } from "class-transformer";

export class MessageKey {
  @IsUUID("4") clientMessageId: string;
}

export class SendText extends MessageKey {
  @IsString() @Matches(/\S/) @MaxLength(2000) content: string;
}

export class StartChat extends SendText {
  @IsUUID("4") userId: string;
}

export class ReadChat {
  @IsInt() @Min(1) @Max(Number.MAX_SAFE_INTEGER) seq: number;
}

export class History {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(Number.MAX_SAFE_INTEGER)
  before?: number;
}

export class Page {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100000)
  page = 1;
}

export class MuteChat {
  @IsBoolean() muted: boolean;
}
