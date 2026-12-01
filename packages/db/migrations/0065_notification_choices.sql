-- 0065_notification_choices
-- The switch for a favourite that opens for bids, and the choices made on the old notification
-- page (columns on "user") carried into notification_preference, so no Collector gets something
-- they had turned off: "high priority" off turns that channel's bid, message and wish switches
-- off, news stays opted in, and the favourite flag becomes the new push switch.
-- "user".push_enabled stays as it is: it records the yes to push, not a topic.
-- Safe to run again: the copy happens only when the column is first added.
-- Down:
--   ALTER TABLE "notification_preference" DROP COLUMN IF EXISTS "push_favorite_opened";

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'notification_preference'
      AND column_name = 'push_favorite_opened'
  ) THEN
    ALTER TABLE "notification_preference"
      ADD COLUMN "push_favorite_opened" boolean DEFAULT true NOT NULL;

    -- A Collector who changed an old switch but has no row yet gets the defaults first.
    INSERT INTO "notification_preference" (
      "user_id", "email_bids_and_messages", "email_messages", "email_wish_matches", "email_news",
      "push_bids", "push_messages", "push_wish_matches"
    )
    SELECT "id", true, true, true, false, true, true, true
    FROM "user"
    WHERE "email_news" OR NOT "email_high_priority" OR NOT "push_high_priority"
      OR NOT "privacy_favorite_notifications"
    ON CONFLICT ("user_id") DO NOTHING;

    UPDATE "notification_preference" AS p SET
      "email_news" = p."email_news" OR u."email_news",
      "email_bids_and_messages" = p."email_bids_and_messages" AND u."email_high_priority",
      "email_messages" = p."email_messages" AND u."email_high_priority",
      "email_wish_matches" = p."email_wish_matches" AND u."email_high_priority",
      "push_bids" = p."push_bids" AND u."push_high_priority",
      "push_messages" = p."push_messages" AND u."push_high_priority",
      "push_wish_matches" = p."push_wish_matches" AND u."push_high_priority",
      "push_favorite_opened" = u."privacy_favorite_notifications"
    FROM "user" AS u
    WHERE u."id" = p."user_id";
  END IF;
END $$;
