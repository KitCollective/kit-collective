# Only merged development migrates the development database

Nicklas, 2026-10-28, updated 2026-11-30. Status: proposed. Terms: **Issue**, **development** lane in `CONTEXT.md`.

The development Postgres (Coolify `kc-development-postgres`) is shared: every issue's `kit_mirror` is a copy of it (`scripts/factory-db.sh`). It has drifted from the repo's migrations twice.

**2026-10-28**, three ways, and `factory-db.sh migrate` failed at 0036 for every issue that added a migration (KIT-510, KIT-513):

- 0036 and 0037 were in the schema but not in the migration log. The log's id sequence stood at 44 with 36 rows, so no migrator ever recorded them: the objects came from outside the migrator, most likely `drizzle-kit push`, whose config reads `DATABASE_URL`, and the repo's `.env` points `DATABASE_URL` at development.
- The log row for 0026 held another branch's 0026 (its hash matches no commit; `photo_role` was `front,back,label`). The merged `0026_photo_roles` never ran, and the migrator, which compares only timestamps, never would have.
- 23 indexes and one check constraint existed that no migration in any branch creates.

**2026-11-30**, diagnosed read-only: an ingest project, also Nicklas's, whose code is not in this repo, migrates the same database and records its migrations in the same log, `drizzle.__drizzle_migrations`.

- The log held 42 rows for repo 0000-0041 and 14 rows from the ingest project with newer timestamps. The migrator applies only entries newer than the newest row, so it skipped repo 0042 and later and still reported success.
- Missing as a result: `waitlist_signup`, so `POST /v1/waitlist` failed, and the visibility changes of 0042 and 0044, so Collectors did not see Club, NationalTeam or League marks.
- The ingest project had made 26 tables and 12 enums of its own, and had also changed repo tables: columns, a check, indexes and a foreign key on `kit`, a column on `season`, triggers on `club`, `national_team` and `season`, and foreign keys without cascade into `club`, `national_team`, `country`, `league`, `season` and `kit`.

No deploy migrates development: `deploy-api.yml` deploys `staging` and `production`, and only their containers run `docker-entrypoint.sh`'s migrate. Development was migrated by whoever ran a migration against it, from whatever branch or project they were on.

## Decision

1. **Only a merged `development` migrates this repo's part of the development database.** Its deploy runs the migrator from `packages/db/migrations` at the merged head. No agent migrates it, pushes a schema to it (`drizzle-kit push`) or runs DDL on it, and no person does so from a branch. Until the deploy job exists, a person runs the same migrator from the merged head.
2. **A branch proves its migration on its own copy**: `bash scripts/factory-db.sh migrate` on `kit_mirror`. Nothing in an issue's worktree holds a connection that can write to development; the mirror role (`factory_mirror`) is read-only.
3. **A drift on development is fixed by a person**, with a backup first, the SQL shown and a rollback, never worked around in a migration.
4. **Another project never writes to this repo's migration log.** The ingest project does one of two things:
   - keeps its own log, `drizzle.__ingest_migrations`: `migrations: { schema: "drizzle", table: "__ingest_migrations" }` in its Drizzle config, and `{ migrationsSchema: "drizzle", migrationsTable: "__ingest_migrations" }` in its call to `migrate()`; or
   - moves its migrations into `packages/db/migrations`, and then rule 1 applies to them.

   With its own log, the ingest project may migrate the objects it owns. It runs no migration until it has made this change.

## Where it is enforced

None of this is built.

- **Deploy step**: a job on push to `development` (environment `development`) runs the migrator against development's owner connection. It is the one automated holder of that connection.
- **Local `.env`**: `DATABASE_URL` no longer points at development; the owner connection leaves the repo `.env` and lives only in the deploy's environment and with Nicklas.
- **Check**: `factory-db.sh up` compares development's `drizzle.__drizzle_migrations` with the journal (count, timestamps, hashes) through the read-only role and stops with `development has drifted` when a row is unknown, a merged migration is missing, or an object of a later migration already exists.

## Consequences

- A merged migration reaches development minutes after the merge, not when someone remembers to run it.
- Seeding catalog data on development still writes rows; it does not change the schema.
- The 14 ingest rows move to the ingest log once, by hand, under rule 3. Until the ingest project points at that log, its migrator does not see them.
- `drizzle-kit push` from this repo against development would offer to drop the ingest project's tables.
- A separate log stops the skipping only. While the ingest project stays outside the repo, its changes to repo tables are in no repo migration, so a repo migration can collide with them, and its foreign keys can block deleting catalog rows. Moving its migrations into the repo removes this.

## Follow-ups

- The deploy job.
- The drift check in `factory-db.sh up`.
- Take the development connection out of the repo `.env`.
- Change the ingest project's log, or move its migrations into this repo.
