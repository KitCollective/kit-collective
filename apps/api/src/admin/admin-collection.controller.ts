import {
  adminCollectorDeleteRequestSchema,
  adminCollectorJerseyParamsSchema,
  adminCollectorPhotoParamsSchema,
  adminCollectorPhotoVariantQuerySchema,
  adminCollectorQuerySchema,
  adminCollectorUserIdParamSchema,
  adminJerseyHideRequestSchema,
  adminPageQuerySchema,
  adminRoleUpdateRequestSchema,
  adminSuspendRequestSchema,
  adminTakeDownRequestSchema,
  adminUserJerseyQuerySchema,
  grantCompRequestSchema,
} from "@kit/api-contract";
import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
  Res,
  UseGuards,
} from "@nestjs/common";
import type { FastifyReply } from "fastify";
import { CurrentUser } from "../identity/current-user.decorator.js";
import type { JwtPayload } from "../identity/identity.service.js";
import { IdentityService } from "../identity/identity.service.js";
import { AdminAuthGuard } from "./admin-auth.guard.js";
import { AdminCollectionService } from "./admin-collection.service.js";

/** One or many values of a repeatable query parameter. */
function listOf(value: string | string[] | undefined): string[] {
  return value === undefined ? [] : Array.isArray(value) ? value : [value];
}

@Controller("admin/collectors")
@UseGuards(AdminAuthGuard)
export class AdminCollectionController {
  constructor(
    private readonly adminCollectionService: AdminCollectionService,
    private readonly identityService: IdentityService,
  ) {}

  @Get()
  listCollectors(@Query() query: Record<string, string | string[] | undefined>) {
    const parsed = adminCollectorQuerySchema.safeParse({
      q: typeof query.q === "string" ? query.q : undefined,
      view: query.view,
      sort: query.sort,
      direction: query.direction,
      // A filter may be repeated: `plan=comp&plan=trial`.
      plan: listOf(query.plan),
      country: listOf(query.country),
      role: listOf(query.role),
      limit: query.limit,
      offset: query.offset,
    });
    if (!parsed.success) {
      throw new BadRequestException("Invalid collectors query");
    }
    return this.adminCollectionService.listCollectors(parsed.data);
  }

  @Get("jerseys")
  listAllJerseys(@Query() query: Record<string, string | string[] | undefined>) {
    const parsed = adminUserJerseyQuerySchema.safeParse({
      q: typeof query.q === "string" ? query.q : undefined,
      owner: query.owner,
      sort: query.sort,
      direction: query.direction,
      // A filter may be repeated: `visibility=private&visibility=visible`.
      visibility: listOf(query.visibility),
      state: listOf(query.state),
      limit: query.limit,
      offset: query.offset,
    });
    if (!parsed.success) {
      throw new BadRequestException("Invalid jerseys query");
    }
    return this.adminCollectionService.listAllJerseys(parsed.data);
  }

  @Get(":userId")
  getCollector(@Param() params: Record<string, string>) {
    const parsed = adminCollectorUserIdParamSchema.safeParse({ userId: params.userId });
    if (!parsed.success) {
      throw new BadRequestException("Invalid user id");
    }
    return this.adminCollectionService.getCollector(parsed.data.userId);
  }

  @Get(":userId/auth-events")
  listCollectorAuthEvents(@Param() params: Record<string, string>) {
    const parsed = adminCollectorUserIdParamSchema.safeParse({ userId: params.userId });
    if (!parsed.success) {
      throw new BadRequestException("Invalid user id");
    }
    return this.identityService.listCollectorAuthEvents(parsed.data.userId);
  }

  @Post(":userId/sessions/revoke")
  @HttpCode(204)
  revokeCollectorSessions(
    @CurrentUser() actor: JwtPayload,
    @Param() params: Record<string, string>,
  ) {
    const parsed = adminCollectorUserIdParamSchema.safeParse({ userId: params.userId });
    if (!parsed.success) {
      throw new BadRequestException("Invalid user id");
    }
    return this.identityService.revokeAllSessionsAsStaff(actor.sub, parsed.data.userId);
  }

  /** A Collector's data export on their request: what they get in the app, and recorded. */
  @Get(":userId/export")
  exportCollector(@CurrentUser() actor: JwtPayload, @Param() params: Record<string, string>) {
    const parsed = adminCollectorUserIdParamSchema.safeParse({ userId: params.userId });
    if (!parsed.success) {
      throw new BadRequestException("Invalid user id");
    }
    return this.identityService.exportAccountData(parsed.data.userId, { actorId: actor.sub });
  }

  /** Deletes a Collector on their request, through the same delete they run in the app. */
  @Delete(":userId")
  @HttpCode(204)
  async deleteCollector(
    @CurrentUser() actor: JwtPayload,
    @Param() params: Record<string, string>,
    @Body() body: unknown,
  ) {
    const parsed = adminCollectorUserIdParamSchema.safeParse({ userId: params.userId });
    if (!parsed.success) {
      throw new BadRequestException("Invalid user id");
    }
    const parsedBody = adminCollectorDeleteRequestSchema.safeParse(body ?? {});
    if (!parsedBody.success) {
      throw new BadRequestException("Give a reason for the delete, up to 500 characters.");
    }
    await this.identityService.deleteAccount(parsed.data.userId, {
      actorId: actor.sub,
      reason: parsedBody.data.reason,
    });
  }

  @Post(":userId/suspend")
  @HttpCode(200)
  suspendCollector(
    @CurrentUser() actor: JwtPayload,
    @Param() params: Record<string, string>,
    @Body() body: unknown,
  ) {
    return this.setSuspended(actor, params, body, true);
  }

  @Post(":userId/lift")
  @HttpCode(200)
  liftSuspension(
    @CurrentUser() actor: JwtPayload,
    @Param() params: Record<string, string>,
    @Body() body: unknown,
  ) {
    return this.setSuspended(actor, params, body, false);
  }

  private setSuspended(
    actor: JwtPayload,
    params: Record<string, string>,
    body: unknown,
    suspended: boolean,
  ) {
    const parsed = adminCollectorUserIdParamSchema.safeParse({ userId: params.userId });
    if (!parsed.success) {
      throw new BadRequestException("Invalid user id");
    }
    const parsedBody = adminSuspendRequestSchema.safeParse(body ?? {});
    if (!parsedBody.success) {
      throw new BadRequestException("Give a reason, up to 500 characters.");
    }
    return this.adminCollectionService.setSuspended(
      actor.sub,
      parsed.data.userId,
      suspended,
      parsedBody.data.reason,
    );
  }

  @Get(":userId/jerseys")
  listCollectorJerseys(
    @Param() params: Record<string, string>,
    @Query() query: Record<string, string | string[] | undefined>,
  ) {
    const parsed = adminCollectorUserIdParamSchema.safeParse({ userId: params.userId });
    if (!parsed.success) {
      throw new BadRequestException("Invalid user id");
    }
    const page = adminPageQuerySchema.safeParse({ limit: query.limit, offset: query.offset });
    if (!page.success) {
      throw new BadRequestException("Invalid jerseys query");
    }
    return this.adminCollectionService.listCollectorJerseys(parsed.data.userId, page.data);
  }

  @Get(":userId/jerseys/:jerseyId")
  getCollectorJersey(@Param() params: Record<string, string>) {
    const parsed = adminCollectorJerseyParamsSchema.safeParse({
      userId: params.userId,
      jerseyId: params.jerseyId,
    });
    if (!parsed.success) {
      throw new BadRequestException("Invalid jersey id");
    }
    return this.adminCollectionService.getCollectorJersey(parsed.data.userId, parsed.data.jerseyId);
  }

  @Post(":userId/jerseys/:jerseyId/hide")
  @HttpCode(200)
  hideJersey(
    @CurrentUser() actor: JwtPayload,
    @Param() params: Record<string, string>,
    @Body() body: unknown,
  ) {
    return this.setHidden(actor, params, body, true);
  }

  @Post(":userId/jerseys/:jerseyId/restore")
  @HttpCode(200)
  restoreJersey(
    @CurrentUser() actor: JwtPayload,
    @Param() params: Record<string, string>,
    @Body() body: unknown,
  ) {
    return this.setHidden(actor, params, body, false);
  }

  private setHidden(
    actor: JwtPayload,
    params: Record<string, string>,
    body: unknown,
    hidden: boolean,
  ) {
    const parsed = adminCollectorJerseyParamsSchema.safeParse({
      userId: params.userId,
      jerseyId: params.jerseyId,
    });
    if (!parsed.success) {
      throw new BadRequestException("Invalid jersey id");
    }
    const parsedBody = adminJerseyHideRequestSchema.safeParse(body ?? {});
    if (!parsedBody.success) {
      throw new BadRequestException("Give a reason, up to 500 characters.");
    }
    return this.adminCollectionService.setHiddenByStaff(
      actor.sub,
      parsed.data.userId,
      parsed.data.jerseyId,
      hidden,
      parsedBody.data.reason,
    );
  }

  @Get(":userId/jerseys/:jerseyId/photos/:photoId")
  async getCollectorPhoto(
    @Param() params: Record<string, string>,
    @Res() reply: FastifyReply,
    @Query("variant") variantRaw?: string,
  ) {
    const parsed = adminCollectorPhotoParamsSchema.safeParse({
      userId: params.userId,
      jerseyId: params.jerseyId,
      photoId: params.photoId,
    });
    if (!parsed.success) {
      throw new BadRequestException("Invalid photo id");
    }
    const variant = adminCollectorPhotoVariantQuerySchema.safeParse(variantRaw);
    if (!variant.success) {
      throw new BadRequestException("Invalid photo variant");
    }
    const bytes = await this.adminCollectionService.getCollectorPhotoBytes(
      parsed.data.userId,
      parsed.data.jerseyId,
      parsed.data.photoId,
      variant.data,
    );
    return reply.type("image/jpeg").send(Buffer.from(bytes));
  }

  @Delete(":userId/jerseys/:jerseyId")
  @HttpCode(204)
  async takeDownJersey(
    @CurrentUser() actor: JwtPayload,
    @Param() params: Record<string, string>,
    @Body() body: unknown,
  ) {
    const parsed = adminCollectorJerseyParamsSchema.safeParse({
      userId: params.userId,
      jerseyId: params.jerseyId,
    });
    if (!parsed.success) {
      throw new BadRequestException("Invalid jersey id");
    }
    const parsedBody = adminTakeDownRequestSchema.safeParse(body ?? {});
    if (!parsedBody.success) {
      throw new BadRequestException("Give a reason for the take-down, up to 500 characters.");
    }
    await this.adminCollectionService.takeDownJersey(
      actor.sub,
      parsed.data.userId,
      parsed.data.jerseyId,
      parsedBody.data.reason,
    );
  }

  @Patch(":userId/role")
  updateUserRole(
    @CurrentUser() actor: JwtPayload,
    @Param() params: Record<string, string>,
    @Body() body: unknown,
  ) {
    const parsedUser = adminCollectorUserIdParamSchema.safeParse({ userId: params.userId });
    if (!parsedUser.success) {
      throw new BadRequestException("Invalid user id");
    }
    const parsedBody = adminRoleUpdateRequestSchema.safeParse(body);
    if (!parsedBody.success) {
      throw new BadRequestException("Invalid role update");
    }
    return this.adminCollectionService.updateUserRole(
      actor.sub,
      parsedUser.data.userId,
      parsedBody.data,
    );
  }

  @Patch(":userId/entitlement/comp")
  @HttpCode(200)
  grantComp(
    @CurrentUser() actor: JwtPayload,
    @Param() params: Record<string, string>,
    @Body() body: unknown,
  ) {
    const parsedUser = adminCollectorUserIdParamSchema.safeParse({ userId: params.userId });
    if (!parsedUser.success) {
      throw new BadRequestException("Invalid user id");
    }
    const parsedBody = grantCompRequestSchema.safeParse(body);
    if (!parsedBody.success) {
      throw new BadRequestException("Invalid grant comp request");
    }
    return this.adminCollectionService.grantComp(
      actor.sub,
      parsedUser.data.userId,
      parsedBody.data,
    );
  }
}
