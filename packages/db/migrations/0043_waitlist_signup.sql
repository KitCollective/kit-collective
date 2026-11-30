-- 0042_waitlist_signup
-- E-mails left on the public landing page before the app is out. Not linked to a Collector. The
-- lower-case e-mail is the key, so signing up twice is a no-op.
-- Safe to run again: the statement is guarded.
-- Down:
--   DROP TABLE IF EXISTS "waitlist_signup";

CREATE TABLE IF NOT EXISTS "waitlist_signup" (
  "email" text PRIMARY KEY NOT NULL,
  "source" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
