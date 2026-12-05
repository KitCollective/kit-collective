import { Processor, WorkerHost } from "@nestjs/bullmq";
import { Injectable } from "@nestjs/common";
import type { Job } from "bullmq";
import { VISION_QUEUE_NAME, type VisionJobPayload, VisionService } from "./vision.service.js";

export const VISION_WORKER_CONCURRENCY = 8;

@Injectable()
@Processor(VISION_QUEUE_NAME, { concurrency: VISION_WORKER_CONCURRENCY })
export class VisionProcessor extends WorkerHost {
  constructor(private readonly visionService: VisionService) {
    super();
  }

  /** A `VisionTransientError` thrown here makes BullMQ try the job again after its backoff. */
  async process(job: Job<VisionJobPayload>): Promise<void> {
    await this.visionService.processJob(job.data, {
      final: job.attemptsMade + 1 >= (job.opts.attempts ?? 1),
    });
  }
}
