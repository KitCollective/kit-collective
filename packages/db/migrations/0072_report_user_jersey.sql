-- 0072_report_user_jersey
-- A report filed from another Collector's jersey names that jersey, so Staff looks at the right
-- copy. The id has no foreign key: a Take-down or an owner's delete removes the jersey and the
-- report stays, reading the jersey as removed.
-- Safe to run again.
-- Down: ALTER TABLE "moderation_report" DROP COLUMN "user_jersey_id";

ALTER TABLE "moderation_report" ADD COLUMN IF NOT EXISTS "user_jersey_id" uuid;
