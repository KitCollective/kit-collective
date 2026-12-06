import {
  adminConversationIdParamSchema,
  adminConversationMessagesRequestSchema,
  adminConversationQuerySchema,
} from "@kit/api-contract";
import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  Query,
  UseGuards,
} from "@nestjs/common";
import { CurrentUser } from "../identity/current-user.decorator.js";
import type { JwtPayload } from "../identity/identity.service.js";
import { AdminAuthGuard } from "./admin-auth.guard.js";
import { AdminCollectionService } from "./admin-collection.service.js";

/**
 * Conversations as Staff finds them: who, which UserJersey, Bids and reports, never message text
 * (ADR-0075). Reading them is not audited. The messages are a POST of their own: it takes a
 * reason, refuses a Conversation no report names, and is audited before it answers.
 */
@Controller("admin/conversations")
@UseGuards(AdminAuthGuard)
export class AdminConversationsController {
  constructor(private readonly collection: AdminCollectionService) {}

  @Get()
  list(@Query() query: Record<string, string | string[] | undefined>) {
    const parsed = adminConversationQuerySchema.safeParse(query);
    if (!parsed.success) {
      throw new BadRequestException("Invalid conversations query");
    }
    return this.collection.listConversations(parsed.data);
  }

  @Get(":id")
  read(@Param() params: Record<string, string>) {
    const id = adminConversationIdParamSchema.safeParse({ id: params.id });
    if (!id.success) {
      throw new BadRequestException("Invalid conversation id");
    }
    return this.collection.readConversation(id.data.id);
  }

  @Post(":id/messages")
  @HttpCode(200)
  messages(
    @CurrentUser() actor: JwtPayload,
    @Param() params: Record<string, string>,
    @Body() body: unknown,
  ) {
    const id = adminConversationIdParamSchema.safeParse({ id: params.id });
    if (!id.success) {
      throw new BadRequestException("Invalid conversation id");
    }
    const parsed = adminConversationMessagesRequestSchema.safeParse(body ?? {});
    if (!parsed.success) {
      throw new BadRequestException("Give a reason for reading, up to 500 characters.");
    }
    return this.collection.readConversationMessages(actor.sub, id.data.id, parsed.data.reason);
  }
}
