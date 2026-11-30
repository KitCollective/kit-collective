-- Manual FKA mapping approved for development (competitions, manufacturers and unmapped teams).
-- Additive and idempotent. No rows are deleted. Reuses the existing Superligaen, 1. Division
-- and Premier League. Super cups are created as kind=cup (the enum has no super cup).
--
-- Down (excerpt):
--   DELETE FROM "external_ref" WHERE source = 'fka' AND entity_kind = 'competition'
--     AND external_id IN ('l83','l605','l224','l871','l76','l85','l110','l2517','l92337','l7166','l274','l116048','l78','l46492','l60','l106','l33831','l297','l82473','l116351','l14560','l116389');
--   DELETE FROM "external_ref" WHERE source = 'fka' AND entity_kind = 'manufacturer'
--     AND external_id IN ('b692','b721','b281','b173','b2654');
--   DELETE FROM "external_ref" WHERE source = 'fka' AND entity_kind = 'organization'
--     AND external_id IN ('t66','t317','t125','t199');
--   DELETE FROM "catalog_label" WHERE entity_type = 'manufacturer' AND entity_id IN (
--     '3d113bd4-ff2b-472b-91ef-112b29ef4994','56bf08e3-7103-4a21-b798-740daf10eec7',
--     '9af5bfd5-e36a-4ead-976f-bcf7a960a832','8da43b77-d15c-4bb5-8a48-bd7044fee502',
--     '3ece8c62-ceff-4146-afff-ed29d7eb0ebd');
--   DELETE FROM "manufacturer" WHERE id IN (
--     '3d113bd4-ff2b-472b-91ef-112b29ef4994','56bf08e3-7103-4a21-b798-740daf10eec7',
--     '9af5bfd5-e36a-4ead-976f-bcf7a960a832','8da43b77-d15c-4bb5-8a48-bd7044fee502',
--     '3ece8c62-ceff-4146-afff-ed29d7eb0ebd');
--   DELETE FROM "competition" WHERE slug IN (
--     'cup-es-copa-del-rey','cup-it-coppa-italia','cup-de-dfb-pokal','cup-gb-fa-cup','cup-gb-efl-cup',
--     'cup-gb-fa-community-shield','cup-es-supercopa','cup-it-supercoppa','cup-de-franz-beckenbauer-supercup',
--     'cup-fr-coupe-de-france','cup-fr-trophee-des-champions','continental-uefa-champions-league',
--     'continental-uefa-europa-league','continental-uefa-conference-league','continental-uefa-super-cup',
--     'continental-fifa-intercontinental-cup','nt-uefa-nations-league-a','nt-uefa-nations-league-finals',
--     'league-fr-regional-1-nouvelle-aquitaine-groupe-b');

-- 1) Existing leagues
INSERT INTO "external_ref" ("source", "entity_kind", "external_id", "internal_id")
SELECT 'fka', 'competition', 'l83', c."id" FROM "competition" c WHERE c."slug" = 'league-dk1'
ON CONFLICT ("source", "entity_kind", "external_id") DO UPDATE SET "internal_id" = EXCLUDED."internal_id";
--> statement-breakpoint
INSERT INTO "external_ref" ("source", "entity_kind", "external_id", "internal_id")
SELECT 'fka', 'competition', 'l605', c."id" FROM "competition" c WHERE c."slug" = 'league-dk2'
ON CONFLICT ("source", "entity_kind", "external_id") DO UPDATE SET "internal_id" = EXCLUDED."internal_id";
--> statement-breakpoint
INSERT INTO "external_ref" ("source", "entity_kind", "external_id", "internal_id")
SELECT 'fka', 'competition', 'l224', c."id" FROM "competition" c WHERE c."slug" = 'league-gb1'
ON CONFLICT ("source", "entity_kind", "external_id") DO UPDATE SET "internal_id" = EXCLUDED."internal_id";
--> statement-breakpoint

-- 2) New national cups and super cups (kind=cup)
INSERT INTO "competition" ("kind", "slug", "name", "country_id")
SELECT 'cup', 'cup-es-copa-del-rey', 'Copa del Rey', c."id" FROM "country" c WHERE c."iso3166" = 'ES'
ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "external_ref" ("source", "entity_kind", "external_id", "internal_id")
SELECT 'fka', 'competition', 'l871', c."id" FROM "competition" c WHERE c."slug" = 'cup-es-copa-del-rey'
ON CONFLICT ("source", "entity_kind", "external_id") DO UPDATE SET "internal_id" = EXCLUDED."internal_id";
--> statement-breakpoint
INSERT INTO "competition" ("kind", "slug", "name", "country_id")
SELECT 'cup', 'cup-it-coppa-italia', 'Coppa Italia', c."id" FROM "country" c WHERE c."iso3166" = 'IT'
ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "external_ref" ("source", "entity_kind", "external_id", "internal_id")
SELECT 'fka', 'competition', 'l76', c."id" FROM "competition" c WHERE c."slug" = 'cup-it-coppa-italia'
ON CONFLICT ("source", "entity_kind", "external_id") DO UPDATE SET "internal_id" = EXCLUDED."internal_id";
--> statement-breakpoint
INSERT INTO "competition" ("kind", "slug", "name", "country_id")
SELECT 'cup', 'cup-de-dfb-pokal', 'DFB-Pokal', c."id" FROM "country" c WHERE c."iso3166" = 'DE'
ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "external_ref" ("source", "entity_kind", "external_id", "internal_id")
SELECT 'fka', 'competition', 'l85', c."id" FROM "competition" c WHERE c."slug" = 'cup-de-dfb-pokal'
ON CONFLICT ("source", "entity_kind", "external_id") DO UPDATE SET "internal_id" = EXCLUDED."internal_id";
--> statement-breakpoint
INSERT INTO "competition" ("kind", "slug", "name", "country_id")
SELECT 'cup', 'cup-gb-fa-cup', 'FA Cup', c."id" FROM "country" c WHERE c."iso3166" = 'GB'
ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "external_ref" ("source", "entity_kind", "external_id", "internal_id")
SELECT 'fka', 'competition', 'l110', c."id" FROM "competition" c WHERE c."slug" = 'cup-gb-fa-cup'
ON CONFLICT ("source", "entity_kind", "external_id") DO UPDATE SET "internal_id" = EXCLUDED."internal_id";
--> statement-breakpoint
INSERT INTO "competition" ("kind", "slug", "name", "country_id")
SELECT 'cup', 'cup-gb-efl-cup', 'EFL Cup', c."id" FROM "country" c WHERE c."iso3166" = 'GB'
ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "external_ref" ("source", "entity_kind", "external_id", "internal_id")
SELECT 'fka', 'competition', 'l2517', c."id" FROM "competition" c WHERE c."slug" = 'cup-gb-efl-cup'
ON CONFLICT ("source", "entity_kind", "external_id") DO UPDATE SET "internal_id" = EXCLUDED."internal_id";
--> statement-breakpoint
INSERT INTO "competition" ("kind", "slug", "name", "country_id")
SELECT 'cup', 'cup-gb-fa-community-shield', 'FA Community Shield', c."id" FROM "country" c WHERE c."iso3166" = 'GB'
ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "external_ref" ("source", "entity_kind", "external_id", "internal_id")
SELECT 'fka', 'competition', 'l92337', c."id" FROM "competition" c WHERE c."slug" = 'cup-gb-fa-community-shield'
ON CONFLICT ("source", "entity_kind", "external_id") DO UPDATE SET "internal_id" = EXCLUDED."internal_id";
--> statement-breakpoint
INSERT INTO "competition" ("kind", "slug", "name", "country_id")
SELECT 'cup', 'cup-es-supercopa', 'Supercopa de España', c."id" FROM "country" c WHERE c."iso3166" = 'ES'
ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "external_ref" ("source", "entity_kind", "external_id", "internal_id")
SELECT 'fka', 'competition', 'l7166', c."id" FROM "competition" c WHERE c."slug" = 'cup-es-supercopa'
ON CONFLICT ("source", "entity_kind", "external_id") DO UPDATE SET "internal_id" = EXCLUDED."internal_id";
--> statement-breakpoint
INSERT INTO "competition" ("kind", "slug", "name", "country_id")
SELECT 'cup', 'cup-it-supercoppa', 'Supercoppa Italiana', c."id" FROM "country" c WHERE c."iso3166" = 'IT'
ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "external_ref" ("source", "entity_kind", "external_id", "internal_id")
SELECT 'fka', 'competition', 'l274', c."id" FROM "competition" c WHERE c."slug" = 'cup-it-supercoppa'
ON CONFLICT ("source", "entity_kind", "external_id") DO UPDATE SET "internal_id" = EXCLUDED."internal_id";
--> statement-breakpoint
INSERT INTO "competition" ("kind", "slug", "name", "country_id")
SELECT 'cup', 'cup-de-franz-beckenbauer-supercup', 'Franz-Beckenbauer-Supercup', c."id" FROM "country" c WHERE c."iso3166" = 'DE'
ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "external_ref" ("source", "entity_kind", "external_id", "internal_id")
SELECT 'fka', 'competition', 'l116048', c."id" FROM "competition" c WHERE c."slug" = 'cup-de-franz-beckenbauer-supercup'
ON CONFLICT ("source", "entity_kind", "external_id") DO UPDATE SET "internal_id" = EXCLUDED."internal_id";
--> statement-breakpoint
INSERT INTO "competition" ("kind", "slug", "name", "country_id")
SELECT 'cup', 'cup-fr-coupe-de-france', 'Coupe de France', c."id" FROM "country" c WHERE c."iso3166" = 'FR'
ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "external_ref" ("source", "entity_kind", "external_id", "internal_id")
SELECT 'fka', 'competition', 'l78', c."id" FROM "competition" c WHERE c."slug" = 'cup-fr-coupe-de-france'
ON CONFLICT ("source", "entity_kind", "external_id") DO UPDATE SET "internal_id" = EXCLUDED."internal_id";
--> statement-breakpoint
INSERT INTO "competition" ("kind", "slug", "name", "country_id")
SELECT 'cup', 'cup-fr-trophee-des-champions', 'Trophée des Champions', c."id" FROM "country" c WHERE c."iso3166" = 'FR'
ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "external_ref" ("source", "entity_kind", "external_id", "internal_id")
SELECT 'fka', 'competition', 'l46492', c."id" FROM "competition" c WHERE c."slug" = 'cup-fr-trophee-des-champions'
ON CONFLICT ("source", "entity_kind", "external_id") DO UPDATE SET "internal_id" = EXCLUDED."internal_id";
--> statement-breakpoint

-- 3) Continental club tournaments (no country code)
INSERT INTO "competition" ("kind", "slug", "name", "country_id")
VALUES ('continental_club', 'continental-uefa-champions-league', 'UEFA Champions League', NULL)
ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "external_ref" ("source", "entity_kind", "external_id", "internal_id")
SELECT 'fka', 'competition', 'l60', c."id" FROM "competition" c WHERE c."slug" = 'continental-uefa-champions-league'
ON CONFLICT ("source", "entity_kind", "external_id") DO UPDATE SET "internal_id" = EXCLUDED."internal_id";
--> statement-breakpoint
INSERT INTO "competition" ("kind", "slug", "name", "country_id")
VALUES ('continental_club', 'continental-uefa-europa-league', 'UEFA Europa League', NULL)
ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "external_ref" ("source", "entity_kind", "external_id", "internal_id")
SELECT 'fka', 'competition', 'l106', c."id" FROM "competition" c WHERE c."slug" = 'continental-uefa-europa-league'
ON CONFLICT ("source", "entity_kind", "external_id") DO UPDATE SET "internal_id" = EXCLUDED."internal_id";
--> statement-breakpoint
INSERT INTO "competition" ("kind", "slug", "name", "country_id")
VALUES ('continental_club', 'continental-uefa-conference-league', 'UEFA Conference League', NULL)
ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "external_ref" ("source", "entity_kind", "external_id", "internal_id")
SELECT 'fka', 'competition', 'l33831', c."id" FROM "competition" c WHERE c."slug" = 'continental-uefa-conference-league'
ON CONFLICT ("source", "entity_kind", "external_id") DO UPDATE SET "internal_id" = EXCLUDED."internal_id";
--> statement-breakpoint
INSERT INTO "competition" ("kind", "slug", "name", "country_id")
VALUES ('continental_club', 'continental-uefa-super-cup', 'UEFA Super Cup', NULL)
ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "external_ref" ("source", "entity_kind", "external_id", "internal_id")
SELECT 'fka', 'competition', 'l297', c."id" FROM "competition" c WHERE c."slug" = 'continental-uefa-super-cup'
ON CONFLICT ("source", "entity_kind", "external_id") DO UPDATE SET "internal_id" = EXCLUDED."internal_id";
--> statement-breakpoint
INSERT INTO "competition" ("kind", "slug", "name", "country_id")
VALUES ('continental_club', 'continental-fifa-intercontinental-cup', 'FIFA Intercontinental Cup', NULL)
ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "external_ref" ("source", "entity_kind", "external_id", "internal_id")
SELECT 'fka', 'competition', 'l82473', c."id" FROM "competition" c WHERE c."slug" = 'continental-fifa-intercontinental-cup'
ON CONFLICT ("source", "entity_kind", "external_id") DO UPDATE SET "internal_id" = EXCLUDED."internal_id";
--> statement-breakpoint

-- 4) National team tournaments
INSERT INTO "competition" ("kind", "slug", "name", "country_id")
VALUES ('national_team_tournament', 'nt-uefa-nations-league-a', 'UEFA Nations League A', NULL)
ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "external_ref" ("source", "entity_kind", "external_id", "internal_id")
SELECT 'fka', 'competition', 'l116351', c."id" FROM "competition" c WHERE c."slug" = 'nt-uefa-nations-league-a'
ON CONFLICT ("source", "entity_kind", "external_id") DO UPDATE SET "internal_id" = EXCLUDED."internal_id";
--> statement-breakpoint
INSERT INTO "competition" ("kind", "slug", "name", "country_id")
VALUES ('national_team_tournament', 'nt-uefa-nations-league-finals', 'UEFA Nations League Finals', NULL)
ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "external_ref" ("source", "entity_kind", "external_id", "internal_id")
SELECT 'fka', 'competition', 'l14560', c."id" FROM "competition" c WHERE c."slug" = 'nt-uefa-nations-league-finals'
ON CONFLICT ("source", "entity_kind", "external_id") DO UPDATE SET "internal_id" = EXCLUDED."internal_id";
--> statement-breakpoint

-- 5) Other open FKA competition from the run (Bordeaux-related regional division)
INSERT INTO "competition" ("kind", "slug", "name", "country_id")
SELECT 'league', 'league-fr-regional-1-nouvelle-aquitaine-groupe-b', 'Régional 1 - Nouvelle-Aquitaine - Groupe B', c."id"
FROM "country" c WHERE c."iso3166" = 'FR'
ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "external_ref" ("source", "entity_kind", "external_id", "internal_id")
SELECT 'fka', 'competition', 'l116389', c."id"
FROM "competition" c WHERE c."slug" = 'league-fr-regional-1-nouvelle-aquitaine-groupe-b'
ON CONFLICT ("source", "entity_kind", "external_id") DO UPDATE SET "internal_id" = EXCLUDED."internal_id";
--> statement-breakpoint
-- 6) Manufacturers (new brands, no existing ones to alias onto)
-- New manufacturers are added only to a filled catalog, so an empty database stays empty.
INSERT INTO "manufacturer" ("id")
SELECT v."id"::uuid FROM (VALUES
  ('3d113bd4-ff2b-472b-91ef-112b29ef4994'),
  ('56bf08e3-7103-4a21-b798-740daf10eec7'),
  ('9af5bfd5-e36a-4ead-976f-bcf7a960a832'),
  ('8da43b77-d15c-4bb5-8a48-bd7044fee502'),
  ('3ece8c62-ceff-4146-afff-ed29d7eb0ebd')
) AS v("id")
WHERE EXISTS (SELECT 1 FROM "manufacturer")
ON CONFLICT ("id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "catalog_label" ("entity_type", "entity_id", "locale", "kind", "text", "source")
SELECT v."entity_type"::"catalog_entity_type", v."entity_id"::uuid, v."locale"::"label_locale", v."kind"::"label_kind", v."text", v."source"::"label_source"
FROM (VALUES
  ('manufacturer', '3d113bd4-ff2b-472b-91ef-112b29ef4994', 'mul', 'label', 'Mizuno', 'admin'),
  ('manufacturer', '56bf08e3-7103-4a21-b798-740daf10eec7', 'mul', 'label', 'New Balance', 'admin'),
  ('manufacturer', '9af5bfd5-e36a-4ead-976f-bcf7a960a832', 'mul', 'label', 'EA7', 'admin'),
  ('manufacturer', '8da43b77-d15c-4bb5-8a48-bd7044fee502', 'mul', 'label', 'Castore', 'admin'),
  ('manufacturer', '3ece8c62-ceff-4146-afff-ed29d7eb0ebd', 'mul', 'label', 'Air Jordan', 'admin')
) AS v("entity_type", "entity_id", "locale", "kind", "text", "source")
WHERE EXISTS (SELECT 1 FROM "manufacturer" m WHERE m."id" = v."entity_id"::uuid)
ON CONFLICT ("entity_type", "entity_id", "locale") WHERE "kind" = 'label' DO NOTHING;
--> statement-breakpoint
INSERT INTO "external_ref" ("source", "entity_kind", "external_id", "internal_id")
SELECT v."source", v."entity_kind", v."external_id", v."internal_id"::uuid
FROM (VALUES
  ('fka', 'manufacturer', 'b692', '3d113bd4-ff2b-472b-91ef-112b29ef4994'),
  ('fka', 'manufacturer', 'b721', '56bf08e3-7103-4a21-b798-740daf10eec7'),
  ('fka', 'manufacturer', 'b281', '9af5bfd5-e36a-4ead-976f-bcf7a960a832'),
  ('fka', 'manufacturer', 'b173', '8da43b77-d15c-4bb5-8a48-bd7044fee502'),
  ('fka', 'manufacturer', 'b2654', '3ece8c62-ceff-4146-afff-ed29d7eb0ebd')
) AS v("source", "entity_kind", "external_id", "internal_id")
WHERE EXISTS (SELECT 1 FROM "manufacturer" m WHERE m."id" = v."internal_id"::uuid)
ON CONFLICT ("source", "entity_kind", "external_id") DO UPDATE SET "internal_id" = EXCLUDED."internal_id";
--> statement-breakpoint

-- 7) Teams: map to existing organizations (AaB was already mapped)
UPDATE "club_profile"
SET "fka_team_slug" = 'athletic-club', "fka_team_id" = 't66'
WHERE "organization_id" = '5615dcda-598a-4c55-891f-859f600719b1'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "club_profile"
SET "fka_team_slug" = 'lille-losc', "fka_team_id" = 't317'
WHERE "organization_id" = '6dce4e1c-e4b9-4f03-9a5f-ecb14d3e6754'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "club_profile"
SET "fka_team_slug" = 'fc-girondins-de-bordeaux', "fka_team_id" = 't125'
WHERE "organization_id" = '1a45f20d-86be-48a0-8b8d-d2687e9df1bd'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "national_team_profile"
SET "fka_team_slug" = 'denmark', "fka_team_id" = 't199'
WHERE "organization_id" = '8c2b43ed-9deb-4c11-9af0-21d8429938b7'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
INSERT INTO "external_ref" ("source", "entity_kind", "external_id", "internal_id") VALUES
  ('fka', 'organization', 't66', '5615dcda-598a-4c55-891f-859f600719b1'),
  ('fka', 'organization', 't317', '6dce4e1c-e4b9-4f03-9a5f-ecb14d3e6754'),
  ('fka', 'organization', 't125', '1a45f20d-86be-48a0-8b8d-d2687e9df1bd'),
  ('fka', 'organization', 't199', '8c2b43ed-9deb-4c11-9af0-21d8429938b7')
ON CONFLICT ("source", "entity_kind", "external_id") DO UPDATE SET "internal_id" = EXCLUDED."internal_id";
--> statement-breakpoint
-- Only for organizations that exist: on a fresh database these ids are absent.
INSERT INTO "catalog_label" ("entity_type", "entity_id", "locale", "kind", "text", "source")
SELECT v."entity_type"::"catalog_entity_type", v."entity_id"::uuid, v."locale"::"label_locale",
       v."kind"::"label_kind", v."text", v."source"::"label_source"
FROM (VALUES
  ('club', '5615dcda-598a-4c55-891f-859f600719b1', 'en', 'alias', 'Athletic Club', 'admin'),
  ('club', '6dce4e1c-e4b9-4f03-9a5f-ecb14d3e6754', 'en', 'alias', 'Lille LOSC', 'admin'),
  ('club', '1a45f20d-86be-48a0-8b8d-d2687e9df1bd', 'en', 'alias', 'FC Girondins de Bordeaux', 'admin')
) AS v("entity_type", "entity_id", "locale", "kind", "text", "source")
WHERE EXISTS (SELECT 1 FROM "organization" o WHERE o."id" = v."entity_id"::uuid)
ON CONFLICT ("entity_type", "entity_id", "locale", "text") WHERE "kind" = 'alias' DO NOTHING;
