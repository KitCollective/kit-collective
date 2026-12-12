-- 0079_vision_log_queue
-- Vision jobs are queued on vision_log itself (ADR-0093): a worker claims a pending row with
-- FOR UPDATE SKIP LOCKED and holds it for a lease. `payload` holds photo-store keys and ids, never
-- photo bytes. `last_error` is a short code, never photo data or model text. A job that fails its
-- last try is `failed` with a code; there is no separate dead status.
-- Existing pending rows get no `next_run_at`: their work was in Redis or in a process and cannot
-- run again, so the sweeper closes them as `failed` (`stale`) once they pass its limit.
-- Additive only. Safe to run again: every statement is guarded.
-- Down:
--   DROP INDEX IF EXISTS "vision_log_queue_idx";
--   ALTER TABLE "vision_log" DROP COLUMN IF EXISTS "payload", DROP COLUMN IF EXISTS "last_error",
--     DROP COLUMN IF EXISTS "locked_until", DROP COLUMN IF EXISTS "next_run_at",
--     DROP COLUMN IF EXISTS "attempts";

ALTER TABLE "vision_log" ADD COLUMN IF NOT EXISTS "attempts" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "vision_log" ADD COLUMN IF NOT EXISTS "next_run_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "vision_log" ADD COLUMN IF NOT EXISTS "locked_until" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "vision_log" ADD COLUMN IF NOT EXISTS "last_error" text;--> statement-breakpoint
ALTER TABLE "vision_log" ADD COLUMN IF NOT EXISTS "payload" jsonb;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "vision_log_queue_idx" ON "vision_log" ("next_run_at", "locked_until") WHERE "status" = 'pending';
