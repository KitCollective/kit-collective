-- Marker 36 legacy_slug_unmapped som forældede. Ingen af de gamle slugs
-- (aalborg-*, brondby-*, fc-copenhagen-*-european-*, *-special-2, champion-1,
-- third-2, gk uden slot, odense-*, fk-nt-*) findes som slug_stem i det
-- aktuelle sitemap — heller ikke efter præfiks-rewrite til aalborg-boldspilklub,
-- brondby-if og odense-boldklub. Kits bevares med kit_source.legacy_ref.
-- Down: sæt resolved_at/resolution tilbage (eller gendan fra backup 0052).

UPDATE "ingest_issue"
SET
  "resolved_at" = COALESCE("resolved_at", now()),
  "resolved_by" = COALESCE("resolved_by", 'nicklas-t36u'),
  "resolution" = 'obsolete legacy FKA slug: no unique current sitemap slug_stem after prefix rewrite (aalborg→aalborg-boldspilklub, brondby→brondby-if, odense→odense-boldklub); european-*/special-2/champion-1/gk-without-slot and fk-nt-* names are gone. kit kept with kit_source.legacy_ref'
WHERE "code" = 'legacy_slug_unmapped'
  AND "resolved_at" IS NULL;
