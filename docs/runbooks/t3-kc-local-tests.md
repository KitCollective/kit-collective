# Runbook: run the full local test suite on t3-kc

Ticket: ops-hardening/04. Part A is root work that Nicklas runs once. Part B is what an Engineer
runs as `t3`, in any worktree.

## Why

`pnpm test` needs Postgres, the test environment and a built workspace. t3-kc had none of them
(the findings of PR 723), so an Engineer could not run the checks CI runs. CI uses a Postgres 16
service container with a TCP password; t3-kc uses a socket-only Postgres 16 with peer
authentication. There is no Docker on t3-kc (ops-hardening/03) and none is needed.

## Shape

| Piece | Value |
| --- | --- |
| Server | `postgresql-16`, `listen_addresses = ''`: no TCP at all, nothing on port 5432 |
| Access | Unix socket in `/var/run/postgresql`, `peer` authentication only |
| Roles | `postgres` (superuser, root only through `sudo -u postgres`) and `t3` (not a superuser, `CREATEDB`) |
| Databases | `kit_test` and `kit_api_test`, both owned by `t3` |
| API workers | The API suite connects to `postgres` and creates `kit_api_test_w1` .. `kit_api_test_wN` (`apps/api/tests/global-setup.ts`), which is why `t3` has `CREATEDB` and `CONNECT` on `postgres` |

A test database name must contain `test` (`packages/db/tests/test-database-url.ts`). Never point
a test at a lane database.

The test URLs have the form `postgresql://localhost/<database>?host=/var/run/postgresql`. The
host `localhost` only satisfies the guard in `packages/db/src/database-url-guard.ts`, which
refuses any connection that names no local host and no `test` database, and the API suite's setup
connects to the database `postgres`. The `?host=` parameter sends the connection to the socket;
nothing opens TCP. A URL without a host (`postgresql:///kit_test`) fails: the guard refuses it,
and node-postgres would use `localhost` over TCP.

## Part A: install (Nicklas, as root on the VM)

Agents have no root and run none of this.

```bash
sudo apt-get update && sudo apt-get install -y postgresql-16
```

If Ubuntu has no `postgresql-16` (`apt-cache policy postgresql-16` shows no candidate), add the
PostgreSQL project's own repository (PGDG) and install 16 from there. Never install another major
version quietly: CI runs 16.

Then, in the cluster's `postgresql.conf` (Ubuntu keeps it in the `16/main` directory under /etc/postgresql):

```text
listen_addresses = ''
```

In the same directory, in `pg_hba.conf`, keep only these two rules. Delete every `host` line and
every other `local` line:

```text
local   all   postgres   peer
local   all   t3         peer
```

Start it, then restart the cluster so the configuration takes effect (`listen_addresses` needs a
restart, not a reload). `postgresql` is only the umbrella unit; the server itself is the unit
`postgresql@16-main`, which is part of it, so restarting either reaches the server. Restart the
cluster unit by name so the intent is plain:

```bash
sudo systemctl enable --now postgresql
sudo systemctl restart postgresql@16-main
```

Create the role and the databases:

```bash
sudo -u postgres createuser --createdb --no-superuser --no-createrole t3
sudo -u postgres createdb -O t3 kit_test
sudo -u postgres createdb -O t3 kit_api_test
sudo -u postgres psql -c "GRANT CONNECT ON DATABASE postgres TO t3;"
```

### Verify the install (VM as `t3`)

```bash
psql -d kit_test -c 'select current_user, current_database();'   # expect: t3 | kit_test
psql -h 127.0.0.1 -d kit_test -c 'select 1;'                     # expect: connection refused
ss -ltn | grep ':5432' || echo "nothing listens on 5432"         # expect: nothing listens on 5432
psql -d kit_test -c 'select rolsuper, rolcreatedb from pg_roles where rolname = current_user;'   # expect: f | t
psql -d kit_test -Atc "select '[' || current_setting('listen_addresses') || ']';"   # expect: [] (the restart took effect)
pg_lsclusters                                                    # expect: 16 main 5432 online
```

## Part B: run the suite (an Engineer, as `t3`)

Since migration 0080 (ENG-47) every database reset needs the pgvector extension, which this
socket-only Postgres does not have. Until it gets the package, run the database suites against the
container in `pgvector-local-tests.md`.

**One full suite at a time on t3-kc.** Every worktree shares the same `kit_test` and `kit_api_test`
databases, and every test file resets them. Two suites running at once, from two worktrees or two
threads, wipe each other's data and fail in ways that look like real bugs. If another suite is
running (`pgrep -af 'vitest|turbo'`), wait.

From the worktree root:

```bash
[ -e .env.test ] || cp .env.test.example .env.test   # once per worktree; placeholders, git-ignored
set -a; . ./.env.test; set +a                         # export it into this shell only
pnpm install --frozen-lockfile
pnpm build
pnpm typecheck
pnpm test
pnpm format:check
pnpm lint:anti-slop
```

Notes:

- `pnpm typecheck` needs the build first: the packages import each other's `dist`.
- `pnpm test` is `turbo run test --concurrency=1`. Turbo runs tasks in strict environment mode and
  hides every variable `turbo.json` does not declare, so without `TURBO_ENV_MODE=loose` (set in
  `.env.test.example`; turbo reads it as the environment form of `--env-mode`) the test URLs never
  reach the tests, which then fall back to `kit:kit@localhost:5432` and fail without a TCP server.
  Do not pass `--env-mode=loose` to `pnpm test`: pnpm rejects the option. To check that turbo
  took the mode, run `pnpm exec turbo run test --filter=@kit/domain --dry=json | grep '"envMode"'`
  and expect `"envMode": "loose"` (`"strict"` means the env file was not exported into this shell).
- Do not source `.env` (the product and lane file) in the same shell. The test variables must be
  the only database settings in the environment.
- The values in `.env.test.example` are placeholders copied from CI. Put no real secret in
  `.env.test`.
- To run one package: `pnpm --filter ./packages/db test` (after the build).
- An API run uses up to four worker databases. `API_TEST_WORKERS=2` lowers that.
