-- Rollback of dev-db-ingest-log-alignment.sql: removes the 15 rows it added.
\set ON_ERROR_STOP on
BEGIN;
SET LOCAL lock_timeout = '10s';
LOCK TABLE drizzle.__drizzle_migrations IN EXCLUSIVE MODE;
DO $check$
BEGIN
  IF EXISTS (SELECT 1 FROM drizzle.__drizzle_migrations WHERE created_at > 1789490000000)
  THEN RAISE EXCEPTION 'stop: a newer migration ran after the alignment'; END IF;
END $check$;
DELETE FROM drizzle.__drizzle_migrations WHERE hash IN (
  'd57789783c032b9d3f7d59f441cc76a5de112a43048bdda5ecb8534d7e4a95a8', -- 0047_organization_model
  'ffeeecc08540d92eb33cb7f57672e66bd75329b5dbff0d0e081f4bb2dc8fcaf4', -- 0048_kit_identity
  'fbec032d7174380c81d7a17e9db0509d9c19e1bcb9eac8850e50371c06fdcece', -- 0049_ingest_registry
  'bd89db6badae9c97494854c301c68cdceabcfc4c60a549771ada54f052004dad', -- 0050_kit_image_fetch
  '217b6c072bd5442e977bf75c549374a0e3904a9dfb855e9c72b0772101270543', -- 0051_ingest_fka_mappings
  '45108aab39f7911e981d08ede1649e7aecf506e8095f53d1ac417c9ed44288b7', -- 0052_ingest_fka_mappings
  'b97271024cf7983ef70f8442620a6edaee2c63aa0eec945ab9cc2db8d1b8c553', -- 0053_ingest_fka_mappings
  'b822b2f231deb917d33f60ac84adc8c80a5f81c5f70cf930e31147777ffe328e', -- 0054_ingest_fka_mappings
  'c7b3596ac21cff8fd5aab7c76be398717e9a3e745e099266a3f28d2db1755883', -- 0055_ingest_fka_mappings
  'a0740bec8ab5bdf0cf84170e85f5c29ad58c5c68e03e37460384f653a609e726', -- 0056_ingest_fka_mappings
  'ebc4d113cb681ec444666b3c64833403b4edc672f1050f8f045ba055c90ce9ae', -- 0057_ingest_fka_mappings
  'ee9b217def4cf07418017a0aec02dd2b067062d1e2c293327807c17e1bb988c4', -- 0058_ingest_fka_mappings
  '8a09be3c1f6be37566cf15fe5d3c5822f20c40df301f067927a5c9ed67758a94', -- 0059_ingest_fka_mappings
  '55ef5f43373654c7f3a46a1ace53316071485a93ad565da70fd4c14e574bfaf9', -- 0060_ingest_fka_mappings
  '3991845b7de61bb616968023d3ede7c5909175ce40b42683dea7a82b090b35d6' -- 0061_ingest_fka_mappings
);
COMMIT;
