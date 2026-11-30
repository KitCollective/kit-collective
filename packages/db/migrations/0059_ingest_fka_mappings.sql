-- Mark 36 legacy_slug_unmapped as obsolete. None of the old slugs
-- (aalborg-*, brondby-*, fc-copenhagen-*-european-*, *-special-2, champion-1,
-- third-2, gk without slot, odense-*, fk-nt-*) exist as slug_stem in the
-- current sitemap, not even after a prefix rewrite to aalborg-boldspilklub,
-- brondby-if and odense-boldklub. Kits are kept with kit_source.legacy_ref.
-- Down: set resolved_at/resolution back (or restore from the pre-mapping backup).

UPDATE "ingest_issue"
SET
  "resolved_at" = COALESCE("resolved_at", now()),
  "resolved_by" = COALESCE("resolved_by", 'nicklas-t36u'),
  "resolution" = 'obsolete legacy FKA slug: no unique current sitemap slug_stem after prefix rewrite (aalborg→aalborg-boldspilklub, brondby→brondby-if, odense→odense-boldklub); european-*/special-2/champion-1/gk-without-slot and fk-nt-* names are gone. kit kept with kit_source.legacy_ref'
WHERE "code" = 'legacy_slug_unmapped'
  AND "resolved_at" IS NULL;
