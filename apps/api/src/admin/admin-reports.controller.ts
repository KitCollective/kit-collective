import {
  adminReportCloseRequestSchema,
  adminReportIdParamSchema,
  adminReportQuerySchema,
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
import { ModerationService } from "../moderation/moderation.service.js";
import { AdminAuthGuard } from "./admin-auth.guard.js";
import { AdminCollectionService } from "./admin-collection.service.js";
import { AdminReportDrillService } from "./admin-report-drill.service.js";

function listOf(value: string | string[] | undefined): string[] {
  return value === undefined ? [] : Array.isArray(value) ? value : [value];
}

/** The report queue. Moderation owns the rows; this only checks input and calls it. */
@Controller("admin/reports")
@UseGuards(AdminAuthGuard)
export class AdminReportsController {
  constructor(
    private readonly moderation: ModerationService,
    private readonly drill: AdminReportDrillService,
    private readonly collection: AdminCollectionService,
  ) {}

  @Get()
  async list(@Query() query: Record<string, string | string[] | undefined>) {
    // A filter may be repeated: `from=profile&from=jersey`.
    const parsed = adminReportQuerySchema.safeParse({
      ...query,
      reason: listOf(query.reason),
      from: listOf(query.from),
    });
    if (!parsed.success) {
      throw new BadRequestException("Invalid reports query");
    }
    const list = await this.moderation.listReports(parsed.data);
    return { ...list, rows: await this.collection.nameReportJerseys(list.rows) };
  }

  @Get(":id")
  read(@Param() params: Record<string, string>) {
    const id = adminReportIdParamSchema.safeParse({ id: params.id });
    if (!id.success) {
      throw new BadRequestException("Invalid report id");
    }
    return this.drill.read(id.data.id);
  }

  @Post(":id/close")
  @HttpCode(200)
  async close(
    @CurrentUser() actor: JwtPayload,
    @Param() params: Record<string, string>,
    @Body() body: unknown,
  ) {
    const id = adminReportIdParamSchema.safeParse({ id: params.id });
    if (!id.success) {
      throw new BadRequestException("Invalid report id");
    }
    const parsed = adminReportCloseRequestSchema.safeParse(body ?? {});
    if (!parsed.success) {
      throw new BadRequestException(
        "Choose actioned or dismissed, and write a note of up to 500 characters.",
      );
    }
    const closed = await this.moderation.closeReport(actor.sub, id.data.id, parsed.data);
    const [named] = await this.collection.nameReportJerseys([closed]);
    return named ?? closed;
  }
}
