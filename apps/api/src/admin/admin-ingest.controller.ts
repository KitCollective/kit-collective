import { adminIngestJobQuerySchema } from "@kit/api-contract";
import { BadRequestException, Controller, Get, Query, UseGuards } from "@nestjs/common";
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
}
