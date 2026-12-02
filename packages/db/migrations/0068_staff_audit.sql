-- 0068_staff_audit
-- The Staff audit log: one row per Staff action. Who (actor), what (action), on what (target),
-- the changed fields before and after, why, and when. Actor and target carry no foreign key, so
-- deleting a User leaves the trail as it was. The table is append-only: a trigger refuses
-- UPDATE and DELETE for every role, the API's included.
-- Safe to run again: every statement is guarded.
-- Down:
--   DROP TABLE IF EXISTS "staff_audit";
--   DROP FUNCTION IF EXISTS "staff_audit_append_only"();

CREATE TABLE IF NOT EXISTS "staff_audit" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
  "actor_id" uuid NOT NULL,
  "action" text NOT NULL,
  "target_type" text NOT NULL,
  "target_id" uuid,
  "before" jsonb,
  "after" jsonb,
  "reason" text
);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "staff_audit_at_idx" ON "staff_audit" ("at", "id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "staff_audit_actor_idx" ON "staff_audit" ("actor_id", "at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "staff_audit_target_idx" ON "staff_audit" ("target_type", "target_id", "at");--> statement-breakpoint
CREATE OR REPLACE FUNCTION "staff_audit_append_only"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'staff_audit is append-only: % is refused', TG_OP;
END $$;--> statement-breakpoint
DROP TRIGGER IF EXISTS "staff_audit_append_only" ON "staff_audit";--> statement-breakpoint
CREATE TRIGGER "staff_audit_append_only"
  BEFORE UPDATE OR DELETE ON "staff_audit"
  FOR EACH ROW EXECUTE FUNCTION "staff_audit_append_only"();
