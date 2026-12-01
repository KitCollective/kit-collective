-- 0066_user_jersey_private_never_open_for_bids
-- Jersey visibility (CONTEXT.md) has three states: private, visible, open for bids. The fourth
-- pair of the two columns, private and open for bids together, is not a state. The API never
-- writes it; this check makes the database refuse it from a seed or a hand-written update too.
-- No data moves for the three states. A row that holds the forbidden pair is made private only
-- (bidding_enabled false), which is how every reader already treats it.
-- Safe to run again.
-- Down:
--   ALTER TABLE "user_jersey" DROP CONSTRAINT IF EXISTS "user_jersey_private_never_open_for_bids";

DO $$
DECLARE
  fixed integer;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'user_jersey_private_never_open_for_bids'
      AND conrelid = 'public.user_jersey'::regclass
  ) THEN
    UPDATE "user_jersey" SET "bidding_enabled" = false
    WHERE "private" AND "bidding_enabled";
    GET DIAGNOSTICS fixed = ROW_COUNT;
    RAISE NOTICE 'user_jersey rows that were private and open for bids, now private only: %', fixed;

    ALTER TABLE "user_jersey"
      ADD CONSTRAINT "user_jersey_private_never_open_for_bids"
      CHECK (NOT ("private" AND "bidding_enabled"));
  END IF;
END $$;
