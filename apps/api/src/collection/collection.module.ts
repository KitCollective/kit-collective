import { Module } from "@nestjs/common";
import { BillingModule } from "../billing/billing.module.js";
import { IdentityModule } from "../identity/identity.module.js";
import { MatchModule } from "../match/match.module.js";
import { ModerationModule } from "../moderation/moderation.module.js";
import { VisionModule } from "../vision/vision.module.js";
import { CollectionController } from "./collection.controller.js";
import { CollectionService, OBJECT_STORE } from "./collection.service.js";
import { CollectionShortcutsService } from "./collection-shortcuts.service.js";
import { PhotoDerivativeQueueService } from "./photo-derivative-queue.service.js";

@Module({
  imports: [IdentityModule, VisionModule, MatchModule, ModerationModule, BillingModule],
  controllers: [CollectionController],
  providers: [
    CollectionService,
    CollectionShortcutsService,
    PhotoDerivativeQueueService,
    {
      provide: OBJECT_STORE,
      useFactory: () => CollectionService.objectStoreFactory(),
    },
  ],
  exports: [OBJECT_STORE, CollectionService],
})
export class CollectionModule {}
