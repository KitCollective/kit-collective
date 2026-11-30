-- Fix the remaining leftover data so the catalog is correct (development).
-- Additive with respect to mapping. Country fixes and kind updates are idempotent.
-- Beerschot AC (-2013) TM 566 = germinal-beerschot-antwerpen (1999-2011) + beerschot-ac
--   (2011-13, same club, only one slug can be stored, the largest archive is chosen).
-- Beerschot VA TM 41274 = k-beerschot-va (kfco-beerschot-wilrijk is the same club 2013-19).
-- KSC Lokeren (-2020) TM 498 = ksc-lokeren-ov (archive ends 2019-20). ksc-lokeren 2025+
--   and ksc-lokeren-temse are the successor and are not mapped here.
-- Red Star TM 1154 = red-star-paris (the other red-star-* are the same club under older FKA names).
-- US Palermo TM 458 = unione-sportiva-citta-di-palermo (largest archive, palermo-fc is
--   a later FKA slug for the same TM entity). ssd-athletic-club-palermo is a different club.
-- Varese 1910 TM 4361 = as-varese (1978-2018), citta-di-varese / varese-fc are successors.
-- Lorca FC TM 34559 = cf-lorca (not lorca-deportiva).
-- Celta Fortuna TM 8733 is the reserve side (farm) of Celta de Vigo TM 940.
-- Real Sociedad B is set to kind=farm, but has no FKA slug in the sitemap.
--
-- Down (excerpt): restore country_id and fka_team_slug manually from the pre-mapping backup.

-- 1) Fix wrong country on organization and club
UPDATE "organization" SET "country_id" = '78f545c0-b676-4d9f-bfb4-4f9ad035dedc'
WHERE "id" = '32ca40ab-acf6-4212-ba4b-9d08d849a9bc'
  AND "country_id" IS DISTINCT FROM '78f545c0-b676-4d9f-bfb4-4f9ad035dedc';
--> statement-breakpoint
UPDATE "club" SET "country_id" = '78f545c0-b676-4d9f-bfb4-4f9ad035dedc'
WHERE "id" = '32ca40ab-acf6-4212-ba4b-9d08d849a9bc'
  AND "country_id" IS DISTINCT FROM '78f545c0-b676-4d9f-bfb4-4f9ad035dedc';
--> statement-breakpoint
UPDATE "organization" SET "country_id" = '78f545c0-b676-4d9f-bfb4-4f9ad035dedc'
WHERE "id" = '74a46484-4efa-4cd2-a081-db80239b0cd7'
  AND "country_id" IS DISTINCT FROM '78f545c0-b676-4d9f-bfb4-4f9ad035dedc';
--> statement-breakpoint
UPDATE "club" SET "country_id" = '78f545c0-b676-4d9f-bfb4-4f9ad035dedc'
WHERE "id" = '74a46484-4efa-4cd2-a081-db80239b0cd7'
  AND "country_id" IS DISTINCT FROM '78f545c0-b676-4d9f-bfb4-4f9ad035dedc';
--> statement-breakpoint
UPDATE "organization" SET "country_id" = '78f545c0-b676-4d9f-bfb4-4f9ad035dedc'
WHERE "id" = 'ec0a9c22-ea5d-48f0-aceb-d077d3c5e9c0'
  AND "country_id" IS DISTINCT FROM '78f545c0-b676-4d9f-bfb4-4f9ad035dedc';
--> statement-breakpoint
UPDATE "club" SET "country_id" = '78f545c0-b676-4d9f-bfb4-4f9ad035dedc'
WHERE "id" = 'ec0a9c22-ea5d-48f0-aceb-d077d3c5e9c0'
  AND "country_id" IS DISTINCT FROM '78f545c0-b676-4d9f-bfb4-4f9ad035dedc';
--> statement-breakpoint
UPDATE "organization" SET "country_id" = 'f779cd9b-93eb-49ad-a4c3-429bd642c8f2'
WHERE "id" = '836fc5a7-36f0-4b7a-b012-0afb9965f80a'
  AND "country_id" IS DISTINCT FROM 'f779cd9b-93eb-49ad-a4c3-429bd642c8f2';
--> statement-breakpoint
UPDATE "club" SET "country_id" = 'f779cd9b-93eb-49ad-a4c3-429bd642c8f2'
WHERE "id" = '836fc5a7-36f0-4b7a-b012-0afb9965f80a'
  AND "country_id" IS DISTINCT FROM 'f779cd9b-93eb-49ad-a4c3-429bd642c8f2';
--> statement-breakpoint
UPDATE "organization" SET "country_id" = 'f779cd9b-93eb-49ad-a4c3-429bd642c8f2'
WHERE "id" = '2631efd7-96d6-4bcd-b742-0986fcfc7f7e'
  AND "country_id" IS DISTINCT FROM 'f779cd9b-93eb-49ad-a4c3-429bd642c8f2';
--> statement-breakpoint
UPDATE "club" SET "country_id" = 'f779cd9b-93eb-49ad-a4c3-429bd642c8f2'
WHERE "id" = '2631efd7-96d6-4bcd-b742-0986fcfc7f7e'
  AND "country_id" IS DISTINCT FROM 'f779cd9b-93eb-49ad-a4c3-429bd642c8f2';
--> statement-breakpoint

-- 2) club.kind (dissolved / farm) where the history is verified via TM + FKA years
UPDATE "club" SET "kind" = 'dissolved'
WHERE "id" = '32ca40ab-acf6-4212-ba4b-9d08d849a9bc'
  AND "kind" IS DISTINCT FROM 'dissolved';
--> statement-breakpoint
UPDATE "club" SET "kind" = 'farm'
WHERE "id" = '263f949d-b735-4dd6-945f-7f76617e4049'
  AND "kind" IS DISTINCT FROM 'farm';
--> statement-breakpoint
UPDATE "club" SET "kind" = 'dissolved'
WHERE "id" = '15c8201a-c963-47c3-8ebe-3c49fd891c90'
  AND "kind" IS DISTINCT FROM 'dissolved';
--> statement-breakpoint
UPDATE "club" SET "kind" = 'dissolved'
WHERE "id" = '105f8bd3-cd29-405b-8aa9-bd91fbd5d08e'
  AND "kind" IS DISTINCT FROM 'dissolved';
--> statement-breakpoint
UPDATE "club" SET "kind" = 'dissolved'
WHERE "id" = 'b81dfdeb-ed90-4e0d-81f9-6b4a6f1ff917'
  AND "kind" IS DISTINCT FROM 'dissolved';
--> statement-breakpoint
UPDATE "club" SET "kind" = 'farm'
WHERE "id" = '98b2aaf8-0eba-4cf8-b1bd-e7060fcb7ece'
  AND "kind" IS DISTINCT FROM 'farm';
--> statement-breakpoint

-- 3) FKA slugs on existing organizations
UPDATE "club_profile"
SET "fka_team_slug" = 'ca-bastia'
WHERE "organization_id" = '32ca40ab-acf6-4212-ba4b-9d08d849a9bc'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "club_profile"
SET "fka_team_slug" = 'cs-sedan'
WHERE "organization_id" = '74a46484-4efa-4cd2-a081-db80239b0cd7'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "club_profile"
SET "fka_team_slug" = 'fc-bourg-peronnas'
WHERE "organization_id" = 'ec0a9c22-ea5d-48f0-aceb-d077d3c5e9c0'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "club_profile"
SET "fka_team_slug" = 'deportivo-de-la-coruna'
WHERE "organization_id" = '836fc5a7-36f0-4b7a-b012-0afb9965f80a'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "club_profile"
SET "fka_team_slug" = 'real-sporting-de-gijon'
WHERE "organization_id" = '2631efd7-96d6-4bcd-b742-0986fcfc7f7e'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "club_profile"
SET "fka_team_slug" = 'ucam'
WHERE "organization_id" = '4e9de18e-8991-49fc-bf8a-0c10c7be64b4'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "club_profile"
SET "fka_team_slug" = 'rc-celta-de-vigo-fortuna'
WHERE "organization_id" = '263f949d-b735-4dd6-945f-7f76617e4049'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "club_profile"
SET "fka_team_slug" = 'rc-celta-de-vigo'
WHERE "organization_id" = 'fa5f4d71-e58b-4e66-a0f6-395d838f49e0'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "club_profile"
SET "fka_team_slug" = 'germinal-beerschot-antwerpen'
WHERE "organization_id" = '15c8201a-c963-47c3-8ebe-3c49fd891c90'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "club_profile"
SET "fka_team_slug" = 'k-beerschot-va'
WHERE "organization_id" = '3c07545b-1e88-42ba-822a-df4dad76110f'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "club_profile"
SET "fka_team_slug" = 'ksc-lokeren-ov'
WHERE "organization_id" = '105f8bd3-cd29-405b-8aa9-bd91fbd5d08e'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "club_profile"
SET "fka_team_slug" = 'red-star-paris'
WHERE "organization_id" = '5cff2e7d-3feb-4635-8419-d88e05e91295'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "club_profile"
SET "fka_team_slug" = 'cf-lorca'
WHERE "organization_id" = '7404189f-b995-45bd-83bb-b632cfc3f0b2'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "club_profile"
SET "fka_team_slug" = 'unione-sportiva-citta-di-palermo'
WHERE "organization_id" = '83b21fec-d55b-4344-938d-1ece464be9e2'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "club_profile"
SET "fka_team_slug" = 'nuovo-pordenone'
WHERE "organization_id" = 'f285856b-e4b8-44e8-8ca1-b9f81d91f2c1'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "club_profile"
SET "fka_team_slug" = 'as-varese'
WHERE "organization_id" = 'b81dfdeb-ed90-4e0d-81f9-6b4a6f1ff917'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint

-- 4) Catalog aliases
-- Only for organizations that exist: on a fresh database these ids are absent.
INSERT INTO "catalog_label" ("entity_type", "entity_id", "locale", "kind", "text", "source")
SELECT v."entity_type"::"catalog_entity_type", v."entity_id"::uuid, v."locale"::"label_locale",
       v."kind"::"label_kind", v."text", v."source"::"label_source"
FROM (VALUES
  ('club', '32ca40ab-acf6-4212-ba4b-9d08d849a9bc', 'en', 'alias', 'CA Bastia', 'admin'),
  ('club', '74a46484-4efa-4cd2-a081-db80239b0cd7', 'en', 'alias', 'CS Sedan-Ardennes', 'admin'),
  ('club', 'ec0a9c22-ea5d-48f0-aceb-d077d3c5e9c0', 'en', 'alias', 'FC Bourg-Péronnas', 'admin'),
  ('club', '836fc5a7-36f0-4b7a-b012-0afb9965f80a', 'en', 'alias', 'Deportivo de La Coruña', 'admin'),
  ('club', '2631efd7-96d6-4bcd-b742-0986fcfc7f7e', 'en', 'alias', 'Real Sporting de Gijón', 'admin'),
  ('club', '4e9de18e-8991-49fc-bf8a-0c10c7be64b4', 'en', 'alias', 'UCAM Murcia', 'admin'),
  ('club', '263f949d-b735-4dd6-945f-7f76617e4049', 'en', 'alias', 'Celta Fortuna', 'admin'),
  ('club', 'fa5f4d71-e58b-4e66-a0f6-395d838f49e0', 'en', 'alias', 'Celta de Vigo', 'admin'),
  ('club', '15c8201a-c963-47c3-8ebe-3c49fd891c90', 'en', 'alias', 'Germinal Beerschot', 'admin'),
  ('club', '3c07545b-1e88-42ba-822a-df4dad76110f', 'en', 'alias', 'Beerschot VA', 'admin'),
  ('club', '105f8bd3-cd29-405b-8aa9-bd91fbd5d08e', 'en', 'alias', 'KSC Lokeren', 'admin'),
  ('club', '5cff2e7d-3feb-4635-8419-d88e05e91295', 'en', 'alias', 'Red Star FC', 'admin'),
  ('club', '7404189f-b995-45bd-83bb-b632cfc3f0b2', 'en', 'alias', 'Lorca FC', 'admin'),
  ('club', '83b21fec-d55b-4344-938d-1ece464be9e2', 'en', 'alias', 'US Città di Palermo', 'admin'),
  ('club', 'f285856b-e4b8-44e8-8ca1-b9f81d91f2c1', 'en', 'alias', 'Pordenone Calcio', 'admin'),
  ('club', 'b81dfdeb-ed90-4e0d-81f9-6b4a6f1ff917', 'en', 'alias', 'AS Varese', 'admin')
) AS v("entity_type", "entity_id", "locale", "kind", "text", "source")
WHERE EXISTS (SELECT 1 FROM "organization" o WHERE o."id" = v."entity_id"::uuid)
ON CONFLICT ("entity_type", "entity_id", "locale", "text") WHERE "kind" = 'alias' DO NOTHING;
