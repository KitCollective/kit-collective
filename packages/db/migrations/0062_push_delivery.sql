-- 0062_push_delivery
-- Push: the devices a Collector can be reached on, whether a finished Vision result has been read
-- by their app, and which capture sessions have already had their "sorting is done" push.
-- Safe to run again: every statement is guarded.
-- Down:
--   DROP TABLE IF EXISTS "push_device";
--   DROP TABLE IF EXISTS "sorting_notice";
--   ALTER TABLE "vision_log" DROP COLUMN IF EXISTS "result_read_at";

CREATE TABLE IF NOT EXISTS "push_device" (
  "token" text PRIMARY KEY NOT NULL,
  "user_id" uuid NOT NULL,
  "platform" text NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "push_device_platform_check" CHECK ("platform" IN ('ios', 'android'))
);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "push_device_user_id_idx" ON "push_device" ("user_id");--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "sorting_notice" (
  "user_id" uuid NOT NULL,
  "session_id" uuid NOT NULL,
  "sent_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "sorting_notice_user_id_session_id_pk" PRIMARY KEY ("user_id", "session_id")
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
  ALTER TABLE "sorting_notice"
    ADD CONSTRAINT "sorting_notice_user_id_user_id_fk"
    FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;
