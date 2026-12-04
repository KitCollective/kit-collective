import {
  adminIngestJobIdParamSchema,
  adminIngestJobItemQuerySchema,
  adminIngestJobQuerySchema,
  ingestJobControlSchema,
} from "@kit/api-contract";
import {
  BadRequestException,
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
import { IngestService } from "../ingest/ingest.service.js";
import { AdminAuthGuard } from "./admin-auth.guard.js";

/**
 * The FKA ingest as Staff sees it in Admin (Milestone 4). Ingest owns the jobs; this checks input
 * and calls the same service the signed `/v1/ingest` API calls.
 */
@Controller("admin/ingest")
@UseGuards(AdminAuthGuard)
export class AdminIngestController {
  constructor(private readonly ingest: IngestService) {}

  @Get("jobs")
  jobs(@Query() query: Record<string, string | string[] | undefined>) {
    const parsed = adminIngestJobQuerySchema.safeParse(query);
    if (!parsed.success) {
      throw new BadRequestException("Invalid ingest jobs query");
    }
    return this.ingest.adminJobs(parsed.data);
  }

  @Get("budget")
  budget() {
    return this.ingest.adminBudget();
  }

  @Get("jobs/:id")
  job(@Param() params: Record<string, string>) {
    return this.ingest.adminJob(jobIdOf(params));
  }

  @Get("jobs/:id/items")
  items(
    @Param() params: Record<string, string>,
    @Query() query: Record<string, string | string[] | undefined>,
  ) {
    const parsed = adminIngestJobItemQuerySchema.safeParse(query);
    if (!parsed.success) {
      throw new BadRequestException("Invalid job items query");
    }
    return this.ingest.adminJobItems(jobIdOf(params), parsed.data);
  }

  @Post("jobs/:id/:control")
  @HttpCode(200)
  control(@CurrentUser() actor: JwtPayload, @Param() params: Record<string, string>) {
    const control = ingestJobControlSchema.safeParse(params.control);
    if (!control.success) {
      throw new BadRequestException("Unknown job control");
    }
    return this.ingest.adminControl(actor.sub, jobIdOf(params), control.data);
  }
}

function jobIdOf(params: Record<string, string>): string {
  const parsed = adminIngestJobIdParamSchema.safeParse({ id: params.id });
  if (!parsed.success) {
    throw new BadRequestException("Invalid job id");
  }
  return parsed.data.id;
}
