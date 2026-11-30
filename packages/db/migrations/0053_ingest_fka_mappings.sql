-- Manual FKA mapping approved for development (remaining unmapped competitions
-- and missing_club with high confidence). Additive and idempotent. No rows are deleted.
-- Club World Cup l66 is different from FIFA Intercontinental Cup l82473.
-- Community Shield l1763 aliases to the same row as FA Community Shield l92337.
-- 'Champion' variants of the Big 5 leagues are mapped to the existing first-team league.
-- Placeholders (1111…/2222…/3333…/4444…/5555…/6666…) are not mapped.
-- The Deportivo A Coruña org with country=GB is not mapped. No FKA team ids are guessed.
--
-- Down (excerpt):
--   DELETE FROM "external_ref" WHERE source = 'fka' AND entity_kind = 'competition'
--     AND external_id IN ('l150','l258','l177','l34','l2','l1763','l66','l105','l116361','l1303','l131');
--   UPDATE "club_profile" SET fka_team_slug = NULL WHERE organization_id IN (
--     '4431de14-6235-4d97-82ae-1b4c19d6b22c',
--     '2d0a9636-a772-4114-8ef0-4283b4f801e0',
--     'e8e5b0b1-6231-43b2-b764-a81c7adbbac0',
--     '32825143-47b5-4fd9-b081-76fa6a019d59',
--     '3e989556-ef3f-4f1c-8b41-10b59d537dcd',
--     '7ff3c2a5-c3fe-47bb-a835-577b27930660',
--     '2669a607-01f7-44fe-a5f3-0b249185e0a5',
--     '2376a83b-fb48-4cd7-919e-9912063cea7d',
--     '4c2cef17-a23f-458d-807d-762dda7e634a',
--     '91642ecf-11d9-4be3-a21d-a1c1d36510d5',
--     '997dc637-a3fe-489a-a3ad-15e6dd7fbad5',
--     '26b938a9-2b85-424f-9b0c-3302cacd75de',
--     '108f550b-b301-45d0-8560-781bbec5ed17',
--     '1601c1b9-af0d-482d-a1f4-4c0c9b5b6cf1',
--     'c1d0e572-2de7-4b5e-a6ea-024f5ceaba80',
--     '86de707e-9b1c-4c46-84e4-af4eec575ff3',
--     '198a1a5d-0437-4581-af9e-1d255e788eb4',
--     'c1f192d1-f0e4-4d1d-9a76-0a42cbb5619d',
--     '34540340-5eb7-4e70-beea-70dc57cbb0a8',
--     '042cb666-233d-408a-8a47-28c1eba3a29b',
--     '287894b1-631d-4b83-bb54-203a80e86286',
--     '8c384156-b7f0-446e-a9dc-ee44353e7c61',
--     'a586762a-b325-4aa8-bdad-31ca5c30b613',
--     'fc1a94e6-5862-411a-bf93-7e33492372bc',
--     '89c0a5df-259d-401f-95e6-fb8ab3bae9d8',
--     '28b2d30e-d1d3-4960-a06d-e56f11b5ae9c',
--     '2729a784-021b-4483-b534-50d5e388dfb3',
--     '2b8f247d-d0b3-470a-8d2a-538f38e08615',
--     '361a4e04-d4c8-48db-ac1b-fc22335c814e',
--     'd7db0cbc-9b0b-4498-8d8e-c086181aeaf3',
--     'c2da4dd0-35be-40e1-8499-7d3f0cd287cf',
--     'be5fe0d2-1fcd-41a4-acea-e28926f99895',
--     '0a022526-26d4-49ad-ac37-f3474b5f39b3',
--     '42204a61-b71f-4916-b480-7355fe205b24',
--     '0ffdb39e-5944-44cb-be1e-62138479e7d1',
--     '6f04b997-45aa-4075-ad28-29b15247e74f',
--     '227fcece-653b-476d-ad2e-1f6cdfa45b5a',
--     '8a02b45e-cacc-41ee-9226-3b9b28a0a50a',
--     '8c865943-4711-40fa-a43a-39fa75c53b0b',
--     'af027ae4-6540-40cf-af37-708eb7cfae19',
--     'd20cedd9-a266-4328-afd3-5366511edefa',
--     '00764d45-1deb-497e-b83e-72a486d062ac',
--     'e04fe2e8-1781-42e4-9e99-014f4643df0a',
--     '4e91cbab-a49a-4916-b604-8d0bc91e1d22',
--     'e06e199a-4181-4e3a-9804-df5154dcfaa1',
--     '9d362d67-c8cd-4474-97a9-475a31490f7a',
--     '7ddd7a95-383a-458c-a568-3f6d1aff3910',
--     'd6035630-4a53-488f-96b0-1a7b1ed6f61f',
--     '7f9e6926-6d73-4819-8dd9-239037e5d28a',
--     'f52382df-f958-488e-a094-ea4640fb63ab',
--     'd34fe4e6-ccbc-4973-a8e2-4f814d02c9c9',
--     '389f2f89-cf6d-458d-a045-1304ef78af31',
--     'c76325ea-2053-4d0d-a71d-6c10da52621e',
--     '9d571814-55ae-4be6-98b4-0e3faa07784a',
--     'feb18d53-73ee-49f0-91da-286ff57543f5',
--     '1f8bcc58-93f7-41d4-b179-eb8673bdf2a3',
--     'fd400d85-3760-4445-8ca9-4d5b11b71e3a',
--     'f7a6f8f0-594d-4d9c-874f-162e968eb82d'
--   );
--   DELETE FROM "competition" WHERE slug IN (
--     'continental-fifa-club-world-cup','nt-uefa-euro',
--     'league-fr-championnat-national-2-groupe-a','friendly','nt-international');

-- 1) Existing leagues and FA Community Shield (l1763 = same as l92337)
INSERT INTO "external_ref" ("source", "entity_kind", "external_id", "internal_id")
SELECT 'fka', 'competition', 'l150', c."id" FROM "competition" c WHERE c."slug" = 'league-es1'
ON CONFLICT ("source", "entity_kind", "external_id") DO UPDATE SET "internal_id" = EXCLUDED."internal_id";
--> statement-breakpoint
INSERT INTO "external_ref" ("source", "entity_kind", "external_id", "internal_id")
SELECT 'fka', 'competition', 'l258', c."id" FROM "competition" c WHERE c."slug" = 'league-it1'
ON CONFLICT ("source", "entity_kind", "external_id") DO UPDATE SET "internal_id" = EXCLUDED."internal_id";
--> statement-breakpoint
INSERT INTO "external_ref" ("source", "entity_kind", "external_id", "internal_id")
SELECT 'fka', 'competition', 'l177', c."id" FROM "competition" c WHERE c."slug" = 'league-fr1'
ON CONFLICT ("source", "entity_kind", "external_id") DO UPDATE SET "internal_id" = EXCLUDED."internal_id";
--> statement-breakpoint
INSERT INTO "external_ref" ("source", "entity_kind", "external_id", "internal_id")
SELECT 'fka', 'competition', 'l34', c."id" FROM "competition" c WHERE c."slug" = 'league-l1'
ON CONFLICT ("source", "entity_kind", "external_id") DO UPDATE SET "internal_id" = EXCLUDED."internal_id";
--> statement-breakpoint
INSERT INTO "external_ref" ("source", "entity_kind", "external_id", "internal_id")
SELECT 'fka', 'competition', 'l2', c."id" FROM "competition" c WHERE c."slug" = 'league-l2'
ON CONFLICT ("source", "entity_kind", "external_id") DO UPDATE SET "internal_id" = EXCLUDED."internal_id";
--> statement-breakpoint
INSERT INTO "external_ref" ("source", "entity_kind", "external_id", "internal_id")
SELECT 'fka', 'competition', 'l1763', c."id" FROM "competition" c WHERE c."slug" = 'cup-gb-fa-community-shield'
ON CONFLICT ("source", "entity_kind", "external_id") DO UPDATE SET "internal_id" = EXCLUDED."internal_id";
--> statement-breakpoint

-- 2) New competitions
INSERT INTO "competition" ("kind", "slug", "name", "country_id")
VALUES ('continental_club', 'continental-fifa-club-world-cup', 'FIFA Club World Cup', NULL)
ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "external_ref" ("source", "entity_kind", "external_id", "internal_id")
SELECT 'fka', 'competition', 'l66', c."id" FROM "competition" c WHERE c."slug" = 'continental-fifa-club-world-cup'
ON CONFLICT ("source", "entity_kind", "external_id") DO UPDATE SET "internal_id" = EXCLUDED."internal_id";
--> statement-breakpoint
INSERT INTO "competition" ("kind", "slug", "name", "country_id")
VALUES ('national_team_tournament', 'nt-uefa-euro', 'UEFA Euro', NULL)
ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "external_ref" ("source", "entity_kind", "external_id", "internal_id")
SELECT 'fka', 'competition', 'l105', c."id" FROM "competition" c WHERE c."slug" = 'nt-uefa-euro'
ON CONFLICT ("source", "entity_kind", "external_id") DO UPDATE SET "internal_id" = EXCLUDED."internal_id";
--> statement-breakpoint
INSERT INTO "competition" ("kind", "slug", "name", "country_id")
SELECT 'league', 'league-fr-championnat-national-2-groupe-a', 'Championnat National 2 - Groupe A', c."id" FROM "country" c WHERE c."iso3166" = 'FR'
ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "external_ref" ("source", "entity_kind", "external_id", "internal_id")
SELECT 'fka', 'competition', 'l116361', c."id" FROM "competition" c WHERE c."slug" = 'league-fr-championnat-national-2-groupe-a'
ON CONFLICT ("source", "entity_kind", "external_id") DO UPDATE SET "internal_id" = EXCLUDED."internal_id";
--> statement-breakpoint
INSERT INTO "competition" ("kind", "slug", "name", "country_id")
VALUES ('friendly', 'friendly', 'Friendly', NULL)
ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "external_ref" ("source", "entity_kind", "external_id", "internal_id")
SELECT 'fka', 'competition', 'l1303', c."id" FROM "competition" c WHERE c."slug" = 'friendly'
ON CONFLICT ("source", "entity_kind", "external_id") DO UPDATE SET "internal_id" = EXCLUDED."internal_id";
--> statement-breakpoint
INSERT INTO "competition" ("kind", "slug", "name", "country_id")
VALUES ('national_team_tournament', 'nt-international', 'International', NULL)
ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "external_ref" ("source", "entity_kind", "external_id", "internal_id")
SELECT 'fka', 'competition', 'l131', c."id" FROM "competition" c WHERE c."slug" = 'nt-international'
ON CONFLICT ("source", "entity_kind", "external_id") DO UPDATE SET "internal_id" = EXCLUDED."internal_id";
--> statement-breakpoint

-- 3) missing_club: FKA slug on existing organizations (high confidence only)
UPDATE "club_profile"
SET "fka_team_slug" = 'royale-union-saint-gilloise'
WHERE "organization_id" = '4431de14-6235-4d97-82ae-1b4c19d6b22c'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "club_profile"
SET "fka_team_slug" = 'cd-guadalajara'
WHERE "organization_id" = '2d0a9636-a772-4114-8ef0-4283b4f801e0'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "club_profile"
SET "fka_team_slug" = 'us-salernitana-1919'
WHERE "organization_id" = 'e8e5b0b1-6231-43b2-b764-a81c7adbbac0'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "club_profile"
SET "fka_team_slug" = 'mantova-1911'
WHERE "organization_id" = '32825143-47b5-4fd9-b081-76fa6a019d59'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "club_profile"
SET "fka_team_slug" = 'ac-reggiana-1919'
WHERE "organization_id" = '3e989556-ef3f-4f1c-8b41-10b59d537dcd'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "club_profile"
SET "fka_team_slug" = 'calcio-lecco-1912'
WHERE "organization_id" = '7ff3c2a5-c3fe-47bb-a835-577b27930660'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "club_profile"
SET "fka_team_slug" = 'raal-la-louviere'
WHERE "organization_id" = '2669a607-01f7-44fe-a5f3-0b249185e0a5'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "club_profile"
SET "fka_team_slug" = 'gimnastic-de-tarragona'
WHERE "organization_id" = '2376a83b-fb48-4cd7-919e-9912063cea7d'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "club_profile"
SET "fka_team_slug" = 'cf-reus-deportiu'
WHERE "organization_id" = '4c2cef17-a23f-458d-807d-762dda7e634a'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "club_profile"
SET "fka_team_slug" = 'wycombe-wanderers'
WHERE "organization_id" = '91642ecf-11d9-4be3-a21d-a1c1d36510d5'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "club_profile"
SET "fka_team_slug" = 'burton-albion'
WHERE "organization_id" = '997dc637-a3fe-489a-a3ad-15e6dd7fbad5'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "club_profile"
SET "fka_team_slug" = 'viking-fk'
WHERE "organization_id" = '26b938a9-2b85-424f-9b0c-3302cacd75de'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "club_profile"
SET "fka_team_slug" = 'kristiansund-bk'
WHERE "organization_id" = '108f550b-b301-45d0-8560-781bbec5ed17'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "club_profile"
SET "fka_team_slug" = 'amed-sk'
WHERE "organization_id" = '1601c1b9-af0d-482d-a1f4-4c0c9b5b6cf1'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "club_profile"
SET "fka_team_slug" = 'pendikspor'
WHERE "organization_id" = 'c1d0e572-2de7-4b5e-a6ea-024f5ceaba80'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "club_profile"
SET "fka_team_slug" = 'as-reggina-1914'
WHERE "organization_id" = '86de707e-9b1c-4c46-84e4-af4eec575ff3'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "club_profile"
SET "fka_team_slug" = 'sarpsborg-08'
WHERE "organization_id" = '198a1a5d-0437-4581-af9e-1d255e788eb4'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "club_profile"
SET "fka_team_slug" = 'jerv'
WHERE "organization_id" = 'c1f192d1-f0e4-4d1d-9a76-0a42cbb5619d'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "club_profile"
SET "fka_team_slug" = 'afc-ajax'
WHERE "organization_id" = '34540340-5eb7-4e70-beea-70dc57cbb0a8'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "club_profile"
SET "fka_team_slug" = 'real-betis'
WHERE "organization_id" = '042cb666-233d-408a-8a47-28c1eba3a29b'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "club_profile"
SET "fka_team_slug" = 'rcd-espanyol'
WHERE "organization_id" = '287894b1-631d-4b83-bb54-203a80e86286'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "club_profile"
SET "fka_team_slug" = 'pisa-sc'
WHERE "organization_id" = '8c384156-b7f0-446e-a9dc-ee44353e7c61'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "club_profile"
SET "fka_team_slug" = '1-fc-nurnberg'
WHERE "organization_id" = 'a586762a-b325-4aa8-bdad-31ca5c30b613'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "club_profile"
SET "fka_team_slug" = 'middelfart-bk'
WHERE "organization_id" = 'fc1a94e6-5862-411a-bf93-7e33492372bc'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "club_profile"
SET "fka_team_slug" = 'bronshoj-bk'
WHERE "organization_id" = '89c0a5df-259d-401f-95e6-fb8ab3bae9d8'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "club_profile"
SET "fka_team_slug" = 'bk-marienlyst'
WHERE "organization_id" = '28b2d30e-d1d3-4960-a06d-e56f11b5ae9c'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "club_profile"
SET "fka_team_slug" = 'pescara-calcio'
WHERE "organization_id" = '2729a784-021b-4483-b534-50d5e388dfb3'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "club_profile"
SET "fka_team_slug" = 'gazelec-ajaccio'
WHERE "organization_id" = '2b8f247d-d0b3-470a-8d2a-538f38e08615'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "club_profile"
SET "fka_team_slug" = 'novara-fc'
WHERE "organization_id" = '361a4e04-d4c8-48db-ac1b-fc22335c814e'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "club_profile"
SET "fka_team_slug" = 'ascoli-calcio-1898'
WHERE "organization_id" = 'd7db0cbc-9b0b-4498-8d8e-c086181aeaf3'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "club_profile"
SET "fka_team_slug" = 'mk-dons'
WHERE "organization_id" = 'c2da4dd0-35be-40e1-8499-7d3f0cd287cf'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "club_profile"
SET "fka_team_slug" = 'calcio-foggia-1920'
WHERE "organization_id" = 'be5fe0d2-1fcd-41a4-acea-e28926f99895'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "club_profile"
SET "fka_team_slug" = 'aik-fotboll'
WHERE "organization_id" = '0a022526-26d4-49ad-ac37-f3474b5f39b3'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "club_profile"
SET "fka_team_slug" = 'gais-goteborg'
WHERE "organization_id" = '42204a61-b71f-4916-b480-7355fe205b24'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "club_profile"
SET "fka_team_slug" = 'valerenga-if'
WHERE "organization_id" = '0ffdb39e-5944-44cb-be1e-62138479e7d1'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "club_profile"
SET "fka_team_slug" = 'stabaek-jk'
WHERE "organization_id" = '6f04b997-45aa-4075-ad28-29b15247e74f'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "club_profile"
SET "fka_team_slug" = 'tsv-1860-munchen'
WHERE "organization_id" = '227fcece-653b-476d-ad2e-1f6cdfa45b5a'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "club_profile"
SET "fka_team_slug" = 'sogndal-fotball'
WHERE "organization_id" = '8a02b45e-cacc-41ee-9226-3b9b28a0a50a'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "club_profile"
SET "fka_team_slug" = 'bb-bodrumspor'
WHERE "organization_id" = '8c865943-4711-40fa-a43a-39fa75c53b0b'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "club_profile"
SET "fka_team_slug" = 'oh-leuven'
WHERE "organization_id" = 'af027ae4-6540-40cf-af37-708eb7cfae19'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "club_profile"
SET "fka_team_slug" = 'feyenoord'
WHERE "organization_id" = 'd20cedd9-a266-4328-afd3-5366511edefa'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "club_profile"
SET "fka_team_slug" = 'fc-twente'
WHERE "organization_id" = '00764d45-1deb-497e-b83e-72a486d062ac'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "club_profile"
SET "fka_team_slug" = 'willem-ii'
WHERE "organization_id" = 'e04fe2e8-1781-42e4-9e99-014f4643df0a'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "club_profile"
SET "fka_team_slug" = 'sc-cambuur'
WHERE "organization_id" = '4e91cbab-a49a-4916-b604-8d0bc91e1d22'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "club_profile"
SET "fka_team_slug" = 'vitesse'
WHERE "organization_id" = 'e06e199a-4181-4e3a-9804-df5154dcfaa1'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "club_profile"
SET "fka_team_slug" = 'roda-jc'
WHERE "organization_id" = '9d362d67-c8cd-4474-97a9-475a31490f7a'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "club_profile"
SET "fka_team_slug" = 'de-graafschap'
WHERE "organization_id" = '7ddd7a95-383a-458c-a568-3f6d1aff3910'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "club_profile"
SET "fka_team_slug" = 'vitoria-sc'
WHERE "organization_id" = 'd6035630-4a53-488f-96b0-1a7b1ed6f61f'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "club_profile"
SET "fka_team_slug" = 'vvv-venlo'
WHERE "organization_id" = '7f9e6926-6d73-4819-8dd9-239037e5d28a'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "club_profile"
SET "fka_team_slug" = 'ssc-bari'
WHERE "organization_id" = 'f52382df-f958-488e-a094-ea4640fb63ab'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "club_profile"
SET "fka_team_slug" = 'como-1907'
WHERE "organization_id" = 'd34fe4e6-ccbc-4973-a8e2-4f814d02c9c9'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "club_profile"
SET "fka_team_slug" = 'stade-brestois'
WHERE "organization_id" = '389f2f89-cf6d-458d-a045-1304ef78af31'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "club_profile"
SET "fka_team_slug" = 'sc-paderborn'
WHERE "organization_id" = 'c76325ea-2053-4d0d-a71d-6c10da52621e'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "club_profile"
SET "fka_team_slug" = 'clermont-foot'
WHERE "organization_id" = '9d571814-55ae-4be6-98b4-0e3faa07784a'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "club_profile"
SET "fka_team_slug" = 'brescia-calcio'
WHERE "organization_id" = 'feb18d53-73ee-49f0-91da-286ff57543f5'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "club_profile"
SET "fka_team_slug" = 'carrarese-calcio'
WHERE "organization_id" = '1f8bcc58-93f7-41d4-b179-eb8673bdf2a3'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "club_profile"
SET "fka_team_slug" = 'sv-elversberg'
WHERE "organization_id" = 'fd400d85-3760-4445-8ca9-4d5b11b71e3a'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "club_profile"
SET "fka_team_slug" = '1-fc-heidenheim'
WHERE "organization_id" = 'f7a6f8f0-594d-4d9c-874f-162e968eb82d'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint

-- 4) Catalog aliases for FKA names
-- Only for organizations that exist: on a fresh database these ids are absent.
INSERT INTO "catalog_label" ("entity_type", "entity_id", "locale", "kind", "text", "source")
SELECT v."entity_type"::"catalog_entity_type", v."entity_id"::uuid, v."locale"::"label_locale",
       v."kind"::"label_kind", v."text", v."source"::"label_source"
FROM (VALUES
  ('club', '4431de14-6235-4d97-82ae-1b4c19d6b22c', 'en', 'alias', 'Royale Union Saint-Gilloise', 'admin'),
  ('club', '34540340-5eb7-4e70-beea-70dc57cbb0a8', 'en', 'alias', 'AFC Ajax', 'admin'),
  ('club', '042cb666-233d-408a-8a47-28c1eba3a29b', 'en', 'alias', 'Real Betis', 'admin'),
  ('club', '287894b1-631d-4b83-bb54-203a80e86286', 'en', 'alias', 'RCD Espanyol', 'admin'),
  ('club', 'a586762a-b325-4aa8-bdad-31ca5c30b613', 'en', 'alias', '1. FC Nürnberg', 'admin'),
  ('club', '2b8f247d-d0b3-470a-8d2a-538f38e08615', 'en', 'alias', 'Gazélec Ajaccio', 'admin'),
  ('club', 'c2da4dd0-35be-40e1-8499-7d3f0cd287cf', 'en', 'alias', 'Milton Keynes Dons', 'admin'),
  ('club', '227fcece-653b-476d-ad2e-1f6cdfa45b5a', 'en', 'alias', 'TSV 1860 München', 'admin'),
  ('club', '8c865943-4711-40fa-a43a-39fa75c53b0b', 'en', 'alias', 'Bodrumspor', 'admin'),
  ('club', 'd20cedd9-a266-4328-afd3-5366511edefa', 'en', 'alias', 'Feyenoord', 'admin'),
  ('club', '00764d45-1deb-497e-b83e-72a486d062ac', 'en', 'alias', 'FC Twente', 'admin'),
  ('club', 'e04fe2e8-1781-42e4-9e99-014f4643df0a', 'en', 'alias', 'Willem II', 'admin'),
  ('club', '4e91cbab-a49a-4916-b604-8d0bc91e1d22', 'en', 'alias', 'SC Cambuur', 'admin'),
  ('club', 'e06e199a-4181-4e3a-9804-df5154dcfaa1', 'en', 'alias', 'Vitesse', 'admin'),
  ('club', '9d362d67-c8cd-4474-97a9-475a31490f7a', 'en', 'alias', 'Roda JC', 'admin'),
  ('club', '7ddd7a95-383a-458c-a568-3f6d1aff3910', 'en', 'alias', 'De Graafschap', 'admin'),
  ('club', 'd6035630-4a53-488f-96b0-1a7b1ed6f61f', 'en', 'alias', 'Vitória Guimarães', 'admin'),
  ('club', '7f9e6926-6d73-4819-8dd9-239037e5d28a', 'en', 'alias', 'VVV-Venlo', 'admin'),
  ('club', 'f52382df-f958-488e-a094-ea4640fb63ab', 'en', 'alias', 'SSC Bari', 'admin'),
  ('club', 'd34fe4e6-ccbc-4973-a8e2-4f814d02c9c9', 'en', 'alias', 'Como 1907', 'admin'),
  ('club', '389f2f89-cf6d-458d-a045-1304ef78af31', 'en', 'alias', 'Stade Brestois 29', 'admin'),
  ('club', 'c76325ea-2053-4d0d-a71d-6c10da52621e', 'en', 'alias', 'SC Paderborn 07', 'admin'),
  ('club', '9d571814-55ae-4be6-98b4-0e3faa07784a', 'en', 'alias', 'Clermont Foot 63', 'admin'),
  ('club', 'feb18d53-73ee-49f0-91da-286ff57543f5', 'en', 'alias', 'Brescia Calcio', 'admin'),
  ('club', 'fd400d85-3760-4445-8ca9-4d5b11b71e3a', 'en', 'alias', 'SV 07 Elversberg', 'admin'),
  ('club', 'f7a6f8f0-594d-4d9c-874f-162e968eb82d', 'en', 'alias', '1. FC Heidenheim 1846', 'admin')
) AS v("entity_type", "entity_id", "locale", "kind", "text", "source")
WHERE EXISTS (SELECT 1 FROM "organization" o WHERE o."id" = v."entity_id"::uuid)
ON CONFLICT ("entity_type", "entity_id", "locale", "text") WHERE "kind" = 'alias' DO NOTHING;
