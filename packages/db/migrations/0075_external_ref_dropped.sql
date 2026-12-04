-- 0075_external_ref_dropped
-- A source value Staff decided means nothing in master data (a training kit's competition, say) is
-- a mapping marked dropped, not a list of its own (ticket 39, decided 2026-12-04). A dropped
-- mapping has no internal id; every other mapping has one.
-- Safe to run again.
-- Down: DELETE FROM "external_ref" WHERE "dropped"; ALTER TABLE "external_ref"
-- DROP CONSTRAINT "external_ref_dropped_check", DROP COLUMN "dropped", ALTER COLUMN "internal_id" SET NOT NULL;

ALTER TABLE "external_ref" ADD COLUMN IF NOT EXISTS "dropped" boolean NOT NULL DEFAULT false;--> statement-breakpoint
ALTER TABLE "external_ref" ALTER COLUMN "internal_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "external_ref" DROP CONSTRAINT IF EXISTS "external_ref_dropped_check";--> statement-breakpoint
ALTER TABLE "external_ref" ADD CONSTRAINT "external_ref_dropped_check" CHECK ("dropped" = ("internal_id" IS NULL));
