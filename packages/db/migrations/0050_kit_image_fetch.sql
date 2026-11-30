-- Kit images are fetched and stored in our own R2 (ADR-0072, the ingest.image step).
-- Additive and safe to run again. kit_image already had object_key, sha256, content_type, byte_size.
-- Key in R2: kits/fka/{fka_kit_id}/{sha256}.{ext}
--
-- Down:
--   DROP INDEX IF EXISTS "kit_image_pending_idx";
--   ALTER TABLE "kit_image" DROP COLUMN IF EXISTS "fetched_at", DROP COLUMN IF EXISTS "width",
--     DROP COLUMN IF EXISTS "height", DROP COLUMN IF EXISTS "fetch_attempts",
--     DROP COLUMN IF EXISTS "last_attempt_at", DROP COLUMN IF EXISTS "last_fetch_error";
--   (the stage check on ingest_issue can stay, it is only wider.)

ALTER TABLE "kit_image" ADD COLUMN IF NOT EXISTS "fetched_at" timestamp with time zone;
--> statement-breakpoint
ALTER TABLE "kit_image" ADD COLUMN IF NOT EXISTS "width" integer;
--> statement-breakpoint
ALTER TABLE "kit_image" ADD COLUMN IF NOT EXISTS "height" integer;
--> statement-breakpoint
ALTER TABLE "kit_image" ADD COLUMN IF NOT EXISTS "fetch_attempts" smallint DEFAULT 0 NOT NULL;
--> statement-breakpoint
ALTER TABLE "kit_image" ADD COLUMN IF NOT EXISTS "last_attempt_at" timestamp with time zone;
--> statement-breakpoint
ALTER TABLE "kit_image" ADD COLUMN IF NOT EXISTS "last_fetch_error" text;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "kit_image_pending_idx" ON "kit_image" ("fetch_attempts", "created_at") WHERE "object_key" IS NULL;
--> statement-breakpoint
ALTER TABLE "ingest_issue" DROP CONSTRAINT IF EXISTS "ingest_issue_stage_check";
--> statement-breakpoint
ALTER TABLE "ingest_issue" ADD CONSTRAINT "ingest_issue_stage_check"
  CHECK ("stage" IN ('import', 'legacy_migration', 'fetch', 'parse', 'validate', 'promote', 'image'));
