-- 0044_catalog_mark_league_visibility
-- ADR-0069: Collectors may see League marks, as Club and NationalTeam marks (ADR-0068). Honour
-- trophies stay admin_only. rights stays as it is: the marks are not recorded as cleared.
-- Safe to run again.
-- 0043 belongs to the waitlist migration, which must be applied first: Drizzle skips a migration
-- whose journal time is older than the last one applied.
-- Down:
--   UPDATE "catalog_mark" SET "visibility" = 'admin_only' WHERE "entity_type" = 'league';

UPDATE "catalog_mark" SET "visibility" = 'public'
WHERE "entity_type" = 'league' AND "visibility" = 'admin_only';
