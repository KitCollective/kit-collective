# FKA master-data ingest runs on a Postgres queue with an organization model

Nicklas, 2026-11-28. Status: proposed (branch `feat/master-data-ingest`, not merged).

The catalog had ~383 kits keyed on club + league season, legacy FKA references as slugs, and no
record of which of FKA's ~522k kit pages we had seen. Filling the master data from FKA needs a URL
registry, a controllable fetch pipeline with a hard credit ceiling, and a kit identity that does not
depend on a league.

## Decision

1. **Organization model.** `organization` (club or national team, same UUID as the legacy row),
   `canonical_season` (one row per label, independent of leagues), `competition` /
   `competition_season`, `organization_season` and `team`. Kits get `organization_season_id` and
   the unique identity `(organization_season, type, gk_slot, variant_slug, ordinal)`. Legacy tables
   stay; triggers keep new clubs, national teams and seasons in sync. Migrations 0047–0049 are additive.
2. **URL registry.** Every FKA sitemap URL is a `source_url` row (classified kit / gk / training /
   merchandise; non-kits are `ignored` with a reason). The matched CSV becomes `source_url_match`
   rows; unmappable rows become `ingest_issue` rows.
3. **Postgres queue, not pg-boss/BullMQ.** `ingest_job_item.status` is the queue (`pending` =
   ingest.fetch, `fetched` = ingest.parse), claimed with `FOR UPDATE SKIP LOCKED`. No new infra,
   and job state, credits and items are queryable with SQL.
4. **Firecrawl, basic proxy only**, batch scrape of 25, paced, auto-pause after more than three 403s
   in a batch, credit cap per job. Raw HTML and markdown are archived in R2 so parsing can be re-run
   for free.
5. **Parser → Validator → Promoter**, one transaction per page. Errors block and quarantine the page;
   warnings (unmapped competition/manufacturer, variant differs from the CSV) are logged but the kit is written.
   Images are stored as URLs with rights `unresolved` / visibility `admin_only`; nothing is downloaded yet.
6. **Control API** `/v1/ingest` in `apps/api`, HMAC-signed with `Idempotency-Key` on POST; signed
   outgoing webhooks.

## Consequences

- `external_ref` overlaps the older `external_id` table; legacy rows were copied, new code writes `external_ref`.
- Competition goalkeeper kits (`champions-league-gk`) are `special`, as in `seed/fkapi` and the CSV.
- Pre-season kits are classified as training and ignored.
- Coverage numbers are computed live (no materialized view) until they get slow.
- The Inverness parser fixture is reconstructed; it must be replaced by a real capture after the first live batch.
- The ingest schema and mappings live in `packages/db/migrations` (the second option in ADR-0071
  rule 4), so ADR-0071 rule 1 applies: only a merged `development` migrates the development database.
  The ingest project had already run them there under its own numbers; its log is aligned once, by
  hand (`docs/runbooks/dev-db-ingest-log-alignment.md`).
