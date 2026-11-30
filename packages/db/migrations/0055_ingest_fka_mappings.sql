-- Manual FKA mapping, continued: historical Portuguese clubs with a unique FKA slug.
-- Additive and idempotent. No rows are deleted.
--
-- Down: UPDATE club_profile SET fka_team_slug=NULL WHERE organization_id IN (
--   '53c54158-f95b-4ca7-ac18-765a016f6a34','e9f22b32-8f46-466a-a178-d92756940e6b',
--   '36727e6f-d99a-4116-8d3e-1bc65fd735ed','6ce8a119-8400-4000-83cd-06d25da7f14e');

UPDATE "club_profile"
SET "fka_team_slug" = 'belenenses-sad'
WHERE "organization_id" = '53c54158-f95b-4ca7-ac18-765a016f6a34'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "club_profile"
SET "fka_team_slug" = 'uniao-da-madeira'
WHERE "organization_id" = 'e9f22b32-8f46-466a-a178-d92756940e6b'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "club_profile"
SET "fka_team_slug" = 'associacao-naval-1-de-maio'
WHERE "organization_id" = '36727e6f-d99a-4116-8d3e-1bc65fd735ed'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "club_profile"
SET "fka_team_slug" = 'desportivo-das-aves'
WHERE "organization_id" = '6ce8a119-8400-4000-83cd-06d25da7f14e'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint

-- Only for organizations that exist: on a fresh database these ids are absent.
INSERT INTO "catalog_label" ("entity_type", "entity_id", "locale", "kind", "text", "source")
SELECT v."entity_type"::"catalog_entity_type", v."entity_id"::uuid, v."locale"::"label_locale",
       v."kind"::"label_kind", v."text", v."source"::"label_source"
FROM (VALUES
  ('club', '53c54158-f95b-4ca7-ac18-765a016f6a34', 'en', 'alias', 'B SAD', 'admin'),
  ('club', 'e9f22b32-8f46-466a-a178-d92756940e6b', 'en', 'alias', 'CF União Madeira', 'admin'),
  ('club', '36727e6f-d99a-4116-8d3e-1bc65fd735ed', 'en', 'alias', 'Naval 1º de Maio', 'admin'),
  ('club', '6ce8a119-8400-4000-83cd-06d25da7f14e', 'en', 'alias', 'Desportivo das Aves', 'admin')
) AS v("entity_type", "entity_id", "locale", "kind", "text", "source")
WHERE EXISTS (SELECT 1 FROM "organization" o WHERE o."id" = v."entity_id"::uuid)
ON CONFLICT ("entity_type", "entity_id", "locale", "text") WHERE "kind" = 'alias' DO NOTHING;
