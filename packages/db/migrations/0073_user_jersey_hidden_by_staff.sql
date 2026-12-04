-- 0073_user_jersey_hidden_by_staff
-- Hidden by Staff (ADR-0074): a reversible state Staff sets on one UserJersey. Other Collectors do
-- not see a hidden jersey wherever they would not see a Private one; the owner does. Separate from
-- the owner's Jersey visibility. The reason is in the Staff audit log. Who hid it is an id without
-- a foreign key, as in the audit log.
-- Safe to run again.
-- Down: ALTER TABLE "user_jersey" DROP CONSTRAINT "user_jersey_hidden_check", DROP COLUMN
-- "hidden_by", DROP COLUMN "hidden_at";

ALTER TABLE "user_jersey" ADD COLUMN IF NOT EXISTS "hidden_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "user_jersey" ADD COLUMN IF NOT EXISTS "hidden_by" uuid;--> statement-breakpoint
ALTER TABLE "user_jersey" DROP CONSTRAINT IF EXISTS "user_jersey_hidden_check";--> statement-breakpoint
ALTER TABLE "user_jersey" ADD CONSTRAINT "user_jersey_hidden_check" CHECK (("hidden_at" IS NULL) = ("hidden_by" IS NULL));
