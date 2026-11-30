import { Module } from "@nestjs/common";
import { AdminModule } from "./admin/admin.module.js";
import { BillingModule } from "./billing/billing.module.js";
import { CatalogModule } from "./catalog/catalog.module.js";
import { CollectionModule } from "./collection/collection.module.js";
import { DbModule } from "./db/db.module.js";
import { E2eModule } from "./e2e/e2e.module.js";
import { HealthModule } from "./health/health.module.js";
import { IdentityModule } from "./identity/identity.module.js";
import { IngestModule } from "./ingest/ingest.module.js";
import { ModerationModule } from "./moderation/moderation.module.js";
import { NotifyModule } from "./notify/notify.module.js";
import { VisionModule } from "./vision/vision.module.js";
import { WaitlistModule } from "./waitlist/waitlist.module.js";
import { WishlistModule } from "./wishlist/wishlist.module.js";

@Module({
  imports: [
    DbModule,
    CatalogModule,
    HealthModule,
    IdentityModule,
    NotifyModule,
    BillingModule,
    VisionModule,
    CollectionModule,
    WishlistModule,
    WaitlistModule,
    ModerationModule,
    AdminModule,
    IngestModule,
    E2eModule,
  ],
})
export class AppModule {}
