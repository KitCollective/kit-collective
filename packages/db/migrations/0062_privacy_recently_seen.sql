-- 0062_privacy_recently_seen
-- "New jerseys are private" on the account, and the jerseys a Collector has opened
-- ("Remember what I have seen"). Safe to run again.
-- Down: DROP TABLE IF EXISTS "user_jersey_view";
--   ALTER TABLE "user" DROP COLUMN IF EXISTS "new_jerseys_private";

ALTER TABLE "user" ADD COLUMN IF NOT EXISTS "new_jerseys_private" boolean DEFAULT false NOT NULL;--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "user_jersey_view" (
  "collector_id" uuid NOT NULL REFERENCES "user"("id") ON DELETE cascade,
  "user_jersey_id" uuid NOT NULL REFERENCES "user_jersey"("id") ON DELETE cascade,
  "viewed_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "user_jersey_view_collector_id_user_jersey_id_pk" PRIMARY KEY("collector_id","user_jersey_id")
);
