-- 0074_user_suspended
-- Suspended (ADR-0074): a reversible state Staff sets on a User, with a reason. A suspended User
-- cannot sign in and has no Auth session. Who suspended them is an id without a foreign key, as in
-- the Staff audit log; the audit log also keeps the reason.
-- Safe to run again.
-- Down: ALTER TABLE "user" DROP CONSTRAINT "user_suspended_check", DROP COLUMN "suspended_reason",
-- DROP COLUMN "suspended_by", DROP COLUMN "suspended_at";

ALTER TABLE "user" ADD COLUMN IF NOT EXISTS "suspended_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN IF NOT EXISTS "suspended_by" uuid;--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN IF NOT EXISTS "suspended_reason" text;--> statement-breakpoint
ALTER TABLE "user" DROP CONSTRAINT IF EXISTS "user_suspended_check";--> statement-breakpoint
ALTER TABLE "user" ADD CONSTRAINT "user_suspended_check" CHECK (("suspended_at" IS NULL) = ("suspended_by" IS NULL) AND ("suspended_at" IS NULL) = ("suspended_reason" IS NULL));
