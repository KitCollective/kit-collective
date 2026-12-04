import type { Db } from "@kit/db";
import { BullModule } from "@nestjs/bullmq";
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
import { VisionProcessor } from "./vision.processor.js";
import { VISION_PHOTO_STORE, VISION_QUEUE_NAME, VisionService } from "./vision.service.js";
import { VisionQueueService } from "./vision-queue.service.js";

function hasRedisConfig(): boolean {
  return Boolean(process.env.REDIS_URL);
}

const bullImports = hasRedisConfig()
  ? [
      BullModule.forRoot({
        connection: { url: process.env.REDIS_URL },
      }),
      BullModule.registerQueue({ name: VISION_QUEUE_NAME }),
    ]
  : [];

function hasR2Config(): boolean {
  return Boolean(
    process.env.R2_ENDPOINT &&
      process.env.R2_BUCKET &&
      process.env.R2_ACCESS_KEY_ID &&
      process.env.R2_SECRET_ACCESS_KEY,
  );
}

const bullProviders = hasRedisConfig() ? [VisionProcessor] : [];

@Module({
  imports: [...bullImports, IdentityModule, BillingModule],
  controllers: [VisionController],
  providers: [
    VisionService,
    VisionQueueService,
    AnonymousVisionUserService,
    UnsignedVisionThrottleService,
    ...bullProviders,
    {
      // Photos of a grouping job fed in batches, between upload and grouping: R2, never S3.
      // Without R2 (local runs and tests) they stay in this process.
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
