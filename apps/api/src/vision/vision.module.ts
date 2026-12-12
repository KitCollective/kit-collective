import type { Db } from "@kit/db";
import { Module } from "@nestjs/common";
import { BillingModule } from "../billing/billing.module.js";
import { createMemoryObjectStore } from "../collection/object-store.js";
import { createR2ObjectStore } from "../collection/r2-object-store.js";
import { DB } from "../db/db.module.js";
import { IdentityModule } from "../identity/identity.module.js";
import { AnonymousVisionUserService } from "./anonymous-vision-user.service.js";
import { createVisionAdapter } from "./create-vision.adapter.js";
import { UnsignedVisionThrottleService } from "./unsigned-vision-throttle.service.js";
import { VISION_ADAPTER } from "./vision.adapter.js";
import { VisionController } from "./vision.controller.js";
import { VISION_PHOTO_STORE, VisionService } from "./vision.service.js";
import { VisionQueueService } from "./vision-queue.service.js";

function hasR2Config(): boolean {
  return Boolean(
    process.env.R2_ENDPOINT &&
      process.env.R2_BUCKET &&
      process.env.R2_ACCESS_KEY_ID &&
      process.env.R2_SECRET_ACCESS_KEY,
  );
}

@Module({
  imports: [IdentityModule, BillingModule],
  controllers: [VisionController],
  providers: [
    VisionService,
    VisionQueueService,
    AnonymousVisionUserService,
    UnsignedVisionThrottleService,
    {
      // Photos of a queued Vision job until it has run: R2, never S3. Without R2 (local runs and
      // tests) they stay in this process, and a restart loses the photos of a waiting job.
      provide: VISION_PHOTO_STORE,
      useFactory: () => (hasR2Config() ? createR2ObjectStore() : createMemoryObjectStore()),
    },
    {
      provide: VISION_ADAPTER,
      useFactory: (db: Db) => createVisionAdapter(db),
      inject: [DB],
    },
  ],
  exports: [VisionService, VisionQueueService, VISION_ADAPTER],
})
export class VisionModule {}
