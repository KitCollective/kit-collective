# Ingest: shared part and source-specific part

The ingest is two workspace packages.

| Package | Directory | Holds | Used by |
| --- | --- | --- | --- |
| `@kit/ingest-core` | `packages/ingest-core` | Jobs, queue, issues, mappings and overview, request signing, outgoing webhooks, image retry, database handle | The API (and so the admin pages), the worker |
| `@kit/ingest` | `packages/ingest` | Everything that knows a particular source: page fetching, parsing, source addresses, validation and promotion, image and raw storage, the worker process, the import scripts | The worker image and the scripts only |

The dependency goes one way: `@kit/ingest` imports `@kit/ingest-core`. The API and its image (the root
`Dockerfile`) build and test without `packages/ingest`. The worker image
(`packages/ingest/coolify/Dockerfile`) builds both.

## The boundary

`node scripts/check-import-boundaries.mjs` fails when anything under `apps/` or `packages/` (other than
`packages/ingest` itself):

- imports `@kit/ingest`, by name, subpath or relative path,
- lists it in a `package.json` dependency field,

or when the root `Dockerfile` copies or builds it. Its test is
`scripts/tests/check-import-boundaries.test.mjs`. `scripts/tests/check-image-workspace.test.mjs` checks
that both images copy every workspace package their target needs.

## Page addresses in a job

A job scoped to `url` or `urls` takes only pages already in the registry (`source_url`). The lookup
ignores the scheme, a leading `www.`, letter case, the query, the fragment and the slashes around the
path (`touchRegisteredUrl`). An address that is not registered comes back in `unknownUrls`, and a job
with nothing else fails with `empty_scope`. The shared part never builds or registers a source address.
Only the sitemap import script (`packages/ingest/src/scripts/import-sitemap.ts`) registers new pages;
the worker registers none.

## What in the public part still names a source

The split moves code, not data shapes or wording. These still name a source:

| Where | What |
| --- | --- |
| `packages/ingest-core/src/issues.ts` | Issue code descriptions (FKA, Firecrawl) and the `firecrawl_error` code |
| `packages/ingest-core/src/jobs.ts` | The credit cost per page, explained by naming Firecrawl |
| `packages/ingest-core/src/overview.ts` | Mappings stored under source `fka`; the `fkaId` and `fkaTeamSlug` fields |
| `apps/api/src/ingest/` | Team and value mappings stored under source `fka`; the `fkaTeamId` field |
| `apps/api/src/admin/` | The FK listing client (`fk-listing-ingest.ts`), kit fetch runs that use it, the club's Transfermarkt id |
| `packages/api-contract/src/admin/ingest.ts` | The `fkaId` and `fkaTeamId` response fields |
| `packages/db` | The `ingest_source` and fetch method enums, `fka_*` columns, source value lists, mapping data migrations, a comment in the development catalog seed |
| `packages/domain` | Comments on the ingest job scope and on player and squad fields |
| `apps/admin` | Ingest page copy and labels that show the source's name |
