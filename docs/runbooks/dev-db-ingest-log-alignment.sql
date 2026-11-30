-- Align the development database's migration log with the renumbered ingest migrations.
-- NOT RUN. A person runs it, after the ingest branch is merged into development and before any other
-- migration runs. See dev-db-ingest-log-alignment.md. Run as the database owner:
--   psql -X -v ON_ERROR_STOP=1 "$OWNER_URL" -f dev-db-ingest-log-alignment.sql
-- One transaction: any failed check leaves the database untouched. It changes the migration log
-- only, except when 0046_signed_jersey is missing: then it applies that migration first.
\set ON_ERROR_STOP on
BEGIN;
SET LOCAL lock_timeout = '10s';
LOCK TABLE drizzle.__drizzle_migrations, drizzle.__ingest_migrations IN EXCLUSIVE MODE;

CREATE TEMP TABLE old_ingest (hash text, created_at bigint) ON COMMIT DROP;
INSERT INTO old_ingest VALUES
  ('319b7717ef6e711b55bc707cfe15d3990eca15a9aa1e1f570aade8c13959e35d', 1789280000000::bigint), -- 0042_organization_model
  ('d8f42d8cd03b1919ac9ec423245296bfc05218c462bad8d6835e0aac673d634f', 1789360000000::bigint), -- 0043_kit_identity
  ('bdcd8c5c5077e5f833fd26648502cd5786a3bcf7a6074ef1b9205b1dddb67db8', 1789440000000::bigint), -- 0044_ingest_registry
  ('fbd58082c89d81b7a1f58b7a70d4594fc7fba969736e6d1820d393d705f3744f', 1789520000000::bigint), -- 0045_kit_image_fetch
  ('9247436b7d0705241f5f4523cc965d6253bc77ab04482913c694c883581bcb12', 1789600000000::bigint), -- 0046_ingest_fka_mappings
  ('6b5346fe7ee6bbca51a1a9dfedf2bde9c202fc8b61c0d7daf01ffdaa1f9a82a5', 1789680000000::bigint), -- 0047_ingest_fka_mappings
  ('3d943353296300b994aab14b583e8c0dc1c1936099bbe4a44f1a5fec7865cc34', 1789760000000::bigint), -- 0048_ingest_fka_mappings
  ('d60e43976d2ec41965b3ff64825688d56b5205926b072e4b9f2b9b5ff366192b', 1789840000000::bigint), -- 0049_ingest_fka_mappings
  ('d50c4cf69ddfa486a75844eee7aacaeeb59b5c523966d0a4f97897b6c59ef12c', 1789920000000::bigint), -- 0050_ingest_fka_mappings
  ('fc79e526d4d4d5d7eb1b591cd8edad6e678250363cc1404e54dd319d9660ac0b', 1790000000000::bigint), -- 0051_ingest_fka_mappings
  ('fbbca35c4a4fbd1c70c4a78106349b1e9acd83c99a73367d07b262ddd168674f', 1790080000000::bigint), -- 0052_ingest_fka_mappings
  ('81d5eb9d4ddf1655c307fda98c4e099e19e0b30c88d19232d75a812fd2b7b9d0', 1790160000000::bigint), -- 0053_ingest_fka_mappings
  ('52503317f40ee5952d6fc8cde0efc1e8072d3a4d57f63fe77302460b88235667', 1790240000000::bigint), -- 0054_ingest_fka_mappings
  ('f53fc4964cbec33b23e9a530de0ffa1cff7801aa0943fb8153db2d02e72660de', 1790320000000::bigint); -- 0055_ingest_fka_mappings
CREATE TEMP TABLE new_ingest (hash text, created_at bigint) ON COMMIT DROP;
INSERT INTO new_ingest VALUES
  ('d57789783c032b9d3f7d59f441cc76a5de112a43048bdda5ecb8534d7e4a95a8', 1789350000000::bigint), -- 0047_organization_model
  ('ffeeecc08540d92eb33cb7f57672e66bd75329b5dbff0d0e081f4bb2dc8fcaf4', 1789360000000::bigint), -- 0048_kit_identity
  ('fbec032d7174380c81d7a17e9db0509d9c19e1bcb9eac8850e50371c06fdcece', 1789370000000::bigint), -- 0049_ingest_registry
  ('bd89db6badae9c97494854c301c68cdceabcfc4c60a549771ada54f052004dad', 1789380000000::bigint), -- 0050_kit_image_fetch
  ('4e51e04c06c162686add1c368b78a92301e2e5786a72ba9b5f80b3c0e2f4d782', 1789390000000::bigint), -- 0051_ingest_fka_mappings
  ('1792cea65a06c660f4cb110437d7ae5edc1fc3b66bf74f0a8f16fd00377fbaab', 1789400000000::bigint), -- 0052_ingest_fka_mappings
  ('b97271024cf7983ef70f8442620a6edaee2c63aa0eec945ab9cc2db8d1b8c553', 1789410000000::bigint), -- 0053_ingest_fka_mappings
  ('b822b2f231deb917d33f60ac84adc8c80a5f81c5f70cf930e31147777ffe328e', 1789420000000::bigint), -- 0054_ingest_fka_mappings
  ('c7b3596ac21cff8fd5aab7c76be398717e9a3e745e099266a3f28d2db1755883', 1789430000000::bigint), -- 0055_ingest_fka_mappings
  ('a0740bec8ab5bdf0cf84170e85f5c29ad58c5c68e03e37460384f653a609e726', 1789440000000::bigint), -- 0056_ingest_fka_mappings
  ('ebc4d113cb681ec444666b3c64833403b4edc672f1050f8f045ba055c90ce9ae', 1789450000000::bigint), -- 0057_ingest_fka_mappings
  ('ee9b217def4cf07418017a0aec02dd2b067062d1e2c293327807c17e1bb988c4', 1789460000000::bigint), -- 0058_ingest_fka_mappings
  ('8a09be3c1f6be37566cf15fe5d3c5822f20c40df301f067927a5c9ed67758a94', 1789470000000::bigint), -- 0059_ingest_fka_mappings
  ('f2c304712a3512795f46f63ba8d1a0a683358e197a2c4b75f2ed703902db1594', 1789480000000::bigint), -- 0060_ingest_fka_mappings
  ('fd601f2e78edd70fc2af8367056a590efa2a402165fd97e2df452c7f80a0f028', 1789490000000::bigint); -- 0061_ingest_fka_mappings

DO $check$
BEGIN
  IF EXISTS (SELECT 1 FROM drizzle.__drizzle_migrations d JOIN new_ingest n USING (hash))
  THEN RAISE EXCEPTION 'stop: already aligned (a renumbered ingest migration is in the log)'; END IF;
  IF (SELECT count(*) FROM drizzle.__ingest_migrations) <> 14
     OR (SELECT count(*) FROM drizzle.__ingest_migrations d JOIN old_ingest o USING (hash, created_at)) <> 14
  THEN RAISE EXCEPTION 'stop: drizzle.__ingest_migrations is not the expected 14 rows'; END IF;
  IF (SELECT count(*) FROM drizzle.__drizzle_migrations
      WHERE hash = '334ce1f78b81327369bcec311fe8937e3d7c495389a2e1413b75cab3a0d6c27f' AND created_at = 1790400000000) <> 1
  THEN RAISE EXCEPTION 'stop: the old 0056 row is not in drizzle.__drizzle_migrations exactly once'; END IF;
  IF NOT EXISTS (SELECT 1 FROM drizzle.__drizzle_migrations WHERE hash = 'd3b9e60f8a8640a9ae13150fcf2f776c9a8efb3900c90be7e741456aade5d52c' AND created_at = 1789330000000)
  THEN RAISE EXCEPTION 'stop: 0045_jersey_condition_scale is not in the log'; END IF;
  IF EXISTS (SELECT 1 FROM drizzle.__drizzle_migrations WHERE created_at > 1789340000000 AND hash <> '334ce1f78b81327369bcec311fe8937e3d7c495389a2e1413b75cab3a0d6c27f')
  THEN RAISE EXCEPTION 'stop: the log holds a newer row than expected'; END IF;
  -- One object or row per ingest migration that must already be there, so nothing is recorded as run
  -- that never ran.
  IF to_regclass('public.organization') IS NULL                      -- 0047_organization_model
     OR to_regclass('public.kit_source') IS NULL                     -- 0048_kit_identity
     OR to_regclass('public.ingest_job') IS NULL                     -- 0049_ingest_registry
     OR NOT EXISTS (SELECT 1 FROM information_schema.columns
                    WHERE table_schema = 'public' AND table_name = 'kit_image' AND column_name = 'fetch_attempts') -- 0050_kit_image_fetch
  THEN RAISE EXCEPTION 'stop: the ingest schema is incomplete'; END IF;
  IF (SELECT count(*) FROM external_ref WHERE source = 'fka'
      AND entity_kind = 'competition' AND external_id IN ('l9955', 'l83', 'l150', 'l130', 'l308')) <> 5
  THEN RAISE EXCEPTION 'stop: expected FKA competition mappings are missing'; END IF;
  IF NOT EXISTS (SELECT 1 FROM club_profile WHERE fka_team_slug = 'kv-mechelen')
     OR NOT EXISTS (SELECT 1 FROM club_profile WHERE fka_team_slug = 'belenenses-sad')
     OR NOT EXISTS (SELECT 1 FROM club_profile WHERE fka_team_slug = 'cs-sedan')
     OR NOT EXISTS (SELECT 1 FROM national_team_profile WHERE fka_team_slug = 'north-korea')
     OR EXISTS (SELECT 1 FROM organization WHERE id = '11111111-1111-4111-8111-111111111111')
  THEN RAISE EXCEPTION 'stop: expected ingest data changes are missing'; END IF;
END $check$;

-- 0046_signed_jersey: the old 0056 row is newer, so the migrator would skip it for good.
DO $signed$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM drizzle.__drizzle_migrations WHERE hash = '3ac5d6fb3d6a2a89a8ea6bb50a83eba2b40f3da327fd28b34a5adfd1bf3ab226') THEN
    ALTER TABLE "user_jersey" ADD COLUMN IF NOT EXISTS "signed" boolean DEFAULT false NOT NULL;
    ALTER TYPE "photo_role" ADD VALUE IF NOT EXISTS 'signature';
    ALTER TYPE "photo_role" ADD VALUE IF NOT EXISTS 'neck_label';
    ALTER TYPE "photo_role" ADD VALUE IF NOT EXISTS 'badge';
    INSERT INTO drizzle.__drizzle_migrations (hash, created_at) VALUES ('3ac5d6fb3d6a2a89a8ea6bb50a83eba2b40f3da327fd28b34a5adfd1bf3ab226', 1789340000000);
    RAISE NOTICE 'applied 0046_signed_jersey';
  END IF;
END $signed$;

-- Keep the old 0056 row with the other 14, then record the 15 renumbered migrations as applied.
INSERT INTO drizzle.__ingest_migrations (hash, created_at)
SELECT hash, created_at FROM drizzle.__drizzle_migrations WHERE hash = '334ce1f78b81327369bcec311fe8937e3d7c495389a2e1413b75cab3a0d6c27f';
DELETE FROM drizzle.__drizzle_migrations WHERE hash = '334ce1f78b81327369bcec311fe8937e3d7c495389a2e1413b75cab3a0d6c27f';
INSERT INTO drizzle.__drizzle_migrations (hash, created_at)
SELECT hash, created_at FROM new_ingest ORDER BY created_at;

DO $after$
BEGIN
  IF (SELECT max(created_at) FROM drizzle.__drizzle_migrations) <> 1789490000000
  THEN RAISE EXCEPTION 'stop: the log does not end at 0061_ingest_fka_mappings'; END IF;
END $after$;

COMMIT;
SELECT count(*) AS log_rows, max(created_at) AS newest FROM drizzle.__drizzle_migrations; -- 62 rows, 1789490000000
