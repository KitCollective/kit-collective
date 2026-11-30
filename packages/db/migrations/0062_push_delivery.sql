-- 0062_push_delivery
-- Push: the devices a Collector can be reached on, whether a finished Vision result has been read
-- by their app, and which pushes have already gone, so nothing is told twice.
-- Safe to run again: every statement is guarded.
-- Down:
--   DROP TABLE IF EXISTS "push_device";
--   DROP TABLE IF EXISTS "push_notice";
--   ALTER TABLE "vision_log" DROP COLUMN IF EXISTS "result_read_at";

CREATE TABLE IF NOT EXISTS "push_device" (
  "token" text PRIMARY KEY NOT NULL,
  "user_id" uuid NOT NULL,
  "platform" text NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "push_device_platform_check" CHECK ("platform" IN ('ios', 'android'))
);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "push_device_user_id_idx" ON "push_device" ("user_id");--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "push_notice" (
  "user_id" uuid NOT NULL,
  "dedupe_key" text NOT NULL,
  "sent_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "push_notice_user_id_dedupe_key_pk" PRIMARY KEY ("user_id", "dedupe_key")
);--> statement-breakpoint
ALTER TABLE "vision_log" ADD COLUMN IF NOT EXISTS "result_read_at" timestamp with time zone;--> statement-breakpoint
DO $$
BEGIN
  ALTER TABLE "push_device"
    ADD CONSTRAINT "push_device_user_id_user_id_fk"
    FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint
DO $$
BEGIN
  ALTER TABLE "push_notice"
    ADD CONSTRAINT "push_notice_user_id_user_id_fk"
    FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;
