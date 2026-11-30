-- Rollback of dev-db-ingest-log-alignment.sql. Moves the migration log back; it does not undo
-- 0046_signed_jersey, which stays applied and recorded.
\set ON_ERROR_STOP on
BEGIN;
SET LOCAL lock_timeout = '10s';
LOCK TABLE drizzle.__drizzle_migrations, drizzle.__ingest_migrations IN EXCLUSIVE MODE;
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
  '4e51e04c06c162686add1c368b78a92301e2e5786a72ba9b5f80b3c0e2f4d782', -- 0051_ingest_fka_mappings
  '1792cea65a06c660f4cb110437d7ae5edc1fc3b66bf74f0a8f16fd00377fbaab', -- 0052_ingest_fka_mappings
  'b97271024cf7983ef70f8442620a6edaee2c63aa0eec945ab9cc2db8d1b8c553', -- 0053_ingest_fka_mappings
  'b822b2f231deb917d33f60ac84adc8c80a5f81c5f70cf930e31147777ffe328e', -- 0054_ingest_fka_mappings
  'c7b3596ac21cff8fd5aab7c76be398717e9a3e745e099266a3f28d2db1755883', -- 0055_ingest_fka_mappings
  'a0740bec8ab5bdf0cf84170e85f5c29ad58c5c68e03e37460384f653a609e726', -- 0056_ingest_fka_mappings
  'ebc4d113cb681ec444666b3c64833403b4edc672f1050f8f045ba055c90ce9ae', -- 0057_ingest_fka_mappings
  'ee9b217def4cf07418017a0aec02dd2b067062d1e2c293327807c17e1bb988c4', -- 0058_ingest_fka_mappings
  '8a09be3c1f6be37566cf15fe5d3c5822f20c40df301f067927a5c9ed67758a94', -- 0059_ingest_fka_mappings
  'f2c304712a3512795f46f63ba8d1a0a683358e197a2c4b75f2ed703902db1594', -- 0060_ingest_fka_mappings
  'fd601f2e78edd70fc2af8367056a590efa2a402165fd97e2df452c7f80a0f028' -- 0061_ingest_fka_mappings
);
INSERT INTO drizzle.__drizzle_migrations (hash, created_at)
SELECT hash, created_at FROM drizzle.__ingest_migrations WHERE hash = '334ce1f78b81327369bcec311fe8937e3d7c495389a2e1413b75cab3a0d6c27f';
DELETE FROM drizzle.__ingest_migrations WHERE hash = '334ce1f78b81327369bcec311fe8937e3d7c495389a2e1413b75cab3a0d6c27f';
COMMIT;
