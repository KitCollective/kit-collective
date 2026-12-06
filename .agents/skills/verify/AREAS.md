# Commands per area

The base ref is `origin/development`: every ticket branches from it and its pull request goes into `development`. The test runner is vitest everywhere.

## Set up once

- With `NODE_ENV=production` in the shell, dev dependencies are skipped. Install with `NODE_ENV=development pnpm install --frozen-lockfile --prod=false`.
- The apps import built workspace packages. Build them after install: `NODE_ENV=development pnpm -r --filter "./packages/*" --if-present run build`. `Failed to resolve entry for package "@kit/..."` means this was skipped.

## Per area

| Area | One file | Whole package | Typecheck |
| --- | --- | --- | --- |
| `apps/mobile` | `cd apps/mobile && pnpm exec vitest run tests/<file>` | `cd apps/mobile && pnpm exec vitest run` | `cd apps/mobile && pnpm exec tsc -p tsconfig.json --noEmit` |
| `apps/api` | `cd apps/api && pnpm build && pnpm exec vitest run tests/<file>` | `pnpm --filter @kit/api test` | `pnpm --filter @kit/api typecheck` |
| `apps/admin` | `pnpm --filter @kit/admin exec vitest run <file>` | `pnpm --filter @kit/admin test` | `pnpm --filter @kit/admin typecheck` |
| `apps/web` | n/a: no test or typecheck script | n/a | `pnpm --filter @kit/web build` |
| `packages/*` | `pnpm --filter @kit/<name> exec vitest run <file>` | `pnpm --filter @kit/<name> test` | `pnpm --filter @kit/<name> typecheck` |
| `scripts/` | `node --test scripts/tests/<file>` | `node scripts/run-ratchets.mjs --factory` | n/a |

## On Windows

Some script tests fail on the base too; CI on Linux is the gate for those. Run a red one on the base before calling it yours or the environment's.

- `pnpm` is not on the Git Bash path: run `corepack pnpm <command>`. Never bare `npx biome`: it fetches another package; use `corepack pnpm exec biome`.
- The checkout has CRLF line endings, so Biome reports format errors CI does not. Check format on an LF copy: `git archive HEAD | tar -x -C <scratch dir>`, then run Biome there and on the same copy of the base, and compare the counts.
- Git Bash rewrites arguments that start with `/` for Windows programs. Set `MSYS_NO_PATHCONV=1` for such a command.
- `node scripts/run-ratchets.mjs --factory` can time out and `scripts/tests/pr-checks.test.mjs` can hang, on the base too. Run the test files the diff touches one by one, always with `scripts/tests/offline-github.test.mjs`, and let CI run the whole suite.

## The worktree's own database

Each worktree has its own Postgres, never development, staging or production.

- No `db.env` in the worktree's `.factory` folder: run `bash scripts/factory-db.sh up`. Without a mirror connection it still makes `kit_api_test`.
- Load it before API or database tests: source `db.env` from the `.factory` folder between `set -a` and `set +a`. That points `API_TEST_DATABASE_URL` and `DATABASE_URL` at `kit_api_test`, which the API tests migrate and reset themselves.
- `MIRROR_DATABASE_URL` is `kit_mirror`, a copy of development's data, for proving a migration and reading realistic data. Never point tests at it: they reset their database.

## A migration

- `bash scripts/factory-db.sh migrate` applies the branch's migrations to `kit_mirror`; `bash scripts/factory-db.sh report` lists the schema and row changes.
- A failure on an object that already exists means development drifted from the migrations: report it, do not work around it.
- `migrate` also reports success when it skips a migration because development's log holds a newer row. Check in `kit_mirror` that the change landed; if not, that is drift too.
