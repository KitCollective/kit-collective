import {
  adminDetectionIdParamSchema,
  adminDetectionQuerySchema,
  adminDetectionReviewRequestSchema,
  adminSignInQuerySchema,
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
import { IdentityService, type JwtPayload } from "../identity/identity.service.js";
import { AdminAuthGuard } from "./admin-auth.guard.js";

type ListQuery = Record<string, string | string[] | undefined>;

/** A filter may be repeated: `event=login&event=failure`. */
function listOf(value: string | string[] | undefined): string[] {
  return value === undefined ? [] : Array.isArray(value) ? value : [value];
}

/** The data table's part of a query: page, search, sort and direction. */
function tableQuery(query: ListQuery) {
  return {
    limit: query.limit,
    offset: query.offset,
    q: typeof query.q === "string" ? query.q : undefined,
    sort: query.sort,
    direction: query.direction,
  };
}

@Controller("admin/auth")
@UseGuards(AdminAuthGuard)
export class AdminAuthController {
  constructor(private readonly identityService: IdentityService) {}

  @Get("events")
  listAuthEvents(@Query() query: ListQuery) {
    const parsed = adminSignInQuerySchema.safeParse({
      ...tableQuery(query),
      event: listOf(query.event),
      method: listOf(query.method),
    });
    if (!parsed.success) {
      throw new BadRequestException("Invalid auth query");
    }
    return this.identityService.listAllAuthEvents(parsed.data);
  }

  @Get("security")
  listAuthSecurity(@Query() query: ListQuery) {
    const parsed = adminDetectionQuerySchema.safeParse({
      ...tableQuery(query),
      severity: listOf(query.severity),
      state: listOf(query.state),
    });
    if (!parsed.success) {
      throw new BadRequestException("Invalid auth query");
    }
    return this.identityService.listAuthSecurityDetections(parsed.data);
  }

  @Post("security/refresh")
  @HttpCode(204)
  refreshAuthSecurity() {
    return this.identityService.refreshAuthSecurityDetections();
  }

  @Post("security/:detectionId/review")
  @HttpCode(204)
  reviewAuthSecurity(
    @CurrentUser() actor: JwtPayload,
    @Param() params: Record<string, string>,
    @Body() body: unknown,
  ) {
    const id = adminDetectionIdParamSchema.safeParse({ detectionId: params.detectionId });
    if (!id.success) {
      throw new BadRequestException("Invalid detection id");
    }
    const request = adminDetectionReviewRequestSchema.safeParse(body);
    if (!request.success) {
      throw new BadRequestException("A reason of 1 to 500 characters is required");
    }
    return this.identityService.reviewAuthSecurityDetection(
      actor.sub,
      id.data.detectionId,
      request.data.reason,
    );
  }
}
