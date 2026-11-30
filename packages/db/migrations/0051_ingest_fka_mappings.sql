-- Manual FKA mapping approved for development (Pokalen, Capelli Sport, Uhlsport).
-- Additive and idempotent. No rows are deleted.
--
-- Down:
--   DELETE FROM "external_ref" WHERE source = 'fka' AND entity_kind = 'competition' AND external_id = 'l9955';
--   DELETE FROM "external_ref" WHERE source = 'fka' AND entity_kind = 'manufacturer' AND external_id IN ('b163', 'b1109');
--   DELETE FROM "catalog_label" WHERE entity_type = 'manufacturer' AND kind = 'alias' AND text = 'Capelli Sport';
--   DELETE FROM "catalog_label" WHERE entity_type = 'manufacturer' AND entity_id = 'a8c0e11f-7b14-4f3c-9c2a-0d1e5b8a4f70';
--   DELETE FROM "manufacturer" WHERE id = 'a8c0e11f-7b14-4f3c-9c2a-0d1e5b8a4f70';
--   DELETE FROM "competition" WHERE slug = 'cup-dk-dbu-pokalen';

INSERT INTO "competition" ("kind", "slug", "name", "country_id")
SELECT 'cup', 'cup-dk-dbu-pokalen', 'DBU Pokalen', c."id"
FROM "country" c
WHERE c."iso3166" = 'DK'
ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "external_ref" ("source", "entity_kind", "external_id", "internal_id")
SELECT 'fka', 'competition', 'l9955', c."id"
FROM "competition" c
WHERE c."slug" = 'cup-dk-dbu-pokalen'
ON CONFLICT ("source", "entity_kind", "external_id") DO UPDATE SET "internal_id" = EXCLUDED."internal_id";
--> statement-breakpoint
INSERT INTO "catalog_label" ("entity_type", "entity_id", "locale", "kind", "text", "source")
SELECT 'manufacturer', cl."entity_id", 'mul', 'alias', 'Capelli Sport', 'admin'
FROM "catalog_label" cl
WHERE cl."entity_type" = 'manufacturer' AND cl."kind" = 'label' AND cl."text" = 'Capelli'
ON CONFLICT ("entity_type", "entity_id", "locale", "text") WHERE "kind" = 'alias' DO NOTHING;
--> statement-breakpoint
INSERT INTO "external_ref" ("source", "entity_kind", "external_id", "internal_id")
SELECT 'fka', 'manufacturer', 'b163', cl."entity_id"
FROM "catalog_label" cl
WHERE cl."entity_type" = 'manufacturer' AND cl."kind" = 'label' AND cl."text" = 'Capelli'
ON CONFLICT ("source", "entity_kind", "external_id") DO UPDATE SET "internal_id" = EXCLUDED."internal_id";
--> statement-breakpoint
INSERT INTO "manufacturer" ("id")
VALUES ('a8c0e11f-7b14-4f3c-9c2a-0d1e5b8a4f70')
ON CONFLICT ("id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "catalog_label" ("entity_type", "entity_id", "locale", "kind", "text", "source")
VALUES ('manufacturer', 'a8c0e11f-7b14-4f3c-9c2a-0d1e5b8a4f70', 'mul', 'label', 'Uhlsport', 'admin')
ON CONFLICT ("entity_type", "entity_id", "locale") WHERE "kind" = 'label' DO NOTHING;
--> statement-breakpoint
INSERT INTO "external_ref" ("source", "entity_kind", "external_id", "internal_id")
VALUES ('fka', 'manufacturer', 'b1109', 'a8c0e11f-7b14-4f3c-9c2a-0d1e5b8a4f70')
ON CONFLICT ("source", "entity_kind", "external_id") DO UPDATE SET "internal_id" = EXCLUDED."internal_id";
