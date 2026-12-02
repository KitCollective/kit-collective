-- 0070_moderation_report_status
-- A report is open until Staff closes it as actioned or dismissed, with who, when and a note.
-- Every report filed before this reads as open. Who closed it is an id without a foreign key, as
-- in the Staff audit log, so deleting a Staff account does not rewrite the queue.
-- Safe to run again.
-- Down: DROP INDEX "moderation_report_status_created_idx"; ALTER TABLE "moderation_report" DROP
-- CONSTRAINT "moderation_report_closed_check", DROP COLUMN "note", DROP COLUMN "closed_at", DROP
-- COLUMN "closed_by", DROP COLUMN "status"; DROP TYPE "report_status";

DO $$ BEGIN
  CREATE TYPE "report_status" AS ENUM ('open', 'actioned', 'dismissed');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint
ALTER TABLE "moderation_report" ADD COLUMN IF NOT EXISTS "status" "report_status" DEFAULT 'open' NOT NULL;--> statement-breakpoint
ALTER TABLE "moderation_report" ADD COLUMN IF NOT EXISTS "closed_by" uuid;--> statement-breakpoint
ALTER TABLE "moderation_report" ADD COLUMN IF NOT EXISTS "closed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "moderation_report" ADD COLUMN IF NOT EXISTS "note" text;--> statement-breakpoint
ALTER TABLE "moderation_report" DROP CONSTRAINT IF EXISTS "moderation_report_closed_check";--> statement-breakpoint
ALTER TABLE "moderation_report" ADD CONSTRAINT "moderation_report_closed_check" CHECK (
  ("status" = 'open' AND "closed_by" IS NULL AND "closed_at" IS NULL AND "note" IS NULL)
  OR ("status" <> 'open' AND "closed_by" IS NOT NULL AND "closed_at" IS NOT NULL AND "note" IS NOT NULL)
);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "moderation_report_status_created_idx" ON "moderation_report" USING btree ("status", "created_at" DESC);
