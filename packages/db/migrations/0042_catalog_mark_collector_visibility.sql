-- 0042_catalog_mark_collector_visibility
-- ADR-0068: Collectors may see Club and NationalTeam marks. League badges and honour trophies stay
-- admin_only. rights stays as it is: the marks are not recorded as cleared.
-- Safe to run again.
-- Down:
--   UPDATE "catalog_mark" SET "visibility" = 'admin_only'
--     WHERE "entity_type" IN ('club', 'national_team');

UPDATE "catalog_mark" SET "visibility" = 'public'
WHERE "entity_type" IN ('club', 'national_team') AND "visibility" = 'admin_only';
