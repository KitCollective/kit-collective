import { Module } from "@nestjs/common";
import { DB, type DbToken } from "../db/db.module.js";
import { IngestController } from "./ingest.controller.js";
import { IngestService } from "./ingest.service.js";
import { IngestHmacGuard } from "./ingest-hmac.guard.js";
import { INGEST_POOL, ingestPoolFrom } from "./ingest-pool.js";

/** /v1/ingest — control of FKA ingest (jobs, overview, issue list, budget). The worker runs separately. */
@Module({
  controllers: [IngestController],
  providers: [
    IngestService,
    IngestHmacGuard,
    { provide: INGEST_POOL, inject: [DB], useFactory: (db: DbToken) => ingestPoolFrom(db) },
  ],
  // Admin's ingest routes call the same service as the signed API.
  exports: [IngestService],
})
export class IngestModule {}
