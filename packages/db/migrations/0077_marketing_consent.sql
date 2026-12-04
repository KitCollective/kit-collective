-- 0077_marketing_consent
-- Waitlist signup with newsletter consent. A waitlist row keeps the consent text version it was
-- made under; null means the launch-only promise. The Consent ledger holds every consent event per
-- address. It carries no foreign key, so deleting the waitlist row or a User keeps the proof, and
-- it stores no IP address and no user agent. The ledger is insert only: a trigger refuses UPDATE,
-- DELETE and TRUNCATE, so the API cannot rewrite it.
-- Safe to run again: every statement is guarded.
-- Down:
--   DROP TABLE IF EXISTS "marketing_consent_event";
--   DROP FUNCTION IF EXISTS "marketing_consent_event_insert_only"();
--   ALTER TABLE "waitlist_signup" DROP COLUMN IF EXISTS "consent_text_version";

ALTER TABLE "waitlist_signup" ADD COLUMN IF NOT EXISTS "consent_text_version" text;--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "marketing_consent_event" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "occurred_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
  "email" text NOT NULL,
  "user_id" uuid,
  "purpose" text NOT NULL,
  "channel" text NOT NULL,
  "event" text NOT NULL,
  "request_id" uuid NOT NULL,
  "surface" text NOT NULL,
  "text_version" text
);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "marketing_consent_event_subject_idx" ON "marketing_consent_event" ("email", "purpose", "occurred_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "marketing_consent_event_request_idx" ON "marketing_consent_event" ("request_id");--> statement-breakpoint
CREATE OR REPLACE FUNCTION "marketing_consent_event_insert_only"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'marketing_consent_event is insert only: % is refused', TG_OP;
END $$;--> statement-breakpoint
DROP TRIGGER IF EXISTS "marketing_consent_event_insert_only" ON "marketing_consent_event";--> statement-breakpoint
CREATE TRIGGER "marketing_consent_event_insert_only"
  BEFORE UPDATE OR DELETE ON "marketing_consent_event"
  FOR EACH ROW EXECUTE FUNCTION "marketing_consent_event_insert_only"();--> statement-breakpoint
DROP TRIGGER IF EXISTS "marketing_consent_event_no_truncate" ON "marketing_consent_event";--> statement-breakpoint
CREATE TRIGGER "marketing_consent_event_no_truncate"
  BEFORE TRUNCATE ON "marketing_consent_event"
  FOR EACH STATEMENT EXECUTE FUNCTION "marketing_consent_event_insert_only"();
