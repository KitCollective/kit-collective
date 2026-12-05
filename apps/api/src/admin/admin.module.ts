import { Module } from "@nestjs/common";
import { AuditModule } from "../audit/audit.module.js";
import { BillingModule } from "../billing/billing.module.js";
import { CollectionModule } from "../collection/collection.module.js";
import { IdentityModule } from "../identity/identity.module.js";
import { IngestModule } from "../ingest/ingest.module.js";
import { ModerationModule } from "../moderation/moderation.module.js";
import { AdminAuditController } from "./admin-audit.controller.js";
import { AdminAuthController } from "./admin-auth.controller.js";
import { AdminAuthGuard } from "./admin-auth.guard.js";
import { AdminBillingController } from "./admin-billing.controller.js";
import { AdminCatalogController } from "./admin-catalog.controller.js";
import { ADMIN_OBJECT_STORE, AdminCatalogService } from "./admin-catalog.service.js";
import { AdminCatalogAliasesController } from "./admin-catalog-aliases.controller.js";
import { AdminCatalogAliasesService } from "./admin-catalog-aliases.service.js";
import { AdminCollectionController } from "./admin-collection.controller.js";
import { AdminCollectionService } from "./admin-collection.service.js";
import { AdminConversationsController } from "./admin-conversations.controller.js";
import { AdminFindController } from "./admin-find.controller.js";
import { AdminFindService } from "./admin-find.service.js";
import { AdminIngestController } from "./admin-ingest.controller.js";
import { AdminReportDrillService } from "./admin-report-drill.service.js";
import { AdminReportsController } from "./admin-reports.controller.js";
import { AdminVisionController } from "./admin-vision.controller.js";
import { AdminVisionService } from "./admin-vision.service.js";
import { createHttpFkListingIngestClient, FK_LISTING_INGEST } from "./fk-listing-ingest.js";
import {
  DEFAULT_KIT_FETCH_HEARTBEAT_MS,
  KIT_FETCH_HEARTBEAT_MS,
  KitFetchRunService,
} from "./kit-fetch-run.service.js";

@Module({
  imports: [
    IdentityModule,
    CollectionModule,
    BillingModule,
    AuditModule,
    ModerationModule,
    IngestModule,
  ],
  controllers: [
    AdminCatalogController,
    AdminCollectionController,
    AdminVisionController,
    AdminCatalogAliasesController,
    AdminBillingController,
    AdminAuthController,
    AdminAuditController,
    AdminReportsController,
    AdminIngestController,
    AdminConversationsController,
    AdminFindController,
  ],
  providers: [
    AdminCatalogService,
    AdminCollectionService,
    AdminFindService,
    AdminReportDrillService,
    AdminVisionService,
    AdminCatalogAliasesService,
    AdminAuthGuard,
    KitFetchRunService,
    { provide: KIT_FETCH_HEARTBEAT_MS, useValue: DEFAULT_KIT_FETCH_HEARTBEAT_MS },
    {
      provide: ADMIN_OBJECT_STORE,
      useFactory: () => AdminCatalogService.objectStoreFactory(),
    },
    {
      provide: FK_LISTING_INGEST,
      useFactory: () => createHttpFkListingIngestClient(),
    },
  ],
})
export class AdminModule {}
