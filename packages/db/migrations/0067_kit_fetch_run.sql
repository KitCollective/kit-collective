-- 0067_kit_fetch_run
-- One Fetch kits in Admin: the listing ingest of one club and season, started by Staff and worked
-- off in the background. At most one runs per club and season. A run whose heartbeat stops was
-- left behind by a restart and counts as failed.
-- Safe to run again: every statement is guarded.
-- Down:
--   DROP TABLE IF EXISTS "kit_fetch_run";

CREATE TABLE IF NOT EXISTS "kit_fetch_run" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "club_id" uuid NOT NULL,
  "season_id" uuid NOT NULL,
  "state" text DEFAULT 'running' NOT NULL,
  "kits_upserted" integer,
  "photos_written" integer,
  "error" text,
  "started_at" timestamp with time zone DEFAULT now() NOT NULL,
  "heartbeat_at" timestamp with time zone DEFAULT now() NOT NULL,
  "finished_at" timestamp with time zone,
  CONSTRAINT "kit_fetch_run_state_check" CHECK (
    ("state" = 'running' AND "finished_at" IS NULL)
    OR ("state" = 'succeeded' AND "finished_at" IS NOT NULL
      AND "kits_upserted" IS NOT NULL AND "photos_written" IS NOT NULL)
    OR ("state" = 'failed' AND "finished_at" IS NOT NULL AND "error" IS NOT NULL)
  )
);--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "kit_fetch_run_one_running"
  ON "kit_fetch_run" ("club_id", "season_id") WHERE state = 'running';--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "kit_fetch_run_club_season_idx"
  ON "kit_fetch_run" ("club_id", "season_id", "started_at");--> statement-breakpoint
DO $$
BEGIN
  ALTER TABLE "kit_fetch_run"
    ADD CONSTRAINT "kit_fetch_run_club_id_club_id_fk"
    FOREIGN KEY ("club_id") REFERENCES "public"."club"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint
DO $$
BEGIN
  ALTER TABLE "kit_fetch_run"
    ADD CONSTRAINT "kit_fetch_run_season_id_season_id_fk"
    FOREIGN KEY ("season_id") REFERENCES "public"."season"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;
