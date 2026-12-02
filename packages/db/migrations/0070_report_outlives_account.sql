-- 0070_report_outlives_account
-- A report stays for Staff when the Collector who filed it, or the one it is about, deletes their
-- account. The two ids stay; there is no account behind them any more, as in the Staff audit log.
-- Without this, deleting an account that filed or got a report failed.
-- Safe to run again.
-- Down: ALTER TABLE "moderation_report" ADD CONSTRAINT "moderation_report_reporter_id_user_id_fk"
-- FOREIGN KEY ("reporter_id") REFERENCES "public"."user"("id"); the same for "peer_id". Fails while
-- a report names a deleted account.

ALTER TABLE "moderation_report" DROP CONSTRAINT IF EXISTS "moderation_report_reporter_id_user_id_fk";--> statement-breakpoint
ALTER TABLE "moderation_report" DROP CONSTRAINT IF EXISTS "moderation_report_peer_id_user_id_fk";
