-- 0045_jersey_condition_scale
-- UserJersey.condition goes from new/used/worn to a whole number 1–10: new 10, used 7, worn 4.
-- Safe to run again: the block only runs while the column is still the old enum.
-- Down (lossy: 1–10 does not fit back into three words):
--   ALTER TABLE "user_jersey" DROP CONSTRAINT IF EXISTS "user_jersey_condition_range";
--   CREATE TYPE "public"."jersey_condition" AS ENUM('new', 'used', 'worn');
--   ALTER TABLE "user_jersey" ALTER COLUMN "condition" SET DATA TYPE "public"."jersey_condition"
--     USING (CASE WHEN "condition" >= 9 THEN 'new' WHEN "condition" >= 6 THEN 'used' ELSE 'worn' END)::"public"."jersey_condition";

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_type WHERE typname = 'jersey_condition') THEN
    ALTER TABLE "user_jersey" ALTER COLUMN "condition" SET DATA TYPE smallint
      USING (CASE "condition"::text WHEN 'new' THEN 10 WHEN 'used' THEN 7 WHEN 'worn' THEN 4 END);
    DROP TYPE "public"."jersey_condition";
    ALTER TABLE "user_jersey" ADD CONSTRAINT "user_jersey_condition_range"
      CHECK ("condition" BETWEEN 1 AND 10);
  END IF;
END $$;
