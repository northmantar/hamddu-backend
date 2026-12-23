import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  StreamableFile,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";
import { JwtPayload } from "../auth/interfaces/jwt-payload.interface";
import { CurrentUser } from "../common/decorators/current-user.decorator";
import { AdminGuard } from "../common/guards/admin.guard";
import { CreateReportDto } from "../boards/dto/create-report.dto";
import { UpdateReportDto } from "../boards/dto/update-report.dto";
import { History, MessageKey, MuteChat, Page, ReadChat, SendText, StartChat } from "./chat.dto";
import { ChatEnabledGuard } from "./chat-enabled.guard";
import { ChatsService } from "./chats.service";

@ApiTags("chats")
@ApiBearerAuth()
@Controller("chats")
@UseGuards(ChatEnabledGuard, JwtAuthGuard)
export class ChatsController {
  constructor(private chats: ChatsService) {}

  @Post("direct")
  start(@CurrentUser() u: JwtPayload, @Body() dto: StartChat) {
    return this.chats.start(u.sub, dto.userId, dto);
  }

  @Get("rooms")
  list(@CurrentUser() u: JwtPayload, @Query() query: Page) {
    return this.chats.list(u.sub, query.page);
  }

  @Get("unread-count")
  unread(@CurrentUser() u: JwtPayload) {
    return this.chats.unread(u.sub);
  }

  @Get("rooms/:id")
  detail(@CurrentUser() u: JwtPayload, @Param("id", ParseUUIDPipe) id: string) {
    return this.chats.detail(u.sub, id);
  }

  @Get("rooms/:id/messages")
  history(
    @CurrentUser() u: JwtPayload,
    @Param("id", ParseUUIDPipe) id: string,
    @Query() query: History,
  ) {
    return this.chats.history(u.sub, id, query.before);
  }

  @Post("rooms/:id/messages")
  send(
    @CurrentUser() u: JwtPayload,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: SendText,
  ) {
    return this.chats.send(u.sub, id, dto);
  }

  @Post("rooms/:id/images")
  @UseInterceptors(
    FileInterceptor("file", { limits: { fileSize: 10 * 1024 * 1024, files: 1, fields: 1 } }),
  )
  image(
    @CurrentUser() u: JwtPayload,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: MessageKey,
    @UploadedFile() file: Express.Multer.File,
  ) {
    return this.chats.image(u.sub, id, dto.clientMessageId, file);
  }

  @Get("messages/:id/image")
  @Header("Cache-Control", "private, no-store")
  async download(@CurrentUser() u: JwtPayload, @Param("id", ParseUUIDPipe) id: string) {
    return new StreamableFile(await this.chats.download(u.sub, id), { type: "image/webp" });
  }

  @Post("rooms/:id/accept")
  accept(@CurrentUser() u: JwtPayload, @Param("id", ParseUUIDPipe) id: string) {
    return this.chats.change(u.sub, id, "accept");
  }

  @Post("rooms/:id/reject")
  reject(@CurrentUser() u: JwtPayload, @Param("id", ParseUUIDPipe) id: string) {
    return this.chats.change(u.sub, id, "reject");
  }

  @Patch("rooms/:id/read")
  read(
    @CurrentUser() u: JwtPayload,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: ReadChat,
  ) {
    return this.chats.change(u.sub, id, "read", dto.seq);
  }

  @Patch("rooms/:id/mute")
  mute(
    @CurrentUser() u: JwtPayload,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: MuteChat,
  ) {
    return this.chats.change(u.sub, id, "mute", dto.muted);
  }

  @Delete("rooms/:id")
  leave(@CurrentUser() u: JwtPayload, @Param("id", ParseUUIDPipe) id: string) {
    return this.chats.change(u.sub, id, "leave");
  }

  @Get("blocks")
  blocks(@CurrentUser() u: JwtPayload) {
    return this.chats.blocks(u.sub);
  }

  @Post("blocks/:id")
  block(@CurrentUser() u: JwtPayload, @Param("id", ParseUUIDPipe) id: string) {
    return this.chats.block(u.sub, id, true);
  }

  @Delete("blocks/:id")
  unblock(@CurrentUser() u: JwtPayload, @Param("id", ParseUUIDPipe) id: string) {
    return this.chats.block(u.sub, id, false);
  }

  @Post("messages/:id/report")
  report(
    @CurrentUser() u: JwtPayload,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: CreateReportDto,
  ) {
    return this.chats.report(u.sub, id, dto);
  }

  @Get("reports")
  @UseGuards(AdminGuard)
  reports(@Query() query: Page) {
    return this.chats.reports(query.page);
  }

  @Get("reports/:id/image")
  @UseGuards(AdminGuard)
  @Header("Cache-Control", "private, no-store")
  async reportedImage(@Param("id", ParseUUIDPipe) id: string) {
    return new StreamableFile(await this.chats.reportImage(id), { type: "image/webp" });
  }

  @Patch("reports/:id")
  @UseGuards(AdminGuard)
  resolve(@Param("id", ParseUUIDPipe) id: string, @Body() dto: UpdateReportDto) {
    return this.chats.resolve(id, dto.status);
  }
}
