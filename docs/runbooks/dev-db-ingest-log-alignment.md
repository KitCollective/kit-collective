# Runbook: align the development migration log after the ingest branch merges

Once only. A person runs it (ADR-0071 rule 3). Status on 2026-11-30: **not run**.

## Why

The ingest work ran its migrations on the development database as `0042`-`0056` before it was in
this repo. In this repo they are `0047`-`0061`, with new journal times and new file hashes.

- `drizzle.__ingest_migrations` holds the 14 rows for the old `0042`-`0055`.
- `drizzle.__drizzle_migrations` holds one row for the old `0056`, with time `1790400000000`.

The migrator applies only entries newer than the newest row. While the old `0056` row is there it
skips every repo migration, including `0046_signed_jersey` and anything numbered after `0061`, and
still reports success. Without the alignment, development silently stays behind.

## What the script does

[`dev-db-ingest-log-alignment.sql`](dev-db-ingest-log-alignment.sql), in one transaction:

1. Stops unless the log looks exactly as above and the ingest objects and mappings are there.
2. Applies `0046_signed_jersey` if it is missing.
3. Moves the old `0056` row to `drizzle.__ingest_migrations`.
4. Records `0047`-`0061` as applied, without running them: their changes are already there.

The renumbered files differ from what ran in two ways that do not matter to a database that already
ran them: guards for fresh databases (alias labels only for existing organizations, placeholder
cleanup only where the canonical clubs exist, no `BEGIN`/`COMMIT` inside a migration) and English
comments.

## Steps

1. Merge the pull request. Do not run any migration yet.
2. Stop the ingest project from running its own migrator against development. Its migrations now live
   in this repo.
3. Back up:

   ```bash
   pg_dump -Fc "$(cat ~/.config/kitcollective/database-url-development)" -f ~/kc-backups/dev-before-ingest-alignment.dump
   ```

4. Run it from the merged head:

   ```bash
   psql -X -v ON_ERROR_STOP=1 "$(cat ~/.config/kitcollective/database-url-development)" -f docs/runbooks/dev-db-ingest-log-alignment.sql
   ```

5. Run the repo migrator from the merged head. It must have nothing to apply: the row count stays
   at 62 (more if `development` has gained migrations after `0061`).

If a check stops the script, nothing changed. Read the message; do not edit the checks to get past it.

## Rollback

[`dev-db-ingest-log-alignment-rollback.sql`](dev-db-ingest-log-alignment-rollback.sql) puts the log
back. `0046_signed_jersey` stays applied.

## If another migration merges first

If `development` gains a migration before the ingest branch merges, renumber the ingest migrations
again after it and regenerate the hashes in the script: the file names, journal times and hashes in
the script must match the merged `packages/db/migrations`.

## Proven

On a local copy of development (restored from the factory mirror dump of 2026-11-30, which stops
before the old `0056`; that migration was then run and logged on the copy). Not proven against the
real database: its log may have changed since.
