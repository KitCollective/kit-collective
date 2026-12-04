import {
  adminIngestCoverageQuerySchema,
  adminIngestIssueIdParamSchema,
  adminIngestIssueQuerySchema,
  adminIngestIssueResolveRequestSchema,
  adminIngestJobIdParamSchema,
  adminIngestJobItemQuerySchema,
  adminIngestJobQuerySchema,
  adminIngestMappingQuerySchema,
  adminIngestMappingSaveRequestSchema,
  adminIngestMappingTargetQuerySchema,
  adminIngestOrganizationIdParamSchema,
  adminIngestOrganizationQuerySchema,
  adminIngestStartRequestSchema,
  ingestJobControlSchema,
} from "@kit/api-contract";
import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  Put,
  Query,
  Res,
  UseGuards,
} from "@nestjs/common";
import type { FastifyReply } from "fastify";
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

  @Get("mappings")
  mappings(@Query() query: Record<string, string | string[] | undefined>) {
    const parsed = adminIngestMappingQuerySchema.safeParse(query);
    if (!parsed.success) {
      throw new BadRequestException("Invalid mappings query");
    }
    return this.ingest.adminMappings(parsed.data);
  }

  @Get("mapping-targets")
  mappingTargets(@Query() query: Record<string, string | string[] | undefined>) {
    const parsed = adminIngestMappingTargetQuerySchema.safeParse(query);
    if (!parsed.success) {
      throw new BadRequestException("Search for a competition or manufacturer by name");
    }
    return this.ingest.adminMappingTargets(parsed.data.kind, parsed.data.q);
  }

  @Put("mappings")
  @HttpCode(200)
  saveMapping(@CurrentUser() actor: JwtPayload, @Body() body: unknown) {
    const parsed = adminIngestMappingSaveRequestSchema.safeParse(body ?? {});
    if (!parsed.success) {
      throw new BadRequestException(
        "Give the value's kind and key, and a competition or manufacturer to map it to, or dropped.",
      );
    }
    return this.ingest.adminSaveMapping(actor.sub, parsed.data);
  }

  @Get("coverage")
  coverage(@Query() query: Record<string, string | string[] | undefined>) {
    const parsed = adminIngestCoverageQuerySchema.safeParse(query);
    if (!parsed.success) {
      throw new BadRequestException("Invalid coverage query");
    }
    return this.ingest.adminCoverage(parsed.data);
  }

  @Get("coverage/:id")
  coverageDrill(@Param() params: Record<string, string>) {
    const id = adminIngestOrganizationIdParamSchema.safeParse({ id: params.id });
    if (!id.success) {
      throw new BadRequestException("Invalid club or national team id");
    }
    return this.ingest.adminCoverageDrill(id.data.id);
  }

  @Get("issues")
  issues(@Query() query: Record<string, string | string[] | undefined>) {
    const parsed = adminIngestIssueQuerySchema.safeParse(query);
    if (!parsed.success) {
      throw new BadRequestException("Invalid ingest issues query");
    }
    return this.ingest.adminIssues(parsed.data);
  }

  @Post("issues/:id/resolve")
  @HttpCode(204)
  async resolveIssue(
    @CurrentUser() actor: JwtPayload,
    @Param() params: Record<string, string>,
    @Body() body: unknown,
  ) {
    const id = adminIngestIssueIdParamSchema.safeParse({ id: params.id });
    if (!id.success) {
      throw new BadRequestException("Invalid issue id");
    }
    const parsed = adminIngestIssueResolveRequestSchema.safeParse(body ?? {});
    if (!parsed.success) {
      throw new BadRequestException("Write a resolution of up to 500 characters.");
    }
    await this.ingest.adminResolveIssue(actor.sub, id.data.id, parsed.data);
  }

  @Get("organizations")
  organizations(@Query() query: Record<string, string | string[] | undefined>) {
    const parsed = adminIngestOrganizationQuerySchema.safeParse(query);
    if (!parsed.success) {
      throw new BadRequestException("Search for a club or national team by name");
    }
    return this.ingest.adminOrganizations(parsed.data.q);
  }

  /** A dry run answers what the job would take (200); a start answers the new job (201). */
  @Post("jobs")
  async start(
    @CurrentUser() actor: JwtPayload,
    @Body() body: unknown,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const parsed = adminIngestStartRequestSchema.safeParse(body ?? {});
    if (!parsed.success) {
      throw new BadRequestException(
        "Pick clubs or national teams, or a season range, and a positive credit cap if any.",
      );
    }
    if (parsed.data.dryRun) {
      reply.status(200);
      return this.ingest.adminPreviewStart(parsed.data);
    }
    reply.status(201);
    return this.ingest.adminStart(actor.sub, parsed.data);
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
