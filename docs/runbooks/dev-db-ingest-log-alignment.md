# Runbook: record the ingest migrations on development after the branch merges

Once only. A person runs it (ADR-0071 rule 3). Status on 2026-11-30: **not run**.

## Why

The ingest work ran its migrations on the development database as `0042`-`0056` before it was in
this repo. In this repo they are `0047`-`0061`, with new journal times and new file hashes.

State on 2026-11-30, after the old `0056` row was moved:

- `drizzle.__ingest_migrations` holds all 15 old ingest rows.
- `drizzle.__drizzle_migrations` holds exactly the 47 rows for `0000`-`0046`.

So the repo migrator would consider `0047`-`0061` new and **run them again** over the filled master
data. Rerunning them on a copy changed no rows, but on the real database they can overwrite later corrections (FKA
mappings, club country and kind) and would close every open `legacy_slug_unmapped` issue. Recording
them as applied avoids that.

## What the script does

[`dev-db-ingest-log-alignment.sql`](dev-db-ingest-log-alignment.sql), in one transaction:

1. Stops unless the log looks exactly as above and the ingest objects and mappings are there.
2. Records `0047`-`0061` as applied, without running them: their changes are already there.

The renumbered files differ from what ran in two ways that do not matter to a database that already
ran them: guards for fresh databases (alias labels only for existing organizations, placeholder
cleanup only where the canonical club exists, new manufacturers and national teams only in a filled
catalog, no `BEGIN`/`COMMIT` inside a migration) and English
comments.

## Steps

**Run it before anything migrates development with the merged head**, so before any deploy job or
person does. A migrator that gets there first reruns the 15 migrations.

1. Merge the pull request.
2. Stop the ingest project from running its own migrator against development. Its migrations now
   live in this repo.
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

[`dev-db-ingest-log-alignment-rollback.sql`](dev-db-ingest-log-alignment-rollback.sql) removes the
15 rows again.

## If another migration merges first

If `development` gains a migration before the ingest branch merges, renumber the ingest migrations
again after it. The file names, journal times and hashes in the script must match the merged
`packages/db/migrations`, and the 47-row check must count the new rows.

## Proven

On a local copy of development (restored from the factory mirror dump of 2026-11-30, then brought to
the state above by hand). Not proven against the real database: nobody has connected to it from this
branch.
