-- 0078_marketing_consent_token
-- The confirmation link of one consent request. Only the SHA-256 of the token is stored; the token
-- itself is in the mail alone. It expires, and the first press marks it used. This table is mutable,
-- unlike the Consent ledger, and a row is not proof of anything: the ledger is.
-- Safe to run again: every statement is guarded.
-- Down:
--   DROP TABLE IF EXISTS "marketing_consent_token";

CREATE TABLE IF NOT EXISTS "marketing_consent_token" (
  "request_id" uuid PRIMARY KEY NOT NULL,
  "token_hash" text NOT NULL,
  "expires_at" timestamp with time zone NOT NULL,
  "used_at" timestamp with time zone
);--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "marketing_consent_token_hash_unique" ON "marketing_consent_token" ("token_hash");
