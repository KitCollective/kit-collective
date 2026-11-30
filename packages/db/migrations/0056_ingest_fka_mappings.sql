-- Manual FKA mapping: l130 Intercontinental Cup is the same tournament as the
-- already mapped l82473 FIFA Intercontinental Cup (the PSG 2025 kit uses l130).
-- Additive and idempotent.
--
-- Down: DELETE FROM "external_ref" WHERE source='fka' AND entity_kind='competition' AND external_id='l130';

INSERT INTO "external_ref" ("source", "entity_kind", "external_id", "internal_id")
SELECT 'fka', 'competition', 'l130', c."id"
FROM "competition" c
WHERE c."slug" = 'continental-fifa-intercontinental-cup'
ON CONFLICT ("source", "entity_kind", "external_id") DO UPDATE SET "internal_id" = EXCLUDED."internal_id";
