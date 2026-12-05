-- 0076_auth_detection_review
-- Ticket 49: an Auth security detection carries Sentinel's severity when it gives one, and is open
-- until Staff marks it reviewed. Who reviewed it is an id without a foreign key, as in the Staff
-- audit log; the audit log also keeps the reason.
-- Safe to run again.
-- Down: ALTER TABLE "auth_security_detection" DROP CONSTRAINT "auth_security_detection_reviewed_check",
-- DROP CONSTRAINT "auth_security_detection_severity_check", DROP COLUMN "reviewed_by",
-- DROP COLUMN "reviewed_at", DROP COLUMN "severity";

ALTER TABLE "auth_security_detection" ADD COLUMN IF NOT EXISTS "severity" text;--> statement-breakpoint
ALTER TABLE "auth_security_detection" ADD COLUMN IF NOT EXISTS "reviewed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "auth_security_detection" ADD COLUMN IF NOT EXISTS "reviewed_by" uuid;--> statement-breakpoint
ALTER TABLE "auth_security_detection" DROP CONSTRAINT IF EXISTS "auth_security_detection_severity_check";--> statement-breakpoint
ALTER TABLE "auth_security_detection" ADD CONSTRAINT "auth_security_detection_severity_check" CHECK ("severity" IS NULL OR "severity" IN ('low', 'medium', 'high'));--> statement-breakpoint
ALTER TABLE "auth_security_detection" DROP CONSTRAINT IF EXISTS "auth_security_detection_reviewed_check";--> statement-breakpoint
ALTER TABLE "auth_security_detection" ADD CONSTRAINT "auth_security_detection_reviewed_check" CHECK (("reviewed_at" IS NULL) = ("reviewed_by" IS NULL));
