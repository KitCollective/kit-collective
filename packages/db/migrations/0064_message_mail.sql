-- 0064_message_mail
-- E-mail about bids and about messages become two switches, and the message mail that waits for a
-- message to stay unread. A Collector who has switches stored keeps their choice for both.
-- Safe to run again: the copy happens only when the column is first added.
-- Down:
--   DROP TABLE IF EXISTS "message_mail";
--   ALTER TABLE "notification_preference" DROP COLUMN IF EXISTS "email_messages";

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'notification_preference'
      AND column_name = 'email_messages'
  ) THEN
    ALTER TABLE "notification_preference" ADD COLUMN "email_messages" boolean DEFAULT true NOT NULL;
    UPDATE "notification_preference" SET "email_messages" = "email_bids_and_messages";
  END IF;
END $$;--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "message_mail" (
  "conversation_id" uuid NOT NULL REFERENCES "conversation"("id") ON DELETE cascade,
  "recipient_id" uuid NOT NULL REFERENCES "user"("id") ON DELETE cascade,
  "message_id" uuid NOT NULL REFERENCES "conversation_message"("id") ON DELETE cascade,
  "due_at" timestamp with time zone NOT NULL,
  "sent_at" timestamp with time zone,
  CONSTRAINT "message_mail_conversation_id_recipient_id_pk" PRIMARY KEY("conversation_id","recipient_id")
);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "message_mail_due_idx" ON "message_mail" ("due_at") WHERE "sent_at" IS NULL;
