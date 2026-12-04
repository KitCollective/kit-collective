import { adminConversationIdParamSchema, adminConversationQuerySchema } from "@kit/api-contract";
import { BadRequestException, Controller, Get, Param, Query, UseGuards } from "@nestjs/common";
import { AdminAuthGuard } from "./admin-auth.guard.js";
import { AdminCollectionService } from "./admin-collection.service.js";

/**
 * Conversations as Staff finds them: who, which UserJersey, Bids and reports, never message text
 * (ticket 32, ADR-0075 proposed). Reading them is not audited; opening messages is ticket 33.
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
}
