import { adminCatalogAliasRemoveSchema } from "@kit/api-contract";
import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from "@nestjs/common";
import { CurrentUser } from "../identity/current-user.decorator.js";
import type { JwtPayload } from "../identity/identity.service.js";
import { AdminAuthGuard } from "./admin-auth.guard.js";
import { AdminCatalogAliasesService } from "./admin-catalog-aliases.service.js";

/** A team's aliases on its page (ticket 48). */
@Controller("admin/catalog/clubs/:clubId/aliases")
@UseGuards(AdminAuthGuard)
export class AdminCatalogAliasesController {
  constructor(private readonly aliases: AdminCatalogAliasesService) {}

  @Get()
  list(@Param("clubId", ParseUUIDPipe) clubId: string) {
    return this.aliases.listClubAliases(clubId);
  }

  @Post(":aliasId/remove")
  @HttpCode(200)
  remove(
    @CurrentUser() actor: JwtPayload,
    @Param("clubId", ParseUUIDPipe) clubId: string,
    @Param("aliasId", ParseUUIDPipe) aliasId: string,
    @Body() body: unknown,
  ) {
    const parsed = adminCatalogAliasRemoveSchema.safeParse(body ?? {});
    if (!parsed.success) {
      throw new BadRequestException("A reason is needed to remove an alias");
    }
    return this.aliases.removeClubAlias(actor.sub, clubId, aliasId, parsed.data.reason);
  }
}
