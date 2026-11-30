-- Map FKA slugs for national teams at Euro 2004, World Cup 2006, Euro 2008, Euro 2012, World Cup 2010
-- and World Cup 2014 (development). Creates missing nations and countries that are not in the catalog:
-- North Korea (KP / PRK), Trinidad and Tobago (TT / TRI), Serbia and Montenegro (CS / SCG,
-- the FIFA period 2003-2006, last finals World Cup 2006).
-- FKA slugs are verified as exact slug_team in source_url (kit/gk_kit, not ignored):
-- czech-republic (not czechia), turkiye (not turkey), ireland, usa, ivory-coast,
-- bosnia-and-herzegovina, south-korea, north-korea, serbia-and-montenegro (separate from serbia).
-- Denmark is already mapped (denmark / t199) and is not touched.
-- Additive and idempotent.
--
-- Down: delete the three new national_team rows and their country rows, and reset
--   fka_team_slug on the 52 existing profiles that are set here.

-- The three missing countries and their teams are added only to a filled catalog. An empty database
-- has no national teams, and nothing below then matches.
INSERT INTO "country" ("id", "iso3166", "iso3166_alpha3", "iso3166_numeric", "fifa", "ioc")
SELECT '170a5d5a-67fe-4025-a62b-2c00c0c6c1be', 'KP', 'PRK', '408', 'PRK', 'PRK'
WHERE NOT EXISTS (SELECT 1 FROM "country" WHERE "iso3166" = 'KP')
  AND EXISTS (SELECT 1 FROM "national_team");
--> statement-breakpoint
INSERT INTO "country" ("id", "iso3166", "iso3166_alpha3", "iso3166_numeric", "fifa", "ioc")
SELECT '60c8310e-b341-43e6-9735-75189830e342', 'TT', 'TTO', '780', 'TRI', 'TTO'
WHERE NOT EXISTS (SELECT 1 FROM "country" WHERE "iso3166" = 'TT')
  AND EXISTS (SELECT 1 FROM "national_team");
--> statement-breakpoint
INSERT INTO "country" ("id", "iso3166", "iso3166_alpha3", "iso3166_numeric", "fifa", "ioc", "valid_from", "valid_to")
SELECT 'f6912e2b-18bd-46ce-b043-f3c518a20c08', 'CS', 'SCG', '891', 'SCG', 'SCG', DATE '2003-02-04', DATE '2006-06-05'
WHERE NOT EXISTS (SELECT 1 FROM "country" WHERE "iso3166" = 'CS')
  AND EXISTS (SELECT 1 FROM "national_team");
--> statement-breakpoint

INSERT INTO "catalog_label" ("entity_type", "entity_id", "kind", "locale", "source", "text")
SELECT 'country', c.id, 'label', 'en', 'admin', 'North Korea'
FROM "country" c
WHERE c.iso3166 = 'KP'
  AND NOT EXISTS (
    SELECT 1 FROM "catalog_label" cl
    WHERE cl.entity_type = 'country' AND cl.entity_id = c.id AND cl.kind = 'label' AND cl.locale = 'en'
  );
--> statement-breakpoint
INSERT INTO "catalog_label" ("entity_type", "entity_id", "kind", "locale", "source", "text")
SELECT 'country', c.id, 'label', 'da', 'admin', 'Nordkorea'
FROM "country" c
WHERE c.iso3166 = 'KP'
  AND NOT EXISTS (
    SELECT 1 FROM "catalog_label" cl
    WHERE cl.entity_type = 'country' AND cl.entity_id = c.id AND cl.kind = 'label' AND cl.locale = 'da'
  );
--> statement-breakpoint

INSERT INTO "catalog_label" ("entity_type", "entity_id", "kind", "locale", "source", "text")
SELECT 'country', c.id, 'label', 'en', 'admin', 'Trinidad and Tobago'
FROM "country" c
WHERE c.iso3166 = 'TT'
  AND NOT EXISTS (
    SELECT 1 FROM "catalog_label" cl
    WHERE cl.entity_type = 'country' AND cl.entity_id = c.id AND cl.kind = 'label' AND cl.locale = 'en'
  );
--> statement-breakpoint
INSERT INTO "catalog_label" ("entity_type", "entity_id", "kind", "locale", "source", "text")
SELECT 'country', c.id, 'label', 'da', 'admin', 'Trinidad og Tobago'
FROM "country" c
WHERE c.iso3166 = 'TT'
  AND NOT EXISTS (
    SELECT 1 FROM "catalog_label" cl
    WHERE cl.entity_type = 'country' AND cl.entity_id = c.id AND cl.kind = 'label' AND cl.locale = 'da'
  );
--> statement-breakpoint

INSERT INTO "catalog_label" ("entity_type", "entity_id", "kind", "locale", "source", "text")
SELECT 'country', c.id, 'label', 'en', 'admin', 'Serbia and Montenegro'
FROM "country" c
WHERE c.iso3166 = 'CS'
  AND NOT EXISTS (
    SELECT 1 FROM "catalog_label" cl
    WHERE cl.entity_type = 'country' AND cl.entity_id = c.id AND cl.kind = 'label' AND cl.locale = 'en'
  );
--> statement-breakpoint
INSERT INTO "catalog_label" ("entity_type", "entity_id", "kind", "locale", "source", "text")
SELECT 'country', c.id, 'label', 'da', 'admin', 'Serbien og Montenegro'
FROM "country" c
WHERE c.iso3166 = 'CS'
  AND NOT EXISTS (
    SELECT 1 FROM "catalog_label" cl
    WHERE cl.entity_type = 'country' AND cl.entity_id = c.id AND cl.kind = 'label' AND cl.locale = 'da'
  );
--> statement-breakpoint

INSERT INTO "national_team" ("id", "country_id", "gender", "founded_on", "valid_from", "valid_to")
SELECT '4f1a4e3c-e4a0-497a-8880-0371f260cf97', c.id, 'men', NULL, NULL, NULL
FROM "country" c
WHERE c.iso3166 = 'KP'
  AND NOT EXISTS (
    SELECT 1 FROM "national_team" nt WHERE nt.country_id = c.id AND nt.gender = 'men'
  );
--> statement-breakpoint

INSERT INTO "national_team" ("id", "country_id", "gender", "founded_on", "valid_from", "valid_to")
SELECT 'e561839a-9bd3-40ce-9c39-52fd00208f5a', c.id, 'men', NULL, NULL, NULL
FROM "country" c
WHERE c.iso3166 = 'TT'
  AND NOT EXISTS (
    SELECT 1 FROM "national_team" nt WHERE nt.country_id = c.id AND nt.gender = 'men'
  );
--> statement-breakpoint

INSERT INTO "national_team" ("id", "country_id", "gender", "founded_on", "valid_from", "valid_to")
SELECT 'f7406d30-8379-4d11-8373-e873f484d807', c.id, 'men', NULL, DATE '2003-02-04', DATE '2006-07-09'
FROM "country" c
WHERE c.iso3166 = 'CS'
  AND NOT EXISTS (
    SELECT 1 FROM "national_team" nt WHERE nt.country_id = c.id AND nt.gender = 'men'
  );
--> statement-breakpoint

INSERT INTO "catalog_label" ("entity_type", "entity_id", "kind", "locale", "source", "text")
SELECT 'national_team', nt.id, 'label', 'en', 'admin', 'North Korea'
FROM "national_team" nt
JOIN "country" c ON c.id = nt.country_id
WHERE c.iso3166 = 'KP' AND nt.gender = 'men'
  AND NOT EXISTS (
    SELECT 1 FROM "catalog_label" cl
    WHERE cl.entity_type = 'national_team' AND cl.entity_id = nt.id AND cl.kind = 'label' AND cl.locale = 'en'
  );
--> statement-breakpoint
INSERT INTO "catalog_label" ("entity_type", "entity_id", "kind", "locale", "source", "text")
SELECT 'national_team', nt.id, 'label', 'da', 'admin', 'Nordkorea'
FROM "national_team" nt
JOIN "country" c ON c.id = nt.country_id
WHERE c.iso3166 = 'KP' AND nt.gender = 'men'
  AND NOT EXISTS (
    SELECT 1 FROM "catalog_label" cl
    WHERE cl.entity_type = 'national_team' AND cl.entity_id = nt.id AND cl.kind = 'label' AND cl.locale = 'da'
  );
--> statement-breakpoint

INSERT INTO "catalog_label" ("entity_type", "entity_id", "kind", "locale", "source", "text")
SELECT 'national_team', nt.id, 'label', 'en', 'admin', 'Trinidad and Tobago'
FROM "national_team" nt
JOIN "country" c ON c.id = nt.country_id
WHERE c.iso3166 = 'TT' AND nt.gender = 'men'
  AND NOT EXISTS (
    SELECT 1 FROM "catalog_label" cl
    WHERE cl.entity_type = 'national_team' AND cl.entity_id = nt.id AND cl.kind = 'label' AND cl.locale = 'en'
  );
--> statement-breakpoint
INSERT INTO "catalog_label" ("entity_type", "entity_id", "kind", "locale", "source", "text")
SELECT 'national_team', nt.id, 'label', 'da', 'admin', 'Trinidad og Tobago'
FROM "national_team" nt
JOIN "country" c ON c.id = nt.country_id
WHERE c.iso3166 = 'TT' AND nt.gender = 'men'
  AND NOT EXISTS (
    SELECT 1 FROM "catalog_label" cl
    WHERE cl.entity_type = 'national_team' AND cl.entity_id = nt.id AND cl.kind = 'label' AND cl.locale = 'da'
  );
--> statement-breakpoint

INSERT INTO "catalog_label" ("entity_type", "entity_id", "kind", "locale", "source", "text")
SELECT 'national_team', nt.id, 'label', 'en', 'admin', 'Serbia and Montenegro'
FROM "national_team" nt
JOIN "country" c ON c.id = nt.country_id
WHERE c.iso3166 = 'CS' AND nt.gender = 'men'
  AND NOT EXISTS (
    SELECT 1 FROM "catalog_label" cl
    WHERE cl.entity_type = 'national_team' AND cl.entity_id = nt.id AND cl.kind = 'label' AND cl.locale = 'en'
  );
--> statement-breakpoint
INSERT INTO "catalog_label" ("entity_type", "entity_id", "kind", "locale", "source", "text")
SELECT 'national_team', nt.id, 'label', 'da', 'admin', 'Serbien og Montenegro'
FROM "national_team" nt
JOIN "country" c ON c.id = nt.country_id
WHERE c.iso3166 = 'CS' AND nt.gender = 'men'
  AND NOT EXISTS (
    SELECT 1 FROM "catalog_label" cl
    WHERE cl.entity_type = 'national_team' AND cl.entity_id = nt.id AND cl.kind = 'label' AND cl.locale = 'da'
  );
--> statement-breakpoint

UPDATE "national_team_profile" ntp
SET "fka_team_slug" = 'north-korea'
FROM "national_team" nt
JOIN "country" c ON c.id = nt.country_id
WHERE ntp.organization_id = nt.id
  AND c.iso3166 = 'KP' AND nt.gender = 'men'
  AND ntp.fka_team_slug IS NULL;
--> statement-breakpoint

UPDATE "national_team_profile" ntp
SET "fka_team_slug" = 'trinidad-and-tobago'
FROM "national_team" nt
JOIN "country" c ON c.id = nt.country_id
WHERE ntp.organization_id = nt.id
  AND c.iso3166 = 'TT' AND nt.gender = 'men'
  AND ntp.fka_team_slug IS NULL;
--> statement-breakpoint

UPDATE "national_team_profile" ntp
SET "fka_team_slug" = 'serbia-and-montenegro'
FROM "national_team" nt
JOIN "country" c ON c.id = nt.country_id
WHERE ntp.organization_id = nt.id
  AND c.iso3166 = 'CS' AND nt.gender = 'men'
  AND ntp.fka_team_slug IS NULL;
--> statement-breakpoint
UPDATE "national_team_profile"
SET "fka_team_slug" = 'algeria'
WHERE "organization_id" = '0bbee6f8-6e31-4ac6-a7c0-c8000740952f'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "national_team_profile"
SET "fka_team_slug" = 'angola'
WHERE "organization_id" = '3d085a3a-790b-4761-90c1-77743426718e'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "national_team_profile"
SET "fka_team_slug" = 'argentina'
WHERE "organization_id" = '53d7aff7-d0c1-43f9-aa91-3cfd95e75c38'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "national_team_profile"
SET "fka_team_slug" = 'australia'
WHERE "organization_id" = 'b1449ac2-b6be-476c-a904-40d019a149a0'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "national_team_profile"
SET "fka_team_slug" = 'austria'
WHERE "organization_id" = 'a5ac2ed1-787c-457c-bcba-3bebf961fd31'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "national_team_profile"
SET "fka_team_slug" = 'belgium'
WHERE "organization_id" = '5c6d206c-d816-47eb-b8ec-b07471922b03'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "national_team_profile"
SET "fka_team_slug" = 'bosnia-and-herzegovina'
WHERE "organization_id" = '964adfb2-d43e-438b-9985-c14c67bffebd'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "national_team_profile"
SET "fka_team_slug" = 'brazil'
WHERE "organization_id" = '854501b4-bee3-48dd-b738-3e7124758a51'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "national_team_profile"
SET "fka_team_slug" = 'bulgaria'
WHERE "organization_id" = '2d69037e-b79a-4a82-af3c-84ecb548da92'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "national_team_profile"
SET "fka_team_slug" = 'cameroon'
WHERE "organization_id" = '35a264b2-bd50-43f2-94e8-ef8db9205f77'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "national_team_profile"
SET "fka_team_slug" = 'chile'
WHERE "organization_id" = '8381716c-95ce-4f60-be2f-b9ebf3bb6b4d'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "national_team_profile"
SET "fka_team_slug" = 'colombia'
WHERE "organization_id" = 'f75cf11e-8843-42ce-897d-58c551b34b59'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "national_team_profile"
SET "fka_team_slug" = 'costa-rica'
WHERE "organization_id" = '9a788732-2034-45e3-8dec-ae03d36c1f71'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "national_team_profile"
SET "fka_team_slug" = 'croatia'
WHERE "organization_id" = 'd327589c-87d3-4569-8cf0-192cacba98cf'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "national_team_profile"
SET "fka_team_slug" = 'czech-republic'
WHERE "organization_id" = 'e52ebac6-446a-4d5e-b3f8-1e7286caa0b8'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "national_team_profile"
SET "fka_team_slug" = 'ecuador'
WHERE "organization_id" = '63a5024b-ca32-4cdf-b054-5e31831cf1d0'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "national_team_profile"
SET "fka_team_slug" = 'england'
WHERE "organization_id" = 'f6fbe422-f7f1-4849-9fe7-1736599e5258'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "national_team_profile"
SET "fka_team_slug" = 'france'
WHERE "organization_id" = '286bcb26-00a2-4419-87c6-70ce0f501bb1'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "national_team_profile"
SET "fka_team_slug" = 'germany'
WHERE "organization_id" = '632bd9c4-958d-40ae-868c-2073c1ce84ac'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "national_team_profile"
SET "fka_team_slug" = 'ghana'
WHERE "organization_id" = 'bf2ec14a-dd01-4d2a-b0f5-43bf3bd7b379'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "national_team_profile"
SET "fka_team_slug" = 'greece'
WHERE "organization_id" = '0d53bbc6-dfbd-4f9d-b7b0-dc26ba23c087'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "national_team_profile"
SET "fka_team_slug" = 'honduras'
WHERE "organization_id" = '782f8830-6a3c-4022-8e28-08531ece0239'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "national_team_profile"
SET "fka_team_slug" = 'iran'
WHERE "organization_id" = 'ba75fdac-7b5a-4f96-9cf3-85012fdc129c'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "national_team_profile"
SET "fka_team_slug" = 'italy'
WHERE "organization_id" = 'e03f8d91-5d0d-4743-b417-356db8a06e2b'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "national_team_profile"
SET "fka_team_slug" = 'ivory-coast'
WHERE "organization_id" = '4c1b52ec-9e88-4718-a406-6d3b7a5b024c'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "national_team_profile"
SET "fka_team_slug" = 'japan'
WHERE "organization_id" = 'bc734236-9f41-410f-bc7d-3c432d3b6107'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "national_team_profile"
SET "fka_team_slug" = 'latvia'
WHERE "organization_id" = '7188c254-63b8-4944-a75b-54acc8c067ef'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "national_team_profile"
SET "fka_team_slug" = 'mexico'
WHERE "organization_id" = '42b79429-679d-469e-bd5b-e46f6d47d78c'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "national_team_profile"
SET "fka_team_slug" = 'netherlands'
WHERE "organization_id" = '86d8b112-0096-4eaf-b843-79123f6be80c'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "national_team_profile"
SET "fka_team_slug" = 'new-zealand'
WHERE "organization_id" = '49c4b312-1091-4c57-9648-d46102b8cac7'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "national_team_profile"
SET "fka_team_slug" = 'nigeria'
WHERE "organization_id" = '131ecc78-6364-40bf-b164-7d2fd91acf97'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "national_team_profile"
SET "fka_team_slug" = 'paraguay'
WHERE "organization_id" = '819a6b7b-2ea6-4c81-89f4-9ee9cb9124f0'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "national_team_profile"
SET "fka_team_slug" = 'poland'
WHERE "organization_id" = '68063a76-9d18-41d5-91ef-caea94c6c3c7'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "national_team_profile"
SET "fka_team_slug" = 'portugal'
WHERE "organization_id" = 'eaa37311-1d03-429d-952c-1bac58425ff5'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "national_team_profile"
SET "fka_team_slug" = 'ireland'
WHERE "organization_id" = '40f6f1a1-2602-41f1-943d-99ce883c9b33'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "national_team_profile"
SET "fka_team_slug" = 'romania'
WHERE "organization_id" = '71a4ec4e-0281-49d2-9c33-25718f43532a'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "national_team_profile"
SET "fka_team_slug" = 'russia'
WHERE "organization_id" = '49081c11-4d7a-4386-93e8-87113840d00b'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "national_team_profile"
SET "fka_team_slug" = 'saudi-arabia'
WHERE "organization_id" = '3144bd3e-b5c7-442d-b1d1-328097bb2e37'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "national_team_profile"
SET "fka_team_slug" = 'serbia'
WHERE "organization_id" = 'ef2f38e4-4d02-46cf-a6af-fe42771c36ea'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "national_team_profile"
SET "fka_team_slug" = 'slovakia'
WHERE "organization_id" = '0d0928d8-918d-40eb-ba91-7c31460cf749'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "national_team_profile"
SET "fka_team_slug" = 'slovenia'
WHERE "organization_id" = '78caa43c-6143-4b2d-b5d1-d2b1124a8b09'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "national_team_profile"
SET "fka_team_slug" = 'south-africa'
WHERE "organization_id" = '25869fd9-c9c5-4663-968c-d990965efd43'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "national_team_profile"
SET "fka_team_slug" = 'south-korea'
WHERE "organization_id" = 'd6a3249c-9768-48f2-8418-5679e4872bda'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "national_team_profile"
SET "fka_team_slug" = 'spain'
WHERE "organization_id" = '95b85633-71a0-4df7-b77b-b55d463620ee'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "national_team_profile"
SET "fka_team_slug" = 'sweden'
WHERE "organization_id" = '8ddf570c-36b0-4557-a3da-42e6623d9988'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "national_team_profile"
SET "fka_team_slug" = 'switzerland'
WHERE "organization_id" = 'd07c4397-9b01-41a3-a313-f5e92ce486a9'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "national_team_profile"
SET "fka_team_slug" = 'togo'
WHERE "organization_id" = '2f855656-6abf-4dda-9ff2-b86fa9ae752a'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "national_team_profile"
SET "fka_team_slug" = 'tunisia'
WHERE "organization_id" = '9c039141-93fb-4746-8e12-cd36c88cbac9'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "national_team_profile"
SET "fka_team_slug" = 'turkiye'
WHERE "organization_id" = 'b8c52472-ecfa-4490-8b78-704be96ab4a6'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "national_team_profile"
SET "fka_team_slug" = 'ukraine'
WHERE "organization_id" = '7cb4e354-b09f-4bb8-9492-6e13fe20804f'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "national_team_profile"
SET "fka_team_slug" = 'usa'
WHERE "organization_id" = 'be67cdb7-6d8e-42b5-85de-06f76c7f7559'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "national_team_profile"
SET "fka_team_slug" = 'uruguay'
WHERE "organization_id" = '2231b10b-2842-4922-9428-0730b9921b1f'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
INSERT INTO "catalog_label" ("entity_type", "entity_id", "kind", "locale", "source", "text")
SELECT 'national_team', 'e52ebac6-446a-4d5e-b3f8-1e7286caa0b8', 'alias', 'en', 'admin', 'Czech Republic'
-- Only for organizations that exist: on a fresh database these ids are absent.
WHERE EXISTS (SELECT 1 FROM "organization" WHERE "id" = 'e52ebac6-446a-4d5e-b3f8-1e7286caa0b8')
  AND NOT EXISTS (
  SELECT 1 FROM "catalog_label"
  WHERE entity_type = 'national_team' AND entity_id = 'e52ebac6-446a-4d5e-b3f8-1e7286caa0b8'
    AND kind = 'alias' AND locale = 'en' AND text = 'Czech Republic'
);
--> statement-breakpoint
INSERT INTO "catalog_label" ("entity_type", "entity_id", "kind", "locale", "source", "text")
SELECT 'national_team', '40f6f1a1-2602-41f1-943d-99ce883c9b33', 'alias', 'en', 'admin', 'Republic of Ireland'
-- Only for organizations that exist: on a fresh database these ids are absent.
WHERE EXISTS (SELECT 1 FROM "organization" WHERE "id" = '40f6f1a1-2602-41f1-943d-99ce883c9b33')
  AND NOT EXISTS (
  SELECT 1 FROM "catalog_label"
  WHERE entity_type = 'national_team' AND entity_id = '40f6f1a1-2602-41f1-943d-99ce883c9b33'
    AND kind = 'alias' AND locale = 'en' AND text = 'Republic of Ireland'
);
