-- Manual FKA mapping approved for development (national team finals and manufacturers).
-- Additive and idempotent. No rows are deleted.
-- UEFA Euro (nt-uefa-euro, fka l105) is already mapped and is not touched.
-- World Cup and World Cup (Champion) share fka id l308 and are mapped to the same competition.
--
-- Down:
--   DELETE FROM "external_ref" WHERE source = 'fka' AND entity_kind = 'competition'
--     AND external_id IN ('l308','l71','l306','l8','l23358','l555','l121','l68','l1164');
--   DELETE FROM "external_ref" WHERE source = 'fka' AND entity_kind = 'manufacturer'
--     AND external_id IN ('b1115','b516','b619','b648','b151','b144','b593');
--   DELETE FROM "catalog_label" WHERE entity_type = 'manufacturer' AND entity_id IN (
--     'd55cb687-5cc8-44c3-9772-e2b0f2af90c3','312edec5-a391-46cc-a6f0-b8a427563a7e',
--     'd1628de9-b924-49af-aea4-bc37b5b48036','8fb24369-97c2-420b-a0a4-9115d003dcdd',
--     'd54ddc9b-7e39-4920-9eb9-59828f9be8ee','f963e613-a193-4cc9-8a87-8dbf197e392a',
--     '7f56692e-4850-4489-afe2-fa5ba3369eb2');
--   DELETE FROM "manufacturer" WHERE id IN (
--     'd55cb687-5cc8-44c3-9772-e2b0f2af90c3','312edec5-a391-46cc-a6f0-b8a427563a7e',
--     'd1628de9-b924-49af-aea4-bc37b5b48036','8fb24369-97c2-420b-a0a4-9115d003dcdd',
--     'd54ddc9b-7e39-4920-9eb9-59828f9be8ee','f963e613-a193-4cc9-8a87-8dbf197e392a',
--     '7f56692e-4850-4489-afe2-fa5ba3369eb2');
--   DELETE FROM "competition" WHERE slug IN (
--     'nt-fifa-world-cup','nt-conmebol-copa-america','nt-uefa-womens-euro',
--     'nt-caf-africa-cup','nt-fifa-womens-world-cup','nt-afc-asian-cup',
--     'nt-concacaf-gold-cup','nt-fifa-confederations-cup','nt-arabian-gulf-cup');

INSERT INTO "competition" ("id", "kind", "slug", "name")
VALUES
  ('2bff5811-6f64-40e7-8ad4-4bc72113b73f', 'national_team_tournament', 'nt-fifa-world-cup', 'FIFA World Cup'),
  ('3272b329-e18d-4331-9df3-0bda7917baa3', 'national_team_tournament', 'nt-conmebol-copa-america', 'Copa América'),
  ('f011e509-0f15-4901-ac8d-1e32b7b62535', 'national_team_tournament', 'nt-uefa-womens-euro', 'UEFA Women''s Euro'),
  ('5c07d846-2c52-49d6-b635-e32ff238924c', 'national_team_tournament', 'nt-caf-africa-cup', 'Africa Cup of Nations'),
  ('785842e0-5c4f-4097-9ff3-325a4946720c', 'national_team_tournament', 'nt-fifa-womens-world-cup', 'FIFA Women''s World Cup'),
  ('30153e81-da70-42fb-a97b-079cd5ea28b8', 'national_team_tournament', 'nt-afc-asian-cup', 'AFC Asian Cup'),
  ('9a598b96-a72c-4879-817c-b519c9eb17d0', 'national_team_tournament', 'nt-concacaf-gold-cup', 'CONCACAF Gold Cup'),
  ('04a3ee24-127a-445d-9586-d6213f6c6623', 'national_team_tournament', 'nt-fifa-confederations-cup', 'FIFA Confederations Cup'),
  ('c23e3c2f-1374-4195-9c52-0d1a5424cfae', 'national_team_tournament', 'nt-arabian-gulf-cup', 'Arabian Gulf Cup')
ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "external_ref" ("source", "entity_kind", "external_id", "internal_id")
SELECT v.source, v.entity_kind, v.external_id, c."id"
FROM (VALUES
  ('fka', 'competition', 'l308', 'nt-fifa-world-cup'),
  ('fka', 'competition', 'l71', 'nt-conmebol-copa-america'),
  ('fka', 'competition', 'l306', 'nt-uefa-womens-euro'),
  ('fka', 'competition', 'l8', 'nt-caf-africa-cup'),
  ('fka', 'competition', 'l23358', 'nt-fifa-womens-world-cup'),
  ('fka', 'competition', 'l555', 'nt-afc-asian-cup'),
  ('fka', 'competition', 'l121', 'nt-concacaf-gold-cup'),
  ('fka', 'competition', 'l68', 'nt-fifa-confederations-cup'),
  ('fka', 'competition', 'l1164', 'nt-arabian-gulf-cup')
) AS v(source, entity_kind, external_id, slug)
JOIN "competition" c ON c."slug" = v.slug
ON CONFLICT ("source", "entity_kind", "external_id") DO UPDATE SET "internal_id" = EXCLUDED."internal_id";
--> statement-breakpoint
-- New manufacturers are added only to a filled catalog, so an empty database stays empty.
INSERT INTO "manufacturer" ("id")
SELECT v."id"::uuid FROM (VALUES
  ('d55cb687-5cc8-44c3-9772-e2b0f2af90c3'),
  ('312edec5-a391-46cc-a6f0-b8a427563a7e'),
  ('d1628de9-b924-49af-aea4-bc37b5b48036'),
  ('8fb24369-97c2-420b-a0a4-9115d003dcdd'),
  ('d54ddc9b-7e39-4920-9eb9-59828f9be8ee'),
  ('f963e613-a193-4cc9-8a87-8dbf197e392a'),
  ('7f56692e-4850-4489-afe2-fa5ba3369eb2')
) AS v("id")
WHERE EXISTS (SELECT 1 FROM "manufacturer")
ON CONFLICT ("id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "catalog_label" ("entity_type", "entity_id", "locale", "kind", "text", "source")
SELECT v."entity_type"::"catalog_entity_type", v."entity_id"::uuid, v."locale"::"label_locale", v."kind"::"label_kind", v."text", v."source"::"label_source"
FROM (VALUES
  ('manufacturer', 'd55cb687-5cc8-44c3-9772-e2b0f2af90c3', 'mul', 'label', 'Umbro', 'admin'),
  ('manufacturer', '312edec5-a391-46cc-a6f0-b8a427563a7e', 'mul', 'label', 'Joma', 'admin'),
  ('manufacturer', 'd1628de9-b924-49af-aea4-bc37b5b48036', 'mul', 'label', 'Lotto', 'admin'),
  ('manufacturer', '8fb24369-97c2-420b-a0a4-9115d003dcdd', 'mul', 'label', 'Marathon Sports', 'admin'),
  ('manufacturer', 'd54ddc9b-7e39-4920-9eb9-59828f9be8ee', 'mul', 'label', 'Burrda', 'admin'),
  ('manufacturer', 'f963e613-a193-4cc9-8a87-8dbf197e392a', 'mul', 'label', 'Brooks', 'admin'),
  ('manufacturer', '7f56692e-4850-4489-afe2-fa5ba3369eb2', 'mul', 'label', 'Legea', 'admin')
) AS v("entity_type", "entity_id", "locale", "kind", "text", "source")
WHERE EXISTS (SELECT 1 FROM "manufacturer" m WHERE m."id" = v."entity_id"::uuid)
ON CONFLICT ("entity_type", "entity_id", "locale") WHERE "kind" = 'label' DO NOTHING;
--> statement-breakpoint
INSERT INTO "external_ref" ("source", "entity_kind", "external_id", "internal_id")
SELECT v."source", v."entity_kind", v."external_id", v."internal_id"::uuid
FROM (VALUES
  ('fka', 'manufacturer', 'b1115', 'd55cb687-5cc8-44c3-9772-e2b0f2af90c3'),
  ('fka', 'manufacturer', 'b516', '312edec5-a391-46cc-a6f0-b8a427563a7e'),
  ('fka', 'manufacturer', 'b619', 'd1628de9-b924-49af-aea4-bc37b5b48036'),
  ('fka', 'manufacturer', 'b648', '8fb24369-97c2-420b-a0a4-9115d003dcdd'),
  ('fka', 'manufacturer', 'b151', 'd54ddc9b-7e39-4920-9eb9-59828f9be8ee'),
  ('fka', 'manufacturer', 'b144', 'f963e613-a193-4cc9-8a87-8dbf197e392a'),
  ('fka', 'manufacturer', 'b593', '7f56692e-4850-4489-afe2-fa5ba3369eb2')
) AS v("source", "entity_kind", "external_id", "internal_id")
WHERE EXISTS (SELECT 1 FROM "manufacturer" m WHERE m."id" = v."internal_id"::uuid)
ON CONFLICT ("source", "entity_kind", "external_id") DO UPDATE SET "internal_id" = EXCLUDED."internal_id";
