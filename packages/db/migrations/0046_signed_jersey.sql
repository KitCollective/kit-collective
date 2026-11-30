-- 0046_signed_jersey
-- UserJersey can be marked signed, and a photo can be a close-up of the signature,
-- the neck label or the badge. The story uses the existing "user_jersey"."notes".
-- Safe to run again.
-- Down: ALTER TABLE "user_jersey" DROP COLUMN IF EXISTS "signed";
--   Postgres cannot drop an enum value; the three photo roles stay unused.

ALTER TABLE "user_jersey" ADD COLUMN IF NOT EXISTS "signed" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TYPE "photo_role" ADD VALUE IF NOT EXISTS 'signature';--> statement-breakpoint
ALTER TYPE "photo_role" ADD VALUE IF NOT EXISTS 'neck_label';--> statement-breakpoint
ALTER TYPE "photo_role" ADD VALUE IF NOT EXISTS 'badge';
