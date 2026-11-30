-- Merge placeholder clubs (1111…/2222… etc.) into the canonical rows,
-- and delete empty unnamed stubs. Seed data on placeholders (dummy leagues
-- league-7777…, synthetic player ids b1111…, seasons aaaaaaa…) is NOT moved
-- over to the real clubs, as it would pollute the catalog. Useful
-- aliases are copied. No kits, user_jersey or other user data point
-- to placeholders.
-- Vejle Boldklub Kolding (TM 33324, ceased 2013) is set to kind=dissolved.
-- There is no FKA slug in the sitemap.
--
-- Down: restore from the pre-mapping backup.

-- 1) Copy useful aliases to the canonical club (not country names)
-- Only for organizations that exist: on a fresh database these ids are absent.
INSERT INTO "catalog_label" ("entity_type", "entity_id", "locale", "kind", "text", "source")
SELECT v."entity_type"::"catalog_entity_type", v."entity_id"::uuid, v."locale"::"label_locale",
       v."kind"::"label_kind", v."text", v."source"::"label_source"
FROM (VALUES
  ('club', '79fb1776-e7f0-46f5-83d2-7d6483df3eda', 'en', 'alias', 'FCK', 'admin'),
  ('club', '79fb1776-e7f0-46f5-83d2-7d6483df3eda', 'en', 'alias', 'København', 'admin'),
  ('club', '79fb1776-e7f0-46f5-83d2-7d6483df3eda', 'en', 'alias', 'F.C. Copenhagen', 'admin'),
  ('club', 'ea6d1ceb-1af7-44a7-b694-3e86f5cb0054', 'en', 'alias', 'BIF', 'admin'),
  ('club', 'ea6d1ceb-1af7-44a7-b694-3e86f5cb0054', 'en', 'alias', 'Brondby IF', 'admin'),
  ('club', 'ea6d1ceb-1af7-44a7-b694-3e86f5cb0054', 'en', 'alias', 'Brøndby', 'admin'),
  ('club', 'f25a96ac-89dd-47f6-ae9c-0477530f344e', 'en', 'alias', 'AGF', 'admin'),
  ('club', '3f684156-6ea9-436d-9917-934849e79b3c', 'en', 'alias', 'Man Utd', 'admin'),
  ('club', '3f684156-6ea9-436d-9917-934849e79b3c', 'en', 'alias', 'United', 'admin'),
  ('club', '3439c5da-3f65-476c-bde9-7c4e720d6aa7', 'en', 'alias', 'Barca', 'admin'),
  ('club', '3439c5da-3f65-476c-bde9-7c4e720d6aa7', 'en', 'alias', 'Barcelona', 'admin'),
  ('club', '34540340-5eb7-4e70-beea-70dc57cbb0a8', 'en', 'alias', 'Ajax', 'admin')
) AS v("entity_type", "entity_id", "locale", "kind", "text", "source")
WHERE EXISTS (SELECT 1 FROM "organization" o WHERE o."id" = v."entity_id"::uuid)
ON CONFLICT ("entity_type", "entity_id", "locale", "text") WHERE "kind" = 'alias' DO NOTHING;
--> statement-breakpoint

-- 2) Vejle Boldklub Kolding is a dissolved merger (2011-2013), TM 33324
UPDATE "club" SET "kind" = 'dissolved'
WHERE "id" = '1ab3b6ef-7002-4840-9803-fb1e63a6e314'
  AND "kind" IS DISTINCT FROM 'dissolved';
--> statement-breakpoint

-- Sections 3-5 delete rows. They run only where the canonical F.C. Copenhagen club exists, that is
-- where the placeholders are duplicates. A database seeded only with the dev catalog keeps them.
DO $cleanup$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM "club" WHERE "id" = '79fb1776-e7f0-46f5-83d2-7d6483df3eda') THEN
    RETURN;
  END IF;

  -- 3) Delete the seed graph on placeholders (teams in dummy leagues, seed players, seasons)
  DELETE FROM "player_club_season"
  WHERE "club_id" IN (
    '11111111-1111-4111-8111-111111111111'::uuid,
    '22222222-2222-4222-8222-222222222222'::uuid,
    '33333333-3333-4333-8333-333333333333'::uuid,
    '44444444-4444-4444-8444-444444444444'::uuid,
    '55555555-5555-4555-8555-555555555555'::uuid,
    '66666666-6666-4666-8666-666666666666'::uuid
  );
  DELETE FROM "team"
  WHERE "organization_id" IN (
    '11111111-1111-4111-8111-111111111111'::uuid,
    '22222222-2222-4222-8222-222222222222'::uuid,
    '33333333-3333-4333-8333-333333333333'::uuid,
    '44444444-4444-4444-8444-444444444444'::uuid,
    '55555555-5555-4555-8555-555555555555'::uuid,
    '66666666-6666-4666-8666-666666666666'::uuid
  );
  DELETE FROM "team_season"
  WHERE "club_id" IN (
    '11111111-1111-4111-8111-111111111111'::uuid,
    '22222222-2222-4222-8222-222222222222'::uuid,
    '33333333-3333-4333-8333-333333333333'::uuid,
    '44444444-4444-4444-8444-444444444444'::uuid,
    '55555555-5555-4555-8555-555555555555'::uuid,
    '66666666-6666-4666-8666-666666666666'::uuid
  );
  DELETE FROM "organization_season"
  WHERE "organization_id" IN (
    '11111111-1111-4111-8111-111111111111'::uuid,
    '22222222-2222-4222-8222-222222222222'::uuid,
    '33333333-3333-4333-8333-333333333333'::uuid,
    '44444444-4444-4444-8444-444444444444'::uuid,
    '55555555-5555-4555-8555-555555555555'::uuid,
    '66666666-6666-4666-8666-666666666666'::uuid
  );

  -- 4) Delete seed players if they only belonged to placeholders
  DELETE FROM "catalog_label"
  WHERE "entity_id" IN (
    'b1111111-b111-4111-8111-111111111111'::uuid,
    'b1111112-b112-4112-8112-111111111111'::uuid,
    'b1111113-b113-4113-8113-111111111111'::uuid,
    'b2222221-b221-4221-8221-222222222222'::uuid,
    'b2222222-b222-4222-8222-222222222222'::uuid,
    'b3333331-b331-4331-8331-333333333333'::uuid,
    'b4444441-b441-4441-8441-444444444444'::uuid,
    'b4444442-b442-4442-8442-444444444444'::uuid,
    'b5555551-b551-4551-8551-555555555555'::uuid,
    'b5555552-b552-4552-8552-555555555555'::uuid,
    'b6666661-b661-4661-8661-666666666666'::uuid
  );
  DELETE FROM "player"
  WHERE "id" IN (
    'b1111111-b111-4111-8111-111111111111'::uuid,
    'b1111112-b112-4112-8112-111111111111'::uuid,
    'b1111113-b113-4113-8113-111111111111'::uuid,
    'b2222221-b221-4221-8221-222222222222'::uuid,
    'b2222222-b222-4222-8222-222222222222'::uuid,
    'b3333331-b331-4331-8331-333333333333'::uuid,
    'b4444441-b441-4441-8441-444444444444'::uuid,
    'b4444442-b442-4442-8442-444444444444'::uuid,
    'b5555551-b551-4551-8551-555555555555'::uuid,
    'b5555552-b552-4552-8552-555555555555'::uuid,
    'b6666661-b661-4661-8661-666666666666'::uuid
  )
    AND NOT EXISTS (SELECT 1 FROM "player_club_season" pcs WHERE pcs."player_id" = "player"."id")
    AND NOT EXISTS (SELECT 1 FROM "user_jersey" uj WHERE uj."player_id" = "player"."id")
    AND NOT EXISTS (SELECT 1 FROM "player_jersey_number" n WHERE n."player_id" = "player"."id")
    AND NOT EXISTS (SELECT 1 FROM "player_photo" ph WHERE ph."player_id" = "player"."id")
    AND NOT EXISTS (SELECT 1 FROM "player_national_team_season" nts WHERE nts."player_id" = "player"."id")
    AND NOT EXISTS (SELECT 1 FROM "collection_shortcut" s WHERE s."player_id" = "player"."id");

  -- 5) Delete placeholder and stub organizations (no remaining FK refs)
  DELETE FROM "catalog_label"
  WHERE "entity_id" IN (
    '11111111-1111-4111-8111-111111111111'::uuid,
    '22222222-2222-4222-8222-222222222222'::uuid,
    '33333333-3333-4333-8333-333333333333'::uuid,
    '44444444-4444-4444-8444-444444444444'::uuid,
    '55555555-5555-4555-8555-555555555555'::uuid,
    '66666666-6666-4666-8666-666666666666'::uuid,
    '32b3be1e-3f7e-4d55-88f5-2a8373446000'::uuid,
    'd5d1fd65-ded0-4612-9a0c-71658a81fa2b'::uuid,
    'eb715427-cad7-472b-a592-cb31aa7d1b58'::uuid
  );
  DELETE FROM "club_profile"
  WHERE "organization_id" IN (
    '11111111-1111-4111-8111-111111111111'::uuid,
    '22222222-2222-4222-8222-222222222222'::uuid,
    '33333333-3333-4333-8333-333333333333'::uuid,
    '44444444-4444-4444-8444-444444444444'::uuid,
    '55555555-5555-4555-8555-555555555555'::uuid,
    '66666666-6666-4666-8666-666666666666'::uuid,
    '32b3be1e-3f7e-4d55-88f5-2a8373446000'::uuid,
    'd5d1fd65-ded0-4612-9a0c-71658a81fa2b'::uuid,
    'eb715427-cad7-472b-a592-cb31aa7d1b58'::uuid
  );
  DELETE FROM "club"
  WHERE "id" IN (
    '11111111-1111-4111-8111-111111111111'::uuid,
    '22222222-2222-4222-8222-222222222222'::uuid,
    '33333333-3333-4333-8333-333333333333'::uuid,
    '44444444-4444-4444-8444-444444444444'::uuid,
    '55555555-5555-4555-8555-555555555555'::uuid,
    '66666666-6666-4666-8666-666666666666'::uuid,
    '32b3be1e-3f7e-4d55-88f5-2a8373446000'::uuid,
    'd5d1fd65-ded0-4612-9a0c-71658a81fa2b'::uuid,
    'eb715427-cad7-472b-a592-cb31aa7d1b58'::uuid
  );
  DELETE FROM "organization"
  WHERE "id" IN (
    '11111111-1111-4111-8111-111111111111'::uuid,
    '22222222-2222-4222-8222-222222222222'::uuid,
    '33333333-3333-4333-8333-333333333333'::uuid,
    '44444444-4444-4444-8444-444444444444'::uuid,
    '55555555-5555-4555-8555-555555555555'::uuid,
    '66666666-6666-4666-8666-666666666666'::uuid,
    '32b3be1e-3f7e-4d55-88f5-2a8373446000'::uuid,
    'd5d1fd65-ded0-4612-9a0c-71658a81fa2b'::uuid,
    'eb715427-cad7-472b-a592-cb31aa7d1b58'::uuid
  );
END
$cleanup$;
