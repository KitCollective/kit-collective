-- Manual FKA mapping, continued: more missing_club with a unique first-team slug.
-- Additive and idempotent. No rows are deleted. No placeholders or wrong-country orgs.
--
-- Down (excerpt):
--   UPDATE "club_profile" SET fka_team_slug = NULL WHERE organization_id IN (
--     '9bde4d98-2a94-496f-ae0d-2bbfc4123950',
--     '1478832e-3147-4bed-a17c-27d57e77a8b2',
--     '7ef50dcd-5a51-42e8-b43d-0fdf5187ed03',
--     '53fd9f66-afae-4b86-a6dd-c09ef96d3711',
--     'ce517800-1b7f-4376-92a9-eea4210dac87',
--     '47ce15db-8a05-4a93-8651-5355e3ec61ee',
--     '7f0ba781-e631-44e7-969d-b0e141c15005',
--     '53a148f2-4538-4fd7-90fd-4bca80f9c495',
--     'b7b96223-f99d-44db-aad6-823a7beca591',
--     '049792b7-0fb1-415e-a6d6-77659c04e6f0',
--     '16afeb6b-6212-4c6a-9ee4-30a15ad45c30',
--     '89d7e232-5bba-4c07-a593-8ed4e9030975',
--     'c2cb9d39-7722-4a6d-9ea9-2bacb9267a02',
--     '39fa8ab9-a42c-4674-b2ec-3e82f6b25b70',
--     '8661d12b-6f7e-41a7-8311-8e988fba474a',
--     '34864582-21bc-47af-bb65-3e55af6f4dfd',
--     'bb82616c-5552-48a3-8ce9-358b0a54c60a',
--     '3a8612a9-58a0-4a70-a563-94c624374468',
--     '4334ffad-b017-47b8-9648-cddbc47aaf1e',
--     '48570fa8-e05b-48d2-abd0-f188375a1bec',
--     '7307193f-409b-4346-a370-42d3b6234752',
--     'ae4e6bc7-c014-4c97-8d18-552617ee0167',
--     'd9548d2c-7e40-4987-880d-e58ebebfe83e',
--     '9b37d917-d4e6-4e93-98db-9bf2ce71272a',
--     '8302fedc-4ff9-4863-b88c-eec6ea2292e3',
--     '1ba88ac0-0930-4291-9852-8879ea7da136',
--     'aa463465-ff37-4d15-a11e-9d22a544e44e',
--     'e237d06a-978b-4618-98d2-2362891ba352',
--     '6178a8e9-38bd-4279-895d-eb7f1ae96982',
--     'c3ceb512-55e0-4336-823a-9b967ab93f75'
--   );

-- missing_club: FKA slug on existing organizations (high confidence only)
UPDATE "club_profile"
SET "fka_team_slug" = 'kv-mechelen'
WHERE "organization_id" = '9bde4d98-2a94-496f-ae0d-2bbfc4123950'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "club_profile"
SET "fka_team_slug" = 'jahn-regensburg'
WHERE "organization_id" = '1478832e-3147-4bed-a17c-27d57e77a8b2'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "club_profile"
SET "fka_team_slug" = 'ssv-ulm'
WHERE "organization_id" = '7ef50dcd-5a51-42e8-b43d-0fdf5187ed03'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "club_profile"
SET "fka_team_slug" = 'naestved-bk'
WHERE "organization_id" = '53fd9f66-afae-4b86-a6dd-c09ef96d3711'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "club_profile"
SET "fka_team_slug" = 'hercules-cf'
WHERE "organization_id" = 'ce517800-1b7f-4376-92a9-eea4210dac87'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "club_profile"
SET "fka_team_slug" = 'ud-almeria'
WHERE "organization_id" = '47ce15db-8a05-4a93-8651-5355e3ec61ee'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "club_profile"
SET "fka_team_slug" = 'llagostera'
WHERE "organization_id" = '7f0ba781-e631-44e7-969d-b0e141c15005'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "club_profile"
SET "fka_team_slug" = 'chamois-niortais'
WHERE "organization_id" = '53a148f2-4538-4fd7-90fd-4bca80f9c495'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "club_profile"
SET "fka_team_slug" = 'es-troyes-ac'
WHERE "organization_id" = 'b7b96223-f99d-44db-aad6-823a7beca591'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "club_profile"
SET "fka_team_slug" = 'fc-chambly'
WHERE "organization_id" = '049792b7-0fb1-415e-a6d6-77659c04e6f0'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "club_profile"
SET "fka_team_slug" = 'stade-lavallois-mayenne-fc'
WHERE "organization_id" = '16afeb6b-6212-4c6a-9ee4-30a15ad45c30'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "club_profile"
SET "fka_team_slug" = 'us-boulogne-co'
WHERE "organization_id" = '89d7e232-5bba-4c07-a593-8ed4e9030975'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "club_profile"
SET "fka_team_slug" = 'valenciennes-fc'
WHERE "organization_id" = 'c2cb9d39-7722-4a6d-9ea9-2bacb9267a02'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "club_profile"
SET "fka_team_slug" = 'bristol-city'
WHERE "organization_id" = '39fa8ab9-a42c-4674-b2ec-3e82f6b25b70'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "club_profile"
SET "fka_team_slug" = 'asd-nocerina'
WHERE "organization_id" = '8661d12b-6f7e-41a7-8311-8e988fba474a'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "club_profile"
SET "fka_team_slug" = 'piacenza-calcio-1919'
WHERE "organization_id" = '34864582-21bc-47af-bb65-3e55af6f4dfd'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "club_profile"
SET "fka_team_slug" = 'psv'
WHERE "organization_id" = 'bb82616c-5552-48a3-8ce9-358b0a54c60a'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "club_profile"
SET "fka_team_slug" = 'avs-futebol-sad'
WHERE "organization_id" = '3a8612a9-58a0-4a70-a563-94c624374468'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "club_profile"
SET "fka_team_slug" = 'boavista'
WHERE "organization_id" = '4334ffad-b017-47b8-9648-cddbc47aaf1e'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "club_profile"
SET "fka_team_slug" = 'portimonense'
WHERE "organization_id" = '48570fa8-e05b-48d2-abd0-f188375a1bec'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "club_profile"
SET "fka_team_slug" = 'istanbul-basaksehir'
WHERE "organization_id" = '7307193f-409b-4346-a370-42d3b6234752'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "club_profile"
SET "fka_team_slug" = 'besiktas'
WHERE "organization_id" = 'ae4e6bc7-c014-4c97-8d18-552617ee0167'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "club_profile"
SET "fka_team_slug" = 'genclerbirligi-sk'
WHERE "organization_id" = 'd9548d2c-7e40-4987-880d-e58ebebfe83e'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "club_profile"
SET "fka_team_slug" = 'kayseri-erciyesspor'
WHERE "organization_id" = '9b37d917-d4e6-4e93-98db-9bf2ce71272a'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "club_profile"
SET "fka_team_slug" = 'mersin-idman-yurdu'
WHERE "organization_id" = '8302fedc-4ff9-4863-b88c-eec6ea2292e3'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "club_profile"
SET "fka_team_slug" = 'kv-oostende'
WHERE "organization_id" = '1ba88ac0-0930-4291-9852-8879ea7da136'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "club_profile"
SET "fka_team_slug" = 'raec-mons'
WHERE "organization_id" = 'aa463465-ff37-4d15-a11e-9d22a544e44e'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "club_profile"
SET "fka_team_slug" = 'royal-excel-mouscron'
WHERE "organization_id" = 'e237d06a-978b-4618-98d2-2362891ba352'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "club_profile"
SET "fka_team_slug" = 'lierse-sk'
WHERE "organization_id" = '6178a8e9-38bd-4279-895d-eb7f1ae96982'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint
UPDATE "club_profile"
SET "fka_team_slug" = 'portogruaro'
WHERE "organization_id" = 'c3ceb512-55e0-4336-823a-9b967ab93f75'
  AND "fka_team_slug" IS NULL;
--> statement-breakpoint

-- Only for organizations that exist: on a fresh database these ids are absent.
INSERT INTO "catalog_label" ("entity_type", "entity_id", "locale", "kind", "text", "source")
SELECT v."entity_type"::"catalog_entity_type", v."entity_id"::uuid, v."locale"::"label_locale",
       v."kind"::"label_kind", v."text", v."source"::"label_source"
FROM (VALUES
  ('club', '9bde4d98-2a94-496f-ae0d-2bbfc4123950', 'en', 'alias', 'KV Mechelen', 'admin'),
  ('club', '1478832e-3147-4bed-a17c-27d57e77a8b2', 'en', 'alias', 'SSV Jahn Regensburg', 'admin'),
  ('club', '7ef50dcd-5a51-42e8-b43d-0fdf5187ed03', 'en', 'alias', 'SSV Ulm 1846', 'admin'),
  ('club', 'ce517800-1b7f-4376-92a9-eea4210dac87', 'en', 'alias', 'Hércules CF', 'admin'),
  ('club', '47ce15db-8a05-4a93-8651-5355e3ec61ee', 'en', 'alias', 'UD Almería', 'admin'),
  ('club', '7f0ba781-e631-44e7-969d-b0e141c15005', 'en', 'alias', 'UE Llagostera', 'admin'),
  ('club', '53a148f2-4538-4fd7-90fd-4bca80f9c495', 'en', 'alias', 'Chamois Niortais', 'admin'),
  ('club', 'b7b96223-f99d-44db-aad6-823a7beca591', 'en', 'alias', 'ESTAC Troyes', 'admin'),
  ('club', '049792b7-0fb1-415e-a6d6-77659c04e6f0', 'en', 'alias', 'FC Chambly', 'admin'),
  ('club', '16afeb6b-6212-4c6a-9ee4-30a15ad45c30', 'en', 'alias', 'Stade Lavallois', 'admin'),
  ('club', '89d7e232-5bba-4c07-a593-8ed4e9030975', 'en', 'alias', 'US Boulogne', 'admin'),
  ('club', '8661d12b-6f7e-41a7-8311-8e988fba474a', 'en', 'alias', 'ASG Nocerina', 'admin'),
  ('club', '34864582-21bc-47af-bb65-3e55af6f4dfd', 'en', 'alias', 'Piacenza Calcio 1919', 'admin'),
  ('club', 'bb82616c-5552-48a3-8ce9-358b0a54c60a', 'en', 'alias', 'PSV', 'admin'),
  ('club', '3a8612a9-58a0-4a70-a563-94c624374468', 'en', 'alias', 'AVS Futebol SAD', 'admin'),
  ('club', '4334ffad-b017-47b8-9648-cddbc47aaf1e', 'en', 'alias', 'Boavista', 'admin'),
  ('club', '48570fa8-e05b-48d2-abd0-f188375a1bec', 'en', 'alias', 'Portimonense', 'admin'),
  ('club', '7307193f-409b-4346-a370-42d3b6234752', 'en', 'alias', 'İstanbul Başakşehir', 'admin'),
  ('club', 'ae4e6bc7-c014-4c97-8d18-552617ee0167', 'en', 'alias', 'Beşiktaş JK', 'admin'),
  ('club', 'd9548d2c-7e40-4987-880d-e58ebebfe83e', 'en', 'alias', 'Gençlerbirliği', 'admin'),
  ('club', '8302fedc-4ff9-4863-b88c-eec6ea2292e3', 'en', 'alias', 'Mersin İdman Yurdu', 'admin'),
  ('club', '1ba88ac0-0930-4291-9852-8879ea7da136', 'en', 'alias', 'KV Oostende', 'admin'),
  ('club', 'aa463465-ff37-4d15-a11e-9d22a544e44e', 'en', 'alias', 'RAEC Mons', 'admin'),
  ('club', 'e237d06a-978b-4618-98d2-2362891ba352', 'en', 'alias', 'Royal Excel Mouscron', 'admin'),
  ('club', '6178a8e9-38bd-4279-895d-eb7f1ae96982', 'en', 'alias', 'Lierse SK', 'admin'),
  ('club', 'c3ceb512-55e0-4336-823a-9b967ab93f75', 'en', 'alias', 'Portogruaro', 'admin')
) AS v("entity_type", "entity_id", "locale", "kind", "text", "source")
WHERE EXISTS (SELECT 1 FROM "organization" o WHERE o."id" = v."entity_id"::uuid)
ON CONFLICT ("entity_type", "entity_id", "locale", "text") WHERE "kind" = 'alias' DO NOTHING;
