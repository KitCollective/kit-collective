import { adminPageQuerySchema } from "@kit/api-contract";
import {
  BadRequestException,
  Controller,
  Get,
  HttpCode,
  Post,
  Query,
  UseGuards,
} from "@nestjs/common";
import { IdentityService } from "../identity/identity.service.js";
import { AdminAuthGuard } from "./admin-auth.guard.js";

type PageQuery = Record<string, string | string[] | undefined>;

function parsePage(query: PageQuery) {
  const parsed = adminPageQuerySchema.safeParse({ limit: query.limit, offset: query.offset });
  if (!parsed.success) {
    throw new BadRequestException("Invalid auth query");
  }
  return parsed.data;
}

@Controller("admin/auth")
@UseGuards(AdminAuthGuard)
export class AdminAuthController {
  constructor(private readonly identityService: IdentityService) {}

  @Get("events")
  listAuthEvents(@Query() query: PageQuery) {
    return this.identityService.listAllAuthEvents(parsePage(query));
  }

  @Get("security")
  listAuthSecurity(@Query() query: PageQuery) {
    return this.identityService.listAuthSecurityDetections(parsePage(query));
  }

  @Post("security/refresh")
  @HttpCode(204)
  refreshAuthSecurity() {
    return this.identityService.refreshAuthSecurityDetections();
  }
}
