import { InjectQueue } from "@nestjs/bullmq";
import { Injectable, Optional } from "@nestjs/common";
import type { Queue } from "bullmq";
import { VISION_QUEUE_NAME, type VisionJobPayload, VisionService } from "./vision.service.js";
import { VISION_READ_BACKOFF_MS, visionJobAttempts } from "./vision-read-retry.js";

@Injectable()
export class VisionQueueService {
  constructor(
    private readonly visionService: VisionService,
    @Optional() @InjectQueue(VISION_QUEUE_NAME) private readonly queue?: Queue<VisionJobPayload>,
  ) {
    // A batch-fed grouping job starts its stack reads from inside the service.
    visionService.useQueue((payload) => this.enqueue(payload));
  }

  enqueue(payload: VisionJobPayload): void {
    if (this.queue) {
      void this.queue.add("infer", payload, {
        removeOnComplete: true,
        removeOnFail: 100,
        // A stack read that failed for a reason that may pass is tried again (vision-read-retry).
        attempts: visionJobAttempts(payload),
        backoff: { type: "exponential", delay: VISION_READ_BACKOFF_MS },
      });
      return;
    }

    // Without Redis the job runs in this process, with the same tries.
    this.visionService.runInProcess(payload);
  }

  /** Creates the VisionLog row synchronously; inference runs async. Returns job id for Save reconciliation. */
  async enqueueFromSave(userId: string, photoBytes: Uint8Array, draftId?: string): Promise<string> {
    const jobId = await this.visionService.createJob(userId, { draftId });
    this.visionService.enqueueJob(
      {
        jobId,
        userId,
        kind: "identity",
        draftId,
        identityPhotos: [{ bytes: photoBytes }],
      },
      (payload) => this.enqueue(payload),
    );
    return jobId;
  }
}
