import type { JobControlAction } from "@kit/ingest-core";
import {
  Body,
  Controller,
  Get,
  Headers,
  Param,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from "@nestjs/common";
import type { FastifyReply, FastifyRequest } from "fastify";
import { type IdempotentResult, IngestService } from "./ingest.service.js";
import { IngestHmacGuard, signedBody } from "./ingest-hmac.guard.js";

type QueryParams = Record<string, string | undefined>;
const REQUESTED_BY = "ingest-api";

function send(reply: FastifyReply, result: IdempotentResult): unknown {
  reply.status(result.statusCode);
  if (result.replayed) {
    reply.header("Idempotent-Replayed", "true");
  }
  return result.body;
}

/** Admin/machine API for master-data ingest. All calls are HMAC-signed. */
@Controller("ingest")
@UseGuards(IngestHmacGuard)
export class IngestController {
  constructor(private readonly ingest: IngestService) {}

  @Get("clubs")
  clubs(@Query() query: QueryParams) {
    return this.ingest.clubs(query);
  }

  @Get("clubs/:orgId")
  club(@Param("orgId") orgId: string) {
    return this.ingest.club(orgId);
  }

  @Post("jobs")
  async createJob(
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
    @Body() body: unknown,
    @Headers("idempotency-key") key: string | undefined,
  ) {
    const dryRun =
      typeof body === "object" && body !== null && "dryRun" in body && body.dryRun === true;
    const result = await this.ingest.idempotent(
      key,
      "POST /ingest/jobs",
      signedBody(request),
      dryRun ? 200 : 201,
      () => this.ingest.createJob(body, REQUESTED_BY, key?.trim() ?? ""),
    );
    return send(reply, result);
  }

  @Get("jobs")
  jobs(@Query() query: QueryParams) {
    return this.ingest.jobs(query);
  }

  @Get("jobs/:id")
  job(@Param("id") id: string) {
    return this.ingest.job(id);
  }

  @Get("jobs/:id/items")
  jobItems(@Param("id") id: string, @Query() query: QueryParams) {
    return this.ingest.jobItems(id, query);
  }

  @Post("jobs/:id/pause")
  pause(
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
    @Param("id") id: string,
    @Headers("idempotency-key") key: string | undefined,
  ) {
    return this.control(request, reply, id, "pause", key);
  }

  @Post("jobs/:id/resume")
  resume(
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
    @Param("id") id: string,
    @Headers("idempotency-key") key: string | undefined,
  ) {
    return this.control(request, reply, id, "resume", key);
  }

  @Post("jobs/:id/cancel")
  cancel(
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
    @Param("id") id: string,
    @Headers("idempotency-key") key: string | undefined,
  ) {
    return this.control(request, reply, id, "cancel", key);
  }

  @Post("jobs/:id/retry")
  retry(
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
    @Param("id") id: string,
    @Headers("idempotency-key") key: string | undefined,
  ) {
    return this.control(request, reply, id, "retry", key);
  }

  private async control(
    request: FastifyRequest,
    reply: FastifyReply,
    id: string,
    action: JobControlAction,
    key: string | undefined,
  ) {
    const result = await this.ingest.idempotent(
      key,
      `POST /ingest/jobs/${id}/${action}`,
      signedBody(request),
      200,
      () => this.ingest.control(id, action),
    );
    return send(reply, result);
  }

  @Get("issues")
  issues(@Query() query: QueryParams) {
    return this.ingest.issues(query);
  }

  @Post("issues/:id/resolve")
  async resolve(
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
    @Param("id") id: string,
    @Body() body: unknown,
    @Headers("idempotency-key") key: string | undefined,
  ) {
    const result = await this.ingest.idempotent(
      key,
      `POST /ingest/issues/${id}/resolve`,
      signedBody(request),
      200,
      () => this.ingest.resolve(id, body, REQUESTED_BY),
    );
    return send(reply, result);
  }

  @Get("budget")
  budget() {
    return this.ingest.budget();
  }
}
