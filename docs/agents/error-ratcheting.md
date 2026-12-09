# Error ratcheting

> **Linear is not used (ADR-0079).** Entries below that mention Linear, the workpad, the planner or the PI worker record why a check exists. The checks stay as they are; read "issue" as "ticket" and do not act on Linear steps.

When the same class of mistake recurs, land the fix as a **committed, reviewable constraint** in the repo — a Cursor hook or an always-applied rule — in the **same PR** as the code fix. The approver approves the constraint together with the code.

This is not a memory store. Wrong lessons are reverted with git.

## Tighten only

- Agents may **add** or **strengthen** hooks and rules.
- Agents must **never** loosen, delete, empty, or bypass an existing ratchet.
- If a ratchet blocks legitimate work, file a `signal-up` triage file (`docs/agents/signal-up.md`) instead of editing the hook to get past it.

## Where constraints live

| Path | Role |
| --- | --- |
| `.claude/hooks/ratchets.json` | Which command hooks run, in order |
| `.claude/hooks/*.sh` | Command hooks (deny/allow) |
| `.cursor/rules/*.mdc` | Always-applied agent rules |
| `.pi/generated/implement-context.md` | Generated PI implement overlay from `.cursor` — edit sources, run `node scripts/generate-pi-implement-context.mjs`; never hand-edit |
| `.claude/settings.json` + `.claude/hooks/ratchets.mjs` | Runs the hooks in `.claude/hooks/ratchets.json` in Claude Code, for every shell tool (Bash, PowerShell, Monitor), on Windows under Git's bash. A PowerShell or Monitor command is checked as written and again rewritten to Bash spellings (`.claude/hooks/shell-command.mjs`); either reading can deny it. A hook that crashes or prints nothing is a deny. Add a hook as a script under `.claude/hooks/` and a line in `ratchets.json`. `.claude/hooks/holdout-guard.mjs` is not a ratchet but the Holdout guard (`docs/agents/scenarios.md`); it is registered on its own because it also needs Read and Grep |
| `.claude/hooks/pi-ratchets.ts` | Runs the same guards in Pi: shell tools through `ratchets.mjs`, `holdout-guard.mjs` and `guard-files.mjs`, read, grep, edit and write through `holdout-guard.mjs`, and denies Pi's edit and write of a guard file. Active in its own checkout, a registered worktree of it or another folder that holds the ratchets; runs only its own checkout's guards or a registered worktree's. A machine turns it on once, in Pi's own user settings (not in this repository): `"extensions": ["<main checkout>/.claude/hooks/pi-ratchets.ts"]`. Not covered: `pi --no-extensions`, MCP tools, Pi's `find` and `ls`, and shell or read calls from a session started outside those folders. Tests: `.claude/hooks/tests/pi-ratchets.test.mjs` |
| `.githooks/pre-commit` | Formats staged files with Biome before a commit (enabled by `pnpm install`) |
| `biome.json` / `oxlint.config.ts` | Format, lint, and anti-slop gates run in CI |
| `.pi/first-pass-classes.json` | Optional first-pass scanners (tighten only; empty `{ "classes": [] }` is the default) |
| `docs/agents/error-ratcheting.md` | This contract |

## Default factory ratchet

Command hooks run before every shell command (fail closed). Scripts must print `{"permission":"allow"}` or `{"permission":"deny"}` on stdout — empty output is a hook failure.

1. `block-dangerous-git.sh` — no force-push, no push to `main`, `master`, `development`, `staging`, `production` or `release/*`, no `--mirror`, hard reset, `clean -f`, branch `-D`. It fails closed: it allows only shapes it knows, and denies what it cannot read. It splits the command into words the way the shell would (quotes and backslashes removed, a backslash-newline joined) and into commands at `;`, `&`, `|`, newlines and parentheses, keeping what ended each one; a quoted word with spaces (`bash -c "..."`), a `$(...)` and a here-document are read again as commands. Any word named git, in any folder and case, with or without `.exe`, is git. Its rules:
   - **What git runs comes from the words only.** A subcommand must be one of git's own commands (`git --list-cmds=main`), because any other word may be an alias, and an alias may be a push: `git up`, `git Push`, a typo, `Start-Process git -ArgumentList '...'` are denied. Each command on the always-denied list is an end of the push transport, a server of it, or runs git again under another word, so it can update a ref in another repository without the word push: it is denied as `git <cmd>`, as `git-<cmd>` (any folder, any case, with `.exe`) and as a bare remote command (`ssh host git-<cmd>`). The always-denied list: `cvsserver`, `daemon`, `for-each-repo`, `http-backend`, `http-push`, `p4`, `receive-pack`, `remote-ext`, `remote-fd`, `remote-ftp`, `remote-ftps`, `remote-http`, `remote-https`, `send-pack`, `shell`, `subtree`, `svn`, `upload-archive`, `upload-archive--writer`, `upload-pack`. The options that name the program run at the other end (`--upload-pack`, `--receive-pack`, `--exec` outside `rebase`, `clone -u`, `ls-remote -u`) are denied on any git command. Local ref plumbing (`update-ref`, `symbolic-ref`, `replace`, `fast-import`) stays allowed: it changes only this repository, as `git branch -f` does, and a later push still passes the reader. Before the subcommand only git's own options pass (`-C`, `--no-pager`, `--git-dir`, ...); `--exec-path=`, `--config-env` and unknown options are denied. A `-c` (and `clone -c`/`--config`) may set only `user.name`, `user.email`, `core.autocrlf`, `core.symlinks`, `core.quotepath`, `core.longpaths`, `core.safecrlf`, `core.filemode`, `core.ignorecase`, `color.*`, `advice.*`, `init.defaultBranch`, `commit.gpgsign`, `tag.gpgsign`, `gc.auto` and `maintenance.auto`. A `git config` that writes `alias.*`, `remote.*`, `branch.*`, `push.*`, `include*` or `help.autocorrect`, or opens the editor, is denied; reading with `--get*`, `--list`, `get` or one key alone (`git config alias.up`) stays allowed, unless a write flag (`--add`, `--unset*`, `--replace-all`, `--rename-section`, `--remove-section`, `set`, `unset`) stands beside it. Setting a variable that moves where git reads config or finds its programs (`GIT_CONFIG*`, `HOME`, `XDG_CONFIG_HOME`, `USERPROFILE`, `HOMEDRIVE`, `HOMEPATH`, `GIT_DIR`, `GIT_COMMON_DIR`, `GIT_EXEC_PATH`) is denied anywhere on the command line, whatever else it runs, in every shell's spelling: `VAR=x`, `env`, `export`, `declare`, `read`, `for VAR in`, `${VAR:=x}`, PowerShell `$env:VAR =`, `Set-Item env:VAR`, `SetEnvironmentVariable`, cmd `set VAR=` and `setx`. The scope is the whole line, because `export` and `$env:` outlive their own command.
   - **A push is read whole or denied.** It must start and end at `;`, `&&`, `||`, `|`, `&`, a newline or the end, with only output redirects (`2>&1`, `> file`) and `< /dev/null`. Before git only shell keywords (`{`, `!`, `then`, `do`, `time`, `nohup`, `sudo`, `env`, ...), a `NAME=value` and PowerShell's `$x =` may stand. Every word after git must be plain `A-Za-z0-9._/:+=-` (with `~` and `@{...}` inside a word), or one whole quoted run of those. Anything else touching a push is denied: `(`, `)`, `{`, `}`, `[`, `,`, `@(`, `@args`, `--%`, `^`, `%VAR%`, `$`, a backtick, `<#`, `<`, smart quotes and dashes, `xargs`, `timeout`. A push inside a quoted word that more words follow (`pwsh -c "..." x`, `ssh h "..." x`), or that is piped on, is denied too. Quoted words in a command that only prints or searches (`echo`, `printf`, `cat`, `grep`, `rg`, `Write-Output`, `Select-String`, `git commit -m` and git's other message commands), and a here-document fed to one, are text and not read, unless the command is piped on or anything on the line runs text (`sh`, `bash`, `pwsh`, `cmd`, `eval`, `iex`, `source`, `.`, `ssh`, `wsl`, `Start-Process`). A `$(...)` inside them is still read. A shell given anything it cannot read (`eval $x`, `iex (...)`, `pwsh -EncodedCommand`, `[scriptblock]::Create`), a shell that a pipe (`|` or `|&`) feeds, as the command or after a runner (`echo git up | sh`, `... | xargs sh -c`, `Get-Content x | iex`) and a command word built while it runs (`$g up`, `H=1 $g up`, `$(...)`) are denied. A command without git is not denied for its shape: leading `NAME=value` words are assignments, `[` and `[[ ... ]]` are the test command (`&&`, `||` and parentheses inside `[[ ]]` belong to the test), a pattern after `;;` is a case pattern, and in the PowerShell tool a statement that starts with `$x` (`$x | ConvertTo-Json`, `if ($x -eq 1)`, `foreach ($f in $files)`) is a value, unless `&` calls it.
   - **Push shapes.** The options `-n -u -q -v -d -4 -6 -o`, their long names and git's unique abbreviations (`--dry-run`, `--tags`, `--follow-tags`, `--set-upstream`, `--delete`, `--push-option`, `--no-verify` and the like), a remote, and refspecs whose destination, after git's short forms `heads/`, `refs/heads/` and doubled slashes, is not a protected branch (any case). Denied: `-f` in any bundle, `--force*`, a `+` refspec, `--all`, `--prune`, `--repo`, `--receive-pack`, an unknown flag, `:` alone, a destination outside `A-Za-z0-9._/+-`, a named destination `HEAD` (`main:HEAD`, `--delete HEAD`), which is the remote's default branch.
   - **Ordinary work now denied** (rephrase, or write the text to a file): a wrapped push such as `(git push ...)`, `bash -c "git push ..." x` or `timeout 60 git push ...`; `git <word>` at the start of a line in text that is read as commands; `HOME` or `GIT_DIR` set or written as `VAR=` anywhere on a line, even in a message (`echo "HOME=/tmp"`, `git log --grep="GIT_DIR="`); `$env:USERPROFILE` set on a line; `git config push.*` writes; `git lfs` and other commands that are not git's own; a `-c` key off the list; `bash`, `ssh` or `pwsh` given a `$` word; a lone `$x` as a command outside the PowerShell tool; a shell after a pipe (`curl ... | bash`), also inside a quoted word with spaces that is read again (`--pattern="a|bash x"`); a stdin redirect other than `< /dev/null` on a push; `git-<cmd>` of the always-denied list even as a searched word (`grep git-receive-pack`); a pattern with `.(` in a search that is piped on (`grep -E "\.(js|ts)" x | head`), read as `. (...)`; `^` in a push (`HEAD^:claude/x`). Unchanged from before this reader: a message that holds `push --force`, `push -f` after `git push`, or `reset --hard` (`git commit -m "fix reset --hard crash"`) is denied by the older text patterns.
   - **One exception**, approved by Nicklas on 2026-12-06: the rebase push of an agent's own branch, exactly `git push --force-with-lease=<branch>:<sha> origin HEAD:<branch>`, with each condition on its own line: the same `<branch>` twice, starting with `claude/`, only `A-Za-z0-9._/-`, no `..`, no trailing slash, and a sha of exactly 40 lower-case hex. The command may hold nothing else; the sha is the commit the branch was last seen at, so the push fails if someone else moved it. Branches that do not start with `claude/` (`engineer/`, `t3/`, `main`, `development`, release branches) stay blocked.
   - **Outside what it sees.** It is a reading of the command text, not a sandbox. Config already in a file (an alias, `remote.*.push`, `push.default`, `url.*.pushInsteadOf`, a clone template) acts on the next git command; a script file; a program that runs git itself (`node -e`, `python`); a command built from pieces while it runs; an unknown runner before git (`pnpm exec git <alias>`), where only a push is still checked; and a bare `git push` or `git push origin HEAD` whose upstream is a protected branch. GitHub branch protection on the protected branches remains the real guard.
   - **Tests:** `.claude/hooks/tests/block-dangerous-git.test.mjs`: one test per spelling group (quotes or backslashes inside a word, a line continuation, git under another name, git's short forms, flags and refspecs in another order, config on the command line, a PowerShell backtick, a push it cannot read) and per fail-closed class (a subcommand that is not git's own, a variable that moves config, a `-c` key off the list, a `git config` write, syntax the reader does not model touching a push) against the hook, the same groups through `ratchets.mjs` as Bash and as PowerShell, one test per condition of the leased exception, and tests that commits mentioning a push, a heredoc commit, git inside `$(...)` or `(...)`, and everyday git commands stay allowed. One test per command on the always-denied list, read from this item (spaced, dashed, a path, `.exe`, any case, over ssh), against the hook and through the runner; a test that this item and the hook name the same list; tests for the far-program options, a push to `HEAD`, a config write behind a read flag and a shell after a pipe; and tests that ordinary shell without git (`[`, `[[`, `test`, assignment, `if`, `for`, `while`, `case`, `$(...)`, arithmetic, functions, pipes, here-documents) and ordinary PowerShell stay allowed.
2. `block-reward-hacks.sh` — no shell deletion of tests or `.github/workflows`
3. `protect-ratchet.sh` — denies the shell spellings in its tests, the usual ones, that remove, move, empty or overwrite `.cursor/hooks*`, `.claude/hooks/`, `.claude/settings*.json`, or `.cursor` and `.claude` themselves, with either path separator. It reads command text and is not a sandbox: it does not see a program that does the file work itself (`node -e`, a script, a `.NET` call, `patch`, `git apply`, `rsync`, `install`, an archive being unpacked), a delete aimed at a parent folder or a wildcard above these, a git command that restores a wider path, a folder reached in two steps or named by an option (`git -C`), or a path built at run time (variables, `Join-Path`, command output)
4. `block-pi-ci-sleep.sh` — no `sleep` ≥ 10s, no `gh pr checks --watch`, no for/while poll of `gh pr checks`; the one allowed wait is `node scripts/wait-for-checks.mjs <pr>` (ADR-0050)
5. `block-migration-prefix-collision.sh` — no `git add`/`commit` of `packages/db/migrations/NNNN_*.sql` when `origin/development` already has that prefix under another name
6. `block-name-kills.sh` — no stopping processes by name; see [Name kills hook (harness-v2/48)](#name-kills-hook-harness-v248)

The guard files check (`.claude/hooks/guard-files.mjs`, harness-v2/42) covers what the text guard cannot read. It looks at the files instead of the command: `.claude/hooks/**`, `.claude/settings*.json`, `.cursor/hooks/**` and Cursor's hook list beside that folder (neither exists today), and `.claude` or `.cursor` when either is a link.

- **What is accepted.** One record per guard file in `<git dir>/kc-guard-files/`, each replaced by an atomic rename, so hook calls running at once need no lock and wait on nothing. The first call in a checkout accepts the files as they are, byte for byte, so line endings the checkout wrote are part of what is accepted and a line ending changed later is a change. A guard file that is not read at that first call (unreadable, too large, or in a folder with too many files) is reported and nothing is accepted; the first call after it is read accepts the files as they are then. A link among the guard files is compared by its target and, for a link to a file, by that file's content. A link to a folder anywhere among the guard paths, `.claude` and `.cursor` themselves included, is not supported: it is not entered, it is reported by name as a link to a folder, and it is never accepted, so no change behind it can pass. No guard path in this repository is a link.
- **When it checks.** Before every shell tool call (Bash, PowerShell, Monitor) and after every Bash or PowerShell command, failed ones included, it compares the files with the accepted ones. Monitor has no after-hook; its change is caught at the next shell command, like a change made by a process a command left running.
- **What a catch does.** On any difference it names the files, as changed, removed, added, unreadable, too large to read, too many files to read, or a link to a folder. Changed and removed files come first, then what was not read, then what was added; past 40 lines the deny says how many more there are. Every later shell command in the checkout is then denied, in every session, until the files are as accepted or Nicklas allows the change. Nothing is restored or removed.
- **Its own work is bounded.** It reads only regular files, also behind a link to a file, and never waits on one: a pipe, a device, a folder where a file is expected or a link loop is reported as unreadable. Each call lists at most 2000 names and reads at most 16 MiB, by the check's own count. A folder whose names do not fit is reported as too many files to read, a file that does not fit as too large to read, and an accepted file inside such a folder is still read on its own, so its change is named. When it cannot compare, the shell call is denied with what is wrong. What the check does not bound: a guard path on a file system that does not answer stalls the call inside the system, and Claude Code's hook timeout then ends it.
- **The way out.** What was not read cannot be allowed: the deny then prints no command and says that Nicklas makes it readable, moves it out of the guard folders, or replaces a link to a folder with a real folder or removes it, and `allow` refuses with the same words. With the link gone, the next shell command names only what is left. Otherwise the deny prints one command, the `allow` that keeps the change, with the checkout's full path. Where that path cannot be quoted safely, the route is given in words. No command that puts files back is printed: the accepted content is not always the committed one. The files go back with the editing tools, or by Nicklas's hand. When the checker cannot start, the registration says to put it back with the editing tools or ask Nicklas.
- **Editing tools.** A Write or Edit change to a guard file is accepted when that file was as accepted just before the edit, by the after-hook of the same call. The file is taken by where its folder really is, whatever links the tool's path goes through: an edit through a link to a folder is the edit of the file it reaches, so it is accepted when that file is a guard file, records nothing when it is not, and is never reported as a changed, removed or added file. An edit of a file a guard link to a file points at, made through that file's own path, is not taken for an edit of the guard file and is reported. So an editing tool cannot accept a shell change by writing the same content again. The editing-tool hooks block only a write to the check's own records; a failure never blocks them, so a missing checker can be written back.
- **Branch switch, merge or pull.** One that brings other guard files is caught like any other change and stops the session once.
- **How Nicklas allows a change.** He runs the printed `node "<checkout>/.claude/hooks/guard-files.mjs" allow <code>` in his own terminal; without a code it lists the change and its code. The command refuses inside a Claude Code shell (`CLAUDECODE` set).
- **Not caught.** The session runs as the same OS user that owns the checker, its records and its registration. So a command that acts on the check's own records or entry points can mark its own change accepted, or switch the check off. Also not caught: a write by another command to a guard file in the moment between an editing tool's write to that file and its after-hook is accepted with the edit. Accepting only the content the tool wrote would close that for Write, whose payload holds it, but not for Edit, MultiEdit or NotebookEdit, whose result the hook cannot derive byte for byte.

Do **not** put factory learning in `sessionStart` context injection or in Cursor Automations **Memories** (`MEMORIES.md`). Cloud Agents may never see sessionStart; Memories is an unreviewed second source of truth. Prefer shell-command hook denials and always-applied rules / `AGENTS.md`. It does not keep a memory file of ratchets.

## When to propose a new ratchet

After checker fail or approver reject, if the mistake is a **recurring class** (not a one-off logic bug):

1. Fix the issue.
2. Add or tighten a hook/rule that would have caught it.
3. Keep the PR focused; explain the ratchet in the PR description.
4. Never weaken existing entries to make the PR green.

The **checker** may require this in `### Review feedback` on the second fail of the same class. The **planner** may comment the same requirement. Neither writes the hook or rule. The **implement** PR lands it. Ratchet files use the write-scope exception in `docs/agents/write-scope.md` — they are not a write-scope miss on that issue. Prefer a hook over a new always-applied rule when a deny/allow gate would have caught it — do not grow `.cursor/rules/` for one-off mistakes.

### Seed MCP stdio catalog owner ratchet (KIT-233)

`scripts/check-seed-mcp-stdio-catalog-owner.mjs` (CI via `node scripts/check-seed-mcp-stdio-catalog-owner.mjs`) fails when `seed/mcp/tests/server.test.ts` does not pin `SEED_MCP_TOOL_NAMES` to `["seed_apify", "seed_fk"]` exactly once, or when any other `seed/mcp/tests/**` file re-asserts that tuple. HTTP tests may assert the HTTP catalog is not those tool names without re-proving the stdio list. `scripts/tests/check-seed-mcp-stdio-catalog-owner.test.mjs` mutation-tests the checker. Prevents repeating the KIT-233 checker fails (duplicate stdio catalog in `server.test.ts`, then again in `http.test.ts`). Tighten only.

### Seed package import ratchet (KIT-9)

`scripts/check-import-boundaries.mjs` denies `@kit/db` and `packages/db` imports inside `seed/fkapi/`. Seed mappers talk to Postgres via `DATABASE_URL` only (ADR 0001). Tighten only — do not remove this check without superseding ADR 0001.

### Workflow secret-logging ratchet (KIT-7)

`scripts/check-workflow-secrets.mjs` fails CI when a `.github/workflows` `run:` step echoes or writes to `$GITHUB_OUTPUT` a Coolify deploy webhook / bearer-shaped value without `::add-mask::` in the same step. Prevents repeating the KIT-7 checker fail (unmasked `COOLIFY_DEPLOY_WEBHOOK_URL` in job logs). Tighten only.

### GitHub Actions workflow lint ratchet (KIT-7)

`scripts/lint-workflows.sh` (actionlint) runs in CI on every PR. Fails when a workflow file has invalid YAML, schema, or expression syntax (e.g. `secrets` in a job-level `if:`). Prevents shipping a push-triggered deploy workflow that silently never runs. Tighten only.

### Seed development proof DB ratchet (KIT-16)

`.claude/hooks/block-seed-substitute-db.sh` denies shell seed CLI / MCP invocations for the development lane when `DATABASE_URL` points at localhost, `127.0.0.1`, or a `*test*` database name, or when the command inline-overrides `DATABASE_URL` to those hosts or pairs `docker run … postgres` with a seed CLI. Prevents repeating the KIT-16 checker fail (proof rows on a substitute Postgres instead of real development). Fixture mode (`SEED_APIFY_FIXTURE`) and explicit `staging` lane are exempt. Tighten only.

### Coolify MCP control ratchet (KIT-17)

`.claude/hooks/block-coolify-rest-service-control.sh` denies shell commands that call Coolify REST `/api/v1/services/{uuid}/start|stop|restart` (including bare `curl` to those paths). Season-range runs must use the Coolify MCP `control` tool via `seed/coolify/mcp-call.sh` / `start-apify-job.sh`. Prevents repeating the first KIT-17 checker fail (REST start instead of MCP). Tighten only.

### Seed development proof DB ratchet (KIT-34)

`.claude/hooks/block-manual-seed-development-proof.sh` denies manual writes under `seed/mcp/proof-output/`. Agents record development-lane seed proof only via `scripts/record-seed-development-proof.sh`, which runs the committed `seed/mcp/scripts/verify-development-db.mjs` and `run-seed-apify-mcp-path.mjs` against the injected `DATABASE_URL` and writes `latest.txt`. `scripts/check-seed-development-proof-scripts.mjs` (CI via `pnpm check:seed-development-proof-scripts`) fails when those scripts are missing. Prevents repeating the KIT-34 checker fail (hand-typed dev-Postgres row counts in workpad/PR without a committed, executed verify path). Tighten only.

`.claude/hooks/block-hand-typed-seed-db-counts.sh` denies `git commit` messages on seed-proof branches that hand-type squad/club count patterns without referencing `verify-dev-catalog` or `kit-34-verify-output.json`. Use `seed/mcp/scripts/verify-dev-catalog.mjs` (or the record script above) and paste its JSON output — do not type counts by hand. Tighten only.

`scripts/check-seed-scope-isolation-test.mjs` (CI via `pnpm check:seed-scope-isolation-test`) fails when `seed/apify/tests/scope-isolation.test.ts` drops the cross-season isolation coverage (`runSeed` must not mutate `player_club_season` rows outside the requested scope). Prevents repeating the KIT-34 checker round-4 fail (2017/18 skip run mutating 2016/17). Tighten only.

`.claude/hooks/block-seed-apify-test-on-shared-db.sh` denies `@kit/seed-apify` vitest/test invocations when `DATABASE_URL` points at the shared development Postgres and `SEED_APIFY_TEST_DATABASE_URL` is not set to a disposable test database. `scripts/check-seed-apify-test-database-isolation.mjs` (CI via `pnpm check:seed-apify-test-database-isolation`) fails when any `seed/apify/tests/**` file that calls `resetDatabase` reads `process.env.DATABASE_URL` for `resetDatabase`/`createDb`. Prevents repeating the KIT-34 checker round-6 fail (shared dev Postgres wiped by `resetDatabase` during local test runs). Tighten only.

### Shared-lane test DROP ratchet (KIT-211, tightens KIT-73)

`.claude/hooks/block-reset-database-test-on-shared-db.sh` denies unfiltered `pnpm test` / `turbo run test` and package-filtered vitest for `@kit/db`, `@kit/api`, `@kit/seed-apify`, and `@kit/seed-fkapi` when `DATABASE_URL` is the shared development/staging/production lane unless that package’s dedicated `KIT_DB_TEST_DATABASE_URL` / `API_TEST_DATABASE_URL` / `SEED_APIFY_TEST_DATABASE_URL` / `SEED_FKAPI_TEST_DATABASE_URL` is a disposable test database (localhost / 127.0.0.1 / `*test*`). Matching only package names in the command missed repo-root turbo graphs.

`seed/fkapi/tests` and `packages/db/tests` must not read `process.env.DATABASE_URL` for `resetTestDatabase` / `resetDatabase` / `createDb`. They resolve `SEED_FKAPI_TEST_DATABASE_URL` and `KIT_DB_TEST_DATABASE_URL` (fallback localhost `kit_test`) and refuse a non-test URL before DROP. `scripts/check-seed-fkapi-test-database-isolation.mjs` and `scripts/check-kit-db-test-database-isolation.mjs` (CI via `pnpm check:seed-fkapi-test-database-isolation` / `pnpm check:kit-db-test-database-isolation`) fail when that contract drifts.

`.cursor/rules/test-database-isolation.mdc` tells agents not to load lane `DATABASE_URL` into vitest, not to DROP/reset against CX33, and not to one-off `ssl: false` migrate against the lane. Prevents repeating the KIT-211 wipe (empty development `public` after FK/`@kit/db` tests followed injected lane `DATABASE_URL`). Tighten only.

### Code quality ratchet

`biome.json` (format + lint), `oxlint.config.ts` with the vendored plugin under
`tools/oxlint/anti-slop/`, and the CI steps `pnpm typecheck`, `pnpm format:check`,
`pnpm lint:anti-slop`. `typecheck` runs each package's `tsconfig.test.json`, so test
files are typechecked too. Tighten only.

Two rules are deliberately at warn, not error, and are the ratchet targets:

- `lint/style/noNonNullAssertion` (Biome) — the existing `!` sites are mostly
  `const [row] = await …returning()`. Ratchet to error once those reads carry a guard.
- `anti-slop/no-unsafe-dictionary-type` — the remaining sites are the raw Transfermarkt
  and Football Kit Archive payloads that `normalize()` and `normalizeRawKit` exist to
  parse. Ratchet to error once those adapters parse through a schema.

`tools/oxlint/anti-slop/README.md` records which upstream rules we left out and why.

`lint/style/useImportType` is off for `apps/api/src/**`. This is not a ratchet target — do
not turn it on. Nest resolves constructor injection from `emitDecoratorMetadata`, and an
`import type` is erased at compile time, so the emitted `design:paramtypes` degrades to
`Function` and the module fails to build at runtime. Typecheck stays green, so CI only
catches it in the API tests and the container smoke test.

### Admin stamdata navigation ratchet (KIT-39)

`scripts/check-admin-stamdata-navigation.mjs` (CI via direct `node` invocation in `.github/workflows/ci.yml`) fails when `apps/admin/src/pages/MasterDataPage.tsx` `openRow` does not call `navigate(` for every `ADMIN_STAMDATA_LIST_ENTITY_TYPES` value (scoped to the `openRow` function body, not render-time branches), when `apps/admin/src/App.tsx` omits a drill route for club, league, player, season, kit, or club-season rows, or when an admin Data table page (`MasterDataPage`, `CollectorsPage`, `ClubDrillPage`, `LeagueDrillPage`, `PlayerDrillPage`) replaces the whole table (including `<thead>`) on loading/empty instead of only the `<tbody>` body. Prevents repeating the KIT-39 checker fails (plain club/season rows were a silent no-op on click; Master Data loading/empty dropped the table header). Tighten only.

### Admin design-token ratchet (KIT-39)

`scripts/check-admin-design-tokens.mjs` (CI via direct `node` invocation in `.github/workflows/ci.yml`) fails when `apps/admin/src/styles/admin.css` omits `--border-focus` or `--scrim` tokens, lacks a `:focus-visible` rule referencing `var(--border-focus)`, sets invented effective `font-size`/`font-weight`/`line-height` triples outside the four locked `type.*` roles (including font-weight-only overrides that inherit body size/line-height), uses the wrong semantic token on the active Top tab underline (`fill.primary`, not `content.primary`), omits nested-radius shrink on `.login-card .field input`, uses non-compact chip inset (`space.inset.sm`), caps `.drill-page` to the Astro 960px column, or uses raw hex/`rgb`/`rgba` literals outside `:root`. Prevents repeating the KIT-39 checker fails on invented admin typography, missing focus rings, untokenized scrim, and wrong spacing/radius roles (passes 1, 3, and 5). Tighten only.

### Ops MCP catalog evidence ratchet (KIT-17)

`.claude/hooks/block-manual-getmcptools-evidence.sh` denies manual writes under `.cursor/getmcptools-evidence/`. Agents record in-session catalog proof only via `scripts/record-getmcptools-evidence.sh <server>` fed with **this session's** `GetMcpTools` JSON. Prevents repeating the second KIT-17 checker fail (marking MCP-catalog AC complete without catalog evidence). Dashboard registration for Cloud Agents remains human-only (`KIT-18`). Tighten only.

### Implement/checker loop ratchet (KIT-23, tightened KIT-24)

`.cursor/rules/pre-review-gate.mdc` — implement must pass the mechanical gate (mergeable against the integration lane, full test graph, typecheck of packages whose tests you edited, all required GitHub checks including image/deploy smokes, boot-env class, matching helpers including the UI/layout helper when the issue cites the design lock, lock reads, AC/What-to-build evidence) before `In Review`. Checker must dump every hard finding in one fail (no drip-feed). A red CI job is not a Spec-clean license; pending checks are not a Standards-early-fail. Spec source is the whole issue body. Prevents repeating the KIT-23 five-round loop and the KIT-24 seven-round loop. Tighten only.

### FK seed test isolation ratchet (KIT-22 / KIT-144)

`scripts/check-seed-fkapi-test-isolation.mjs` (CI via `pnpm check:seed-fkapi-tests`) fails when `seed/fkapi/tests/**` hardcodes Transfermarkt or `national_team` `external_id` values in prerequisite INSERTs, defines a local `seedApifyPrerequisites` / `seedNationalTeamPrerequisites`, calls `seedApifyPrerequisites` or `seedNationalTeamPrerequisites` without an allocated scope from `seed/fkapi/tests/fixture-scope.ts`, calls `createR2ObjectStore` (live lane R2), or drops NationalTeam hermetic fixtures (`denmark-national-kits.json` + `allocateNationalTeamTestFixtureScope` / `seedNationalTeamPrerequisites` / `createScopedNationalTeamFixtureFetchAdapter`). Prevents repeating the KIT-22 unique-constraint collisions and keeps live FKApi/R2 out of CI for NationalTeam kit grain tests (KIT-144). Tighten only.

### Push behind development ratchet (KIT-23)

`.claude/hooks/block-push-behind-development.sh` denies `git push` when the current branch is behind `origin/development`. Prevents repeating the KIT-23 checker fail (unmergeable PR because the feature branch was never rebased after `development` moved). Pushes to `development`, `staging`, and `production` are exempt. The hook evaluates the checkout and branch actually being pushed, not its own working directory: the hook input `cwd`, then `git -C <dir>` and `cd <dir> &&` prefixes, then a named refspec's source ref (no refspec = the directory's HEAD). When the directory cannot be determined with certainty it falls back to the base directory's HEAD, never to a more permissive result. The deny message names the directory and branch it checked. Fixed 2026-10-15: from a git worktree the hook used to check the main checkout, which blocked an up-to-date PR #313 branch and would have allowed a behind worktree branch. `.claude/hooks/tests/block-push-behind-development.test.mjs` drives it against scratch repos. Tighten only.

### Seed DB proof evidence ratchet (KIT-34)

`.claude/hooks/block-hand-typed-seed-db-counts.sh` denies `git commit` messages on seed-proof work that hand-type development-lane squad/club row counts (e.g. `476 rows`, `14/14 clubs`, `fetched:0, skipped:14`) without referencing `verify-dev-catalog` or `kit-34-verify-output.json`. Run `seed/mcp/scripts/verify-dev-catalog.mjs` and paste its JSON output as evidence instead. Prevents repeating the KIT-34 checker fail (Linear/PR claims that contradict the live `DATABASE_URL`). Tighten only.

`scripts/check-seed-scope-isolation-test.mjs` (CI via `pnpm check:seed-scope-isolation-test`) fails when `seed/apify/tests/scope-isolation.test.ts` drops the cross-season isolation coverage (`runSeed` must not mutate `player_club_season` rows outside the requested scope). Prevents repeating the KIT-34 checker round-4 fail (2017/18 skip run mutating 2016/17). Tighten only.

`.claude/hooks/block-seed-apify-test-on-shared-db.sh` denies `@kit/seed-apify` vitest/test invocations when `DATABASE_URL` points at the shared development Postgres and `SEED_APIFY_TEST_DATABASE_URL` is not set to a disposable test database. `scripts/check-seed-apify-test-database-isolation.mjs` (CI via `pnpm check:seed-apify-test-database-isolation`) fails when any `seed/apify/tests/**` file that calls `resetDatabase` reads `process.env.DATABASE_URL` for `resetDatabase`/`createDb`. Prevents repeating the KIT-34 checker round-6 fail (shared dev Postgres wiped by `resetDatabase` during local test runs). FK seed and `@kit/db` tests are the KIT-211 ratchet. Tighten only.

### Mobile design-system inventory ratchet (KIT-23)

`.cursor/rules/design-system.mdc` requires flagging (not inventing) any `apps/mobile` screen or component not named in `docs/design-system.md` Scope §Included or Components inventory before writing it. Prevents repeating the KIT-23 checker fail (invented primitives like `Screen`/`FieldLabel` and unflagged auth-screen gaps). Tighten only.

### Workflow API boot env ratchet (KIT-23)

`scripts/check-workflow-api-boot-env.mjs` (CI via `pnpm check:workflow-api-boot-env`) fails when a `.github/workflows` `run:` step `docker run`s the API image (`kit-api` / `kit-deploy-api`) without `BETTER_AUTH_SECRET` and `BETTER_AUTH_URL`. Prevents repeating the KIT-23 checker fail #4 class (deployable image cannot boot because Identity requires those names at Nest bootstrap). Tighten only — extend `REQUIRED_DOCKER_ENV` when new vars become mandatory at boot. Do not list `JWT_SECRET`; Nest no longer reads it.

### Mobile tab bar anatomy ratchet (KIT-23)

`scripts/check-mobile-tab-bar.mjs` (CI via `pnpm check:mobile-tab-bar`) guards the locked native tab bar in `apps/mobile/app/(tabs)/_layout.tsx`: it fails unless the layout renders `NativeTabs` with the five triggers in the locked order (`collection`, `inbox`, `search`, `wishlist`, `profile`), Søg is the center tab, every tab carries its Danish label, and capture stays the Samling header action (`collection-header.tsx` `Tilføj trøje` / `add`) rather than a tab. Prevents repeating the KIT-23 checker fail #4 (text-only tabs) and the 2026-09-05 native-tabs regression risks (drifted order, capture re-added as a tab). Tighten only. *(Superseded the pre-2026-09-05 floating-capsule `tabBarIcon` check when the Tab bar lock moved to native tabs.)*

### Mobile design-token ratchet (KIT-24)

`scripts/check-mobile-design-tokens.mjs` (CI via `pnpm check:mobile-design-tokens`) fails when any `apps/mobile` `.ts`/`.tsx` file outside `src/kit-theme/primitives.ts` contains a raw hex or `rgb`/`rgba` color literal. Prevents repeating the KIT-24 checker fails (invented Banner hex colors in round 3; unflagged Sheet scrim `rgba` and `surface.raised` gap in round 4). Tighten only. Since ticket 35 the same script also refuses raw numeric style values (empty baseline `scripts/mobile-style-baseline.json`). The old-theme ratchets (static `color` import, webfont fallback through the old type roles, semantic colour key allow-list for `tokens.ts`) were removed with the old theme: superseded, not loosened.

### Mobile tab bar icon ratchet (KIT-42)

`scripts/check-mobile-tab-bar.mjs` exposes `tabTriggerNames(source)` to count and order the `NativeTabs.Trigger` route names. `scripts/tests/check-mobile-tab-bar.test.mjs` (CI via `node --test` in `.github/workflows/ci.yml`) imports `tabTriggerNames` and `checkMobileTabBar` from the real script (mirroring `check-pr-write-scope.test.mjs` → `scripts/lib/pr-write-scope.mjs`) and mutation-tests that removing a trigger drops the count below five, breaks the locked order, and that re-adding an `add`/`capture` trigger fails `checkMobileTabBar({ layoutSource })`. Prevents repeating the KIT-42 checker round 3 fail (ratchet weakened to substring match only) and round 6 fail (hand-duplicated counting logic in the self-test), now retargeted at the native-tabs contract. Tighten only.

### Mobile peer stub typography ratchet (KIT-121)

`scripts/check-mobile-peer-stub-typography.mjs` (CI via `pnpm check:mobile-peer-stub-typography`) fails when `ListPeerStubRow` in `apps/mobile/src/components/profile-ui.tsx` uses `<Text variant="body">` instead of locked `<Text variant="headingSm">` for the collector handle or initial badge (docs/design-system.md Type table — Thread row, conversation header, Detaljer stub parity). `scripts/tests/check-mobile-peer-stub-typography.test.mjs` imports `checkMobilePeerStubTypography` from the real script and mutation-tests that swapping either `{handle}` or `{initial}` to the body Text variant fails. Prevents repeating the KIT-121 checker fail (Detaljer stub handle on `type.body` while Thread row uses `headingSm`). Tighten only.

### Mobile tab-bar pixel-reserve ratchet (KIT-42)

`scripts/check-mobile-design-tokens.mjs` also fails when a named tab-bar layout module exists in `apps/mobile/src/theme/` or when any `apps/mobile/src/theme/**` file  exports `floatingTabBarLayout` / `tabBarReserve`. Prevents repeating the KIT-42 checker round 7 fail (named pixel-reserve token contradicting `docs/design-system.md` Layout constraints). Tighten only.

`scripts/check-mobile-design-tokens.mjs` also fails when any exported function under `apps/mobile/src/components/**` or `apps/mobile/app/**` composes three or more `space.*` tokens into a returned offset/reserve value **and** is imported by two or more `apps/mobile/app/(tabs)/**` screens — shape-based detection, not a name/path allow-list. `scripts/tests/check-mobile-design-tokens.test.mjs` (CI via `node --test`) imports `findComposedPixelReserveViolations` / `isComposedPixelReserveExport` from the real script and mutation-tests that a relocated `useTabBarContentPadding`-shaped helper reused across tab screens fails. Prevents repeating the KIT-42 checker round 8 fail (pixel-reserve constant evading the round-7 theme-path ratchet by moving to `shortcut-chip-row.tsx`). Tighten only.

### Mobile icon-button hit-target ratchet (KIT-42)

`scripts/check-mobile-design-tokens.mjs` also fails when an `apps/mobile/src/components/**` file has an icon-only `Pressable` (`accessibilityRole="button"` + `hitSlop={8}` + `<Ionicons`) without an explicit `minWidth`/`minHeight` 44 style — use `IconButton` or inline 44×44. Prevents repeating the KIT-42 checker round 7 fail (`Sheet` close button ~40×40). Tighten only.

### Vision log save-action ratchet (KIT-27)

`packages/api-contract/tests/vision-save-action.test.ts` (CI via `pnpm test`) fails when `resolveVisionSaveAction` does not return a `userAction` for every `VisionJobStatus`. `scripts/check-vision-log-save-action.mjs` (CI via `pnpm check:vision-log-save-action`) fails when `apps/mobile/app/(tabs)/add.tsx` does not call the shared resolver. `apps/api/tests/collection.test.ts` integration case **"sets VisionLog userAction when Save enqueues vision without client visionJobId"** fails when the server-side fallback enqueue path leaves `vision_log.user_action` null (lost/never-sent `visionJobId`). Prevents repeating the KIT-27 checker fail (VisionLog rows left with `userAction: null` at Save). Tighten only.

### Mobile collection UI evidence ratchet (KIT-43)

`scripts/check-mobile-collection-ui-evidence.mjs` (CI via `pnpm check:mobile-collection-ui-evidence`) fails when `apps/mobile/src/components/genveje-sheet.tsx` exists without the paired pure-logic module `apps/mobile/src/components/genveje-sheet-logic.ts`, vitest file `apps/mobile/tests/genveje-sheet.test.ts` importing that module with locked AC markers (Sheet titles `Genveje` / `Ny genvej`, Gem disabled until club, edit club label seed, manage-row `Flyt` name, delete-active fallback to Alle), or when the sheet omits `accessibilityLabel="Flyt"` on the manage drag-handle. `scripts/tests/check-mobile-collection-ui-evidence.test.mjs` (CI via `node --test`) mutation-tests the ratchet. Prevents repeating the KIT-43 checker round-2 fail (UI ACs ticked without mechanical evidence around the expo-sqlite-on-web blocker). Tighten only.

### Mobile wishlist UI evidence ratchet (KIT-133)

`apps/mobile/src/testing/wishlist-ui-evidence.ts` with vitest in `apps/mobile/tests/wishlist-ui-evidence.test.ts` (CI via `pnpm --filter @kit/mobile test -- wishlist-ui-evidence`) fails when `apps/mobile/src/components/wishlist-screen.tsx` exists without the paired pure-logic module `apps/mobile/src/components/wishlist-sheet-logic.ts`, vitest file `apps/mobile/tests/wishlist-sheet.test.ts` importing that module with locked AC markers (titles `Ønske` / `Nyt ønske` / `Rediger ønske`, Gem disabled until a criterion), when the sheet gives its `EmptyState` a body line (the lock lists a title and a button), when `apps/mobile/src/wishlist/wish-form-screen.tsx` picks a side without `ClubPickerOverlay` or a season through a nested Sheet instead of `SeasonPickerOverlay` + `ListRow`, or when the sheet omits `borderSubtle` hairlines between grouped manage rows, when `apps/api/src/wishlist/wishlist.service.ts` `writeToValues` mints dummy `id`/`userId` or returns `WishlistRow` instead of criteria-only values, or when `packages/domain/src/wishlist.ts` carries narrating JSDoc on `hasWishlistCriterion` / `buildWishlistAndMeta` / `buildWishlistAutoName`. The same vitest file mutation-tests the ratchet via `checkMobileWishlistUiEvidence` overrides. Prevents repeating the KIT-133 checker fail (empty-state anatomy, nested season Sheet, list-row hairlines, API slop). Tighten only.

### Mobile custom drag-reorder ratchet (KIT-44)

`scripts/check-mobile-drag-reorder.mjs` (CI via `pnpm check:mobile-drag-reorder`) fails when `apps/mobile/src/components/genveje-sheet.tsx` uses `PanResponder`, omits `react-native-gesture-handler` + `react-native-reanimated` + `useSharedValue` for drag offset, when `styles.dragHandle` lacks `minWidth`/`minHeight` 44, or when `Gesture.Pan().onUpdate` calls `runOnJS`/`scheduleOnRN` (per-frame RN-runtime bridge). `scripts/tests/check-mobile-drag-reorder.test.mjs` (CI via `node --test`) mutation-tests the ratchet. Prevents repeating the KIT-44 checker round-2/3 fails (undersized drag handle, banned `PanResponder`/per-frame `setState`, and per-frame `runOnJS` in `onUpdate` on the same reorder surface). Tighten only.

### Mobile add form-wiring ratchet (KIT-48)

`scripts/check-mobile-add-form-wiring.mjs` (CI via `pnpm check:mobile-add-form-wiring`) fails when a `TextInput` under `apps/mobile/app/(tabs)/add/**` is bound to local `useState` but never wired to capture-session `mutate`/save, when `apps/mobile/app/(tabs)/add/confirm.tsx` saves photos with one route-level `defaultPhotoSource` instead of per-photo `photo.source`, or when the Flere detaljer notes field is not stored on the capture-session draft via `setDraftNotes`/`draft.notes`. `scripts/tests/check-mobile-add-form-wiring.test.mjs` (CI via `node --test`) mutation-tests the ratchet. Prevents repeating the KIT-48 checker round-3 fail (notes TextInput silently disconnected; gallery-first photos mislabeled as camera at Save). Tighten only.

### Mobile add confirm-redirect ratchet (KIT-48)

`scripts/check-mobile-add-confirm-redirect.mjs` (CI via `pnpm check:mobile-add-confirm-redirect`) fails when `apps/mobile/app/(tabs)/add/confirm.tsx` redirects on `!state` before `usePersistedCaptureSession` exposes `isSessionResolved`, when the hook omits synchronous `loadPersistedCaptureSession` on first render, or when `apps/mobile/tests/confirm-redirect.test.ts` drops the regression case for redirect deferred until session lookup resolves. `scripts/tests/check-mobile-add-confirm-redirect.test.mjs` (CI via `node --test`) mutation-tests the ratchet. Prevents repeating the KIT-48 checker round-4 fail (Confirm self-redirects to the chooser on every mount before the persisted session loads). Tighten only.

### Mobile add upload-files ratchet (KIT-48)

`scripts/check-mobile-add-upload-files.mjs` (CI via `pnpm check:mobile-add-upload-files`) fails when `apps/mobile/app/(tabs)/add/index.tsx` bypasses `pickUploadFiles` for Upload filer, when `apps/mobile/src/capture/pickUploadFiles.ts` omits a `pickDocumentImages` branch, when `apps/mobile/src/capture/pickDocumentImages.ts` does not use `expo-document-picker`, or when `apps/mobile/tests/pick-upload-files.test.ts` drops the Files/documents regression case. `scripts/tests/check-mobile-add-upload-files.test.mjs` (CI via `node --test`) mutation-tests the ratchet. Prevents repeating the KIT-48 checker round-4 fail (Upload filer only opens the Photos library). Tighten only.

### Mobile add camera-resume ratchet (KIT-48)

`scripts/check-mobile-add-camera-resume.mjs` (CI via `pnpm check:mobile-add-camera-resume`) fails when `apps/mobile/app/(tabs)/add/capture.tsx` does not resolve a resumable camera session on mount, pass resumed photos into `CaptureCameraSession` `initialPhotos`, or clear the active camera pointer when navigating to Confirm; when `apps/mobile/src/capture/captureSessionPersistence.ts` omits `resolveResumableCameraSession` or does not mark the active in-progress session when persisting camera shots; when `apps/mobile/src/capture/captureSessionActivePointer.ts` omits `getActiveCameraCaptureSessionId`; when `apps/mobile/src/capture/CaptureCameraSession.tsx` omits `initialPhotos`; or when `apps/mobile/tests/capture-session-persistence.test.ts` drops the camera-resume or atomic-replace regression cases. Prevents repeating the KIT-48 checker round-6 fail (SQLite writes per shot but CaptureScreen remount could not recover them). Tighten only.

### Mobile capture dead-export ratchet (KIT-48)

`scripts/check-mobile-capture-dead-exports.mjs` (CI via `pnpm check:mobile-capture-dead-exports`) fails when `apps/mobile/src/capture/captureFlow.ts` keeps dead `createPersistedCaptureSessionFromPhotos` after the persistence refactor or places re-exports between import blocks instead of grouping imports at the top. Prevents repeating the KIT-48 checker round-1/round-6 fail (leftover dead code after capture refactors). Tighten only.

### Mobile paywall IAP ratchet (KIT-134)

`scripts/check-mobile-paywall-iap.mjs` (CI via `node scripts/check-mobile-paywall-iap.mjs`) fails when `apps/mobile/package.json` omits a declared `react-native-iap` dependency while `apps/mobile/src/components/paywall-sheet.tsx` exists, when `apps/mobile/src/premium/react-native-iap.d.ts` hand-rolled ambient stub remains, when `apps/mobile/src/premium/native-store-billing.ts` omits a SAFETY-justified `require("react-native-iap")`, when the paywall dock uses the wrong Button variants (Månedlig primary, Årlig secondary, Gendan køb tertiary — not secondary for Restore), when paywall source hardcodes kroner display prices, omits `typography.mono` for store prices, or when `apps/mobile/src/premium/store-billing-client.ts` `require`s the native IAP module without a `SAFETY:` justification. `scripts/tests/check-mobile-paywall-iap.test.mjs` (CI via `node --test`) mutation-tests the ratchet. Prevents repeating the KIT-134 checker fail (dropped store SDK seam, ambient declare-module stub, wrong Button dock variants, hardcoded prices, and anti-slop SAFETY miss on native IAP require). Tighten only.

### Mobile inbox conversation chrome ratchet (KIT-118)

`apps/mobile/tests/inbox-conversation-chrome.test.ts` and `apps/mobile/tests/message-composer-field-border.test.ts` (CI via `pnpm test` / `@kit/mobile` vitest) fail when wide inbox Samtale on `apps/mobile/app/(tabs)/inbox/index.tsx` auto-selects `conversations[0]`, races `loadConversations()` in parallel with GET detail on open, omits `setConversationVisible` / `refreshUnreadCount` wiring, when `apps/mobile/src/components/floating-tab-bar.tsx` does not hide on `conversationVisible`, when `apps/mobile/src/components/conversation-view.tsx` omits `onConversationOpened`, or when `apps/mobile/src/components/message-composer.tsx` omits locked focus tokens via `composerFieldBorder`. Prevents repeating the KIT-118 checker fail (wide Samtale kept the Tab bar, auto-marked read, stale unread badge, composer focus tokens). Tighten only.

### Implement ADW production gh ratchet (KIT-54)

Archived with the Pi harness to `KitCollective/kit-pi-harness` (commit `cb548428`); it no longer runs in this repo.

`harness/tests/implement-adw.test.mjs` drives `createGhClient` / `createTypecheckTouched` with fake `runCommand` only (not injected `fakeGh`). Coverage that must stay:

- **"production createGhClient pushes the rebased head, waits through pending required checks, and ignores optional pending"** — rebase is followed by a push of the issue branch, `gh pr create` has `--head` and non-empty `--body` (non-interactive `gh` requires both `--title` and `--body`), a first pending required-check snapshot never becomes green before Linear `setStatus`, optional pending checks must not block.
- **"resolvePrCreateBody and createPr always send non-empty --body (non-interactive gh)"** — omitting `body` still passes `--body` with a default; blank body is rejected in favor of the default (KIT-150: `must provide --title and --body`).
- **"production createGhClient does not move to In Review on MERGEABLE empty rollup when required checks are pending"** — `MERGEABLE` + empty `statusCheckRollup` + `gh pr checks --required` throw (exit 8) must **not** call `setStatus`.
- **"typecheckTouched skips pnpm when the diff has no workspace packages"** — empty touched set does not spawn `pnpm`.
- **"typecheckTouched fails closed when pnpm is missing and workspace packages are touched"** — missing `pnpm` (ENOENT) fails closed when packages are in the diff.
- **"completeImplementAdw skips worker typecheck when the open PR is MERGEABLE and required checks are already green"** — do not spawn worker `pnpm typecheck` when GitHub `test` is already SUCCESS (KIT-116 parked on local typecheck despite green CI).
- **"completeImplementAdw still moves to In Review when worker typecheck fails and GitHub required checks are green"** — a throwing worker typecheck does not abort implement-exit; GitHub required checks remain the gate.

`scripts/check-implement-adw-production-gh.mjs` (CI via `node` in `.github/workflows/ci.yml`) fails when that coverage is deleted. `scripts/tests/check-implement-adw-production-gh.test.mjs` mutation-tests the ratchet. Prevents repeating KIT-54 checker fail #2 (job-seam fakes skipped production push/wait) and fail #3 (empty rollup / exit 8 fail-open; pnpm spawned on harness-only diffs), and KIT-150 (PR create without `--body` in non-interactive `gh`). Tighten only.

### Change selection (factory.config.json `checks`)

`scripts/select-checks.mjs` (CI) and `scripts/verify.mjs --changed` (local) read the same `checks` table. A changed global path, or a file that no suite and no `ignoredPaths` glob names, selects everything. `scripts/tests/select-checks.test.mjs` fails when a tracked file is named by nothing, or a package suite does not name a workspace package it depends on. A test that reads a file outside its package adds that path to its suite. The merge queue and the `staging` and `production` lanes run everything.

### Factory CI test-job ratchet (KIT-75)

`scripts/check-factory-ci-tests.mjs` (found and run by `scripts/run-ratchets.mjs` in `.github/workflows/ci.yml`) fails when the required GitHub `test` gate stops waiting for one of `select`, `static`, `apps`, `api` or `image`, when the `static` job stops running the ratchet runner with the factory tests, the signup create contract or the Optio plugin checks (or lets one fail quietly), or when the merge queue would run only a selection. The runner finds every `scripts/check-*.mjs` and every script and hook test by name, so none has to be listed. `scripts/tests/check-factory-ci-tests.test.mjs` mutation-tests the ratchet. Needles are asserted on expanded `run:` / script bodies only. Tighten only.

### Checker pass workpad ratchet (KIT-106)

`harness/tests/checker.test.mjs` (`clean workpad + MERGEABLE + green checks moves to Ready for merge`) and `factory-checker workpad records Grok token counts` in `harness/tests/token-use.test.mjs` keep these locks:

- Checker pass updates the existing workpad (same comment) with `All good — checker pass` under `### Status`.
- `### Review feedback` stays exactly the three-axis pass lines (`- Spec: (none)`, `- Standards: (none)`, `- Slop: (none)`) so `reviewFeedbackIsClean` remains true.
- Checker pass keeps `### Loop counters` (preserves counts, or writes `ciFailCycles: 0` / `reviewLoops: 0` when Pi stripped the heading) so Auto-merge can parse the cap.
- Factory-checker token use lands on that same workpad after pass.

Prevents repeating the KIT-105 silent pass (status flip only, no durable note or token line). Tighten only.

### Factory checker spawn ratchet (KIT-56)

Archived with the Pi harness to `KitCollective/kit-pi-harness` (commit `cb548428`); it no longer runs in this repo.

`scripts/check-factory-checker-spawn.mjs` (CI via `pnpm check:factory-checker-spawn`) fails when factory-checker loses mechanical spawn allowlist (`harness/checker-spawn.mjs` + `harness/factory-checker-tools.ts`), `linear_cli` host-tool wiring, explicit three-axis pass verdict guard (`reviewFeedbackIsClean`), missing Slop axis guard (`reviewFeedbackMissingSlopAxis`), three-axis pass lines (`REVIEW_PASS_FEEDBACK_LINES`), read-only Slop sub-agent (`.pi/agents/slop.md` + `SLOP_AGENT_MEMORY_EXCLUDED_TOOLS`), `subagent` on parent allowlist, missing-PR fail-move, or GitHub wait timeout fail-move. Prevents repeating the KIT-56 checker fail (prompt-only tool deny and silent pass on missing/empty `### Review feedback`). Tighten only.

### Factory checker Slop axis ratchet (KIT-126)

`harness/tests/checker.test.mjs` (`missing Slop axis fails`, `three-axis pass`, `Slop findings preserved with Spec and Standards`, `factory-checker allowlist includes subagent and Slop child excludes memory writes`, `slopAgentToolArgs excludes memory writes`) and `scripts/tests/check-factory-checker-spawn.test.mjs` keep these locks:

- The factory checker runs Spec, Standards, and Slop in one pass — not as a pre-gate.
- `reviewFeedbackIsClean` requires exactly `- Spec: (none)`, `- Standards: (none)`, `- Slop: (none)`; bare `- (none)` is rejected.
- `applyCheckerFailWorkpad` never falls back to legacy `- (none)` — use `REVIEW_FEEDBACK_HARNESS_INCOMPLETE` instead.
- Read-only Slop child: `applySlopAgentSpawnEnv()` calls `slopAgentToolArgs()` at factory-checker spawn; `harness/slop-agent-tools.ts` (via `.pi/agents/slop.md` `subagentOnlyExtensions`) and `harness/factory-checker-tools.ts` consume `SLOP_AGENT_MEMORY_EXCLUDED_TOOLS` + `SLOP_AGENT_PI_ARGS`.
- **`SLOP_AGENT_PI_ARGS` is newline-joined, never NUL** — Node `spawn` rejects env values with `\0` (KIT-116 factory-checker never started). `"applySlopAgentSpawnEnv calls slopAgentToolArgs and wires both env keys"` asserts no null byte and round-trips via `split("\\n")`.

Prevents repeating the KIT-126 checker fail (dead `SLOP_AGENT_MEMORY_EXCLUDED_TOOLS` export, stale `- (none)` fail fallback, incomplete spawn-ratchet doc). Tighten only.

### Webhook mem_limit (KIT-116 OOM)

`harness/tests/compose-worker.test.mjs` (`docker-compose runs webhook + one replica`) requires `mem_limit: 5g` and forbids `768m`. `harness/host.md` names **mem_limit 5g**. Prevents repeating the KIT-116 factory-checker `pi exited null` (cgroup OOM while implement KIT-119 was live). Tighten only.

### Implement write-scope retry (KIT-119)

`harness/tests/implement-ci-retry.test.mjs` (`job-queue re-runs implement on write-scope retry until In Review`) keeps the slot on `{ writeScopeRetry: true }` the same way as CI retry. The cheap-retry bound **yields** the slot instead of a retry-cap hold. Prevents repeating KIT-119 sitting Implementing with an empty slot after an out-of-glob path (`apps/admin/...`) while resume skipped it for write-scope overlap. Tighten only.

### Implement Gate format-check and cheap retry

Archived with the Pi harness to `KitCollective/kit-pi-harness` (commit `cb548428`); it no longer runs in this repo.

`scripts/check-implement-cheap-retry.mjs` (CI via `node` in `.github/workflows/ci.yml`) plus `harness/tests/implement-adw.test.mjs` / `harness/tests/implement-ci-retry.test.mjs` / `harness/tests/resume.test.mjs` keep these locks:

- Gate (`.pi/agents/gate.md`) runs `pnpm format:check` or `biome ci .`. Format-fail is red. Do not treat format as typecheck. Typecheck may be yellow.
- Worker image installs global `@biomejs/biome@2.5.10` so Gate does not need worktree `node_modules`.
- `completeImplementAdw` format-check is a safety net after Pi: a throwing `formatCheck` runs Mechanical close (`formatApply` / `biome check --write`) first. Apply success + re-check green reaches In Review without `formatRetry`. Apply missing or still-red stays Implementing (`formatRetry: true`) even when GitHub required checks are green, **except** maxBuffer / ENOBUFS (`isFormatInfraError`) which is infra — not format-red — and still reaches In Review when GitHub is green (KIT-125 / KIT-130).
- A CONFLICTING PR during the GitHub wait is rebased in-process (`conflictRebase`, cap 3). After the cap or a real conflict abort, implement-exit writes conflict feedback and `ciRetry` with `ciFailureClass: "logic"` (full Builder, not slim). A required-check log that is biome/`format:check` only is applied in-process (`classifyCiFailure` → `format`). Outdated lockfile (`ERR_PNPM_OUTDATED_LOCKFILE`) is applied in-process (`classifyCiFailure` → `lockfile` → `pnpm install --lockfile-only`). Logic / unknown CI still retries Pi; `shouldSlimCheapRetry` keeps slim context only for mechanical classes (format/lockfile/migration) and write-scope/first-pass — not logic/unknown.
- Green light (pre-Gh-wait): format mechanical + lockfile mechanical + clean-tree before rebase; workpad honesty claims are verified against git/CI before In Review.
- Stuck Review feedback (same fingerprint ≥ `STUCK_FEEDBACK_CAP`) parks the issue (`Parked` + `ready-for-human`). Checker Spec-green requires Evidence/Validation/AC ticks (`evaluateSpecEvidenceFloor`).
- First-pass pack (`harness/first-pass.mjs` + `.pi/first-pass-classes.json`): ticket/workpad slice brief + Hermes top-3 in implement append (slim append on cheap/first-pass resume); `collectFirstPassViolations` before In Review uses **registry scanners only** → `firstPassRetry`. Checker tags `[first-pass:<id>]` when registry matches; 2× same Standards/Slop class bumps `### First-pass candidates` and requires a JSON ratchet land. Checker-fail that is only tagged first-pass uses First-pass resume (Skip Scout/helpers). Do not spawn Gate — Mechanical close owns format/typecheck. Helpers spawn one at a time (nest → drizzle → expo → ui-ux).
- First implement run still Scout → helpers → Gate. `{ ciRetry: true }` / `{ writeScopeRetry: true }` / `{ formatRetry: true }` retries **Skip Scout** and skip helpers. Prompt includes workpad `### Review feedback` and requires the CI excerpt, pointing at the class (format vs lockfile vs migration prefix). Cheap retry is the **same Implementing stay**, not a new try.
- Cheap retries do **not** increment `reviewLoops` / `ciFailCycles`, do **not** post `implementRetryCapComment`, and do **not** make resume skip. After the cheap-retry bound the slot yields; resume may enqueue again. Stale retry-cap comments do not hold Implementing.

Prevents repeating KIT-125 (five false format cheap-retries → retry-cap hold, never In Review while GitHub was green). Tighten only.

### Implement checker-fail resume findings (KIT-116)

Archived with the Pi harness to `KitCollective/kit-pi-harness` (commit `cb548428`); it no longer runs in this repo.

`scripts/check-implement-checker-fail-resume.mjs` (CI via `node` in `.github/workflows/ci.yml`) plus `harness/tests/implement-ci-retry.test.mjs` / `harness/tests/role-comments.test.mjs` / `harness/tests/checker.test.mjs` keep these locks:

- Checker-fail implement resume uses the same `extractReviewFeedback` as cheap CI retry and **inlines** `### Review feedback` in the Composer prompt. Fix **every** workpad axis (Spec / Standards / Tests / Slop). GitHub `[factory-checker/slop]` threads are a subset.
- Bounce from Review is **Builder resume from Review**: Skip Scout; Skip Draft unless a new write-scope scaffold is required; spawn only helpers the findings need. Cheap retry (`{ ciRetry: true }` / `{ writeScopeRetry: true }` / `{ formatRetry: true }`) still Skip Scout/helpers entirely.
- Spawn `ui-ux` when write-scope touches `apps/mobile` / `apps/web` / `apps/admin`, or when findings mention tokens, typography, or layout. The box reads `.pi/roles/implement.md` — not Cursor skills.
- `checkerFailComment` includes the finding lines under Spec / Standards / … headings (KIT-116-class 2–5 findings verbatim; huge dumps truncate with a workpad pointer). One role comment per transition. Linear Agent stays empty.

Prevents repeating KIT-116 loop 2 (resume prompt was only «fix the class»; GitHub Slop showed unused; Nicklas could not read Standards on Linear). Tighten only.

### Factory checker Slop GitHub threads ratchet (KIT-127)

`scripts/check-factory-checker-spawn.mjs` and `scripts/tests/check-factory-checker-spawn.test.mjs` keep these locks:

- `completeChecker` fail with a linked PR always calls `syncSlopReviewThreadsSafely` (empty Slop findings still resolve stale `[factory-checker/slop]` threads).
- `syncSlopReviewThreadsSafely` isolates GitHub sync errors so Linear still moves to Implementing or Ready for merge.
- `harness/slop-review.mjs` posts inline comments only for postable Slop hunks (`isPostableSlopFinding`); pathless `Slop/` lines still trigger stale-thread resolve.
- `resolveReviewThread` / `gh_cli resolve_thread` refuse non-marker review threads.

`harness/tests/checker.test.mjs` and `harness/tests/slop-review.test.mjs` cover fail sync with clean Slop axis, sync throw isolation, pathless findings, and non-marker resolve refusal. Prevents repeating the KIT-127 checker fail (empty-findings skip, unisolated GitHub throws, pathless Slop gating, resolve without marker check). Tighten only.

### Issue PR head checkout ratchet (KIT-105)

`harness/tests/worktree-head.test.mjs` plus `implement ADW reuses the open issue PR and does not create a second` in `harness/tests/implement-adw.test.mjs` keep these locks:

- Checker reuse without `origin/kit-n` and without an open issue PR throws `no issue head` and must not `worktree add` from `origin/development`.
- A single open PR head (`nicklas/kit-n-…`) is the checkout start point; a stale `KIT-n` worktree is moved onto that head.
- Two open PRs whose titles start with the identifier fail closed.
- `completeImplementAdw` reuses `findOpenIssuePr` and must not call `createPr` when that issue already has an open `development` PR.
- Implement checkout and `gh.rebase` fetch the integration lane with `+development:refs/remotes/origin/development` (and `+kit-n:refs/remotes/origin/kit-n` for the issue head) so a stale local tracking ref does not fail closed on non-fast-forward.

Prevents repeating the KIT-47 checker that reviewed a local `kit-47` cut from `development` while PR #45 lived on `nicklas/kit-47-…`, and a second PR after `gh pr view` in that tree saw nothing. Tighten only.

### PR lane ratchet (KIT-102)

`.claude/hooks/block-pr-lane.sh` denies `gh pr create` without `--base development`, and denies `--base production` / `--base staging` except the promotion pairs (`--head development` → staging, `--head staging` → production). Prevents repeating the KIT-101/KIT-100 land onto `production` when that was the repo default. GitHub default branch is `development`; rulesets `lane-development` / `lane-staging` / `lane-production` require a PR (production also requires one approving review; `lane-development`, `lane-staging` and `lane-production` require the `test` check, with no bypass actors; `Scenarios` is not required, ADR-0060 note). Tighten only.

One exception, decided in repository-boundary/14: a pull request into `main` of a private repository listed in `private.pullRequestRepos` of `factory.config.json` is allowed, and only as one single-line command `gh pr create --repo <listed repo> --base main ...` (or `-R`; the program may be `gh` or `gh.exe` in any case, without a path) that `.claude/hooks/lib/private-pr-base.mjs` reads in full: exactly one repository flag naming a listed repository exactly, exactly one `--base main`, only known `gh pr create` flags, plain or simply quoted non-empty words, no variable, environment repository, separator, second command, escape, backslash or continuation. Anything it cannot read falls to the deny above. The ratchet runner reads a PowerShell command both as written and rewritten, and the allow needs both readings. So the hook treats a command as a pull request creation also when it matches after quotes, backticks, backslashes, `cmd` carets, PowerShell block comments and line breaks are removed, in any case, with a `.exe`, `.cmd`, `.bat`, `.com` or `.ps1` suffix (`gh.exe pr create`, `& "C:\…\gh.exe" pr create`, ``gh `<newline>pr create``). That only adds denials: such a command is still allowed by the development and promotion rules above when it writes `--base development` (or a promotion pair) plainly. The product repository (`github.ownerRepo`) can never be on the list: a list holding it, or a missing or malformed list, allows nothing new. A listed repository with another base than `main` is denied.

### Pi helper model pin (Kimi default)

Archived with the Pi harness to `KitCollective/kit-pi-harness` (commit `cb548428`); it no longer runs in this repo.

Unpinned `.pi/agents` (nest/expo/drizzle/ui-ux/devops/slop) made Pi bill OpenRouter `moonshotai/kimi-k2.6` via `KIT-Pi-harness`. `scripts/generate-pi-implement-context.mjs` and `.pi/agents/slop.md` pin `model: cursor/composer-2.5`. `harness/tests/implement-adw.test.mjs` and `scripts/tests/check-pi-implement-context-generated.test.mjs` lock the pin. Prevents repeating 89 Kimi generations after the Hy3 Scout/Gate pin already shipped. Tighten only.

### Pi Scout/Gate Hy4 (workspace guardrail)

OpenRouter workspace guardrail allows only `tencent/hy4-preview` on every workspace key. Scout and Gate pin `openrouter/tencent/hy4-preview` (`thinking: off`, `fallbackModels: cursor/composer-2.5`). `tencent/hy3` is ineligible and Composer-fallbacks. `harness/tests/implement-adw.test.mjs` locks the slug. Tighten only.

### Pi Scout/Gate Hy3 with MiMo-Pro crossed fallback

`KIT-Pi-harness` key allowlist includes Hy3 and MiMo-V2.5-Pro. Scout pins `openrouter/tencent/hy3` (`thinking: off`) with `fallbackModels: openrouter/xiaomi/mimo-v2.5-pro, cursor/composer-2.5`. Gate pins `openrouter/xiaomi/mimo-v2.5-pro` with `fallbackModels: openrouter/tencent/hy3, cursor/composer-2.5`. Hy4 stays off the pin. `harness/tests/implement-adw.test.mjs` locks both slugs and fallback order. Tighten only.

### Drizzle migration prefix collision (KIT-125)

`scripts/lib/migration-prefix.mjs` (`findMigrationPrefixCollisions`, `nextMigrationPrefix`) plus `scripts/check-migration-prefixes.mjs` (CI via `node` in `.github/workflows/ci.yml`) fail when a PR adds `packages/db/migrations/NNNN_*.sql` whose prefix already exists on `origin/development` under a different filename. CI fetches `origin/development` and fails closed when added SQL has no lane listing. The archived Pi harness's exit step checked the **worktree** (`git ls-files`) before rebase/CI wait — not `gh pr diff` — so a local rename is not a false collision against a stale remote PR. Cheap-retry (`migrationRetry`) names the next prefix and requires a commit; rebase then force-with-lease pushes. `.claude/hooks/block-migration-prefix-collision.sh` denies a colliding `git add`/`commit`, including `git add packages/db/migrations`. `.agents/specialists/db-drizzle.md` requires `git ls-tree origin/development` and a commit. Prevents repeating KIT-125 sitting CONFLICTING after KIT-123 landed `0009_user_jersey_favorite.sql` while the open PR still had `0009_user_account_fields.sql`, and the loop where implement renamed locally to `0011_` but exit kept reading the remote 0009. Tighten only.

### Mobile profile settings hub ratchet (KIT-125)

`scripts/check-mobile-profile-settings-hub.mjs` (CI via `node scripts/check-mobile-profile-settings-hub.mjs` in `.github/workflows/ci.yml`; logic covered by `scripts/tests/check-mobile-profile-settings-hub.test.mjs`) fails when `apps/mobile/app/(tabs)/profile/indstillinger.tsx` drops one of the four locked `SettingsSectionLabel` strings from `docs/design-system.md` §5, when `kontoindstillinger.tsx` brings back an e-mail change screen or a change-password row (no password after First session 1.0, KIT-276) or omits phone trailing `Skift`, or when live prefs drill screens use factory jargon. Prevents repeating the KIT-125 checker fail (missing hub section label, no-op email Skift, inline phone field, lock-speak helper, factory-jargon prefs copy). Tighten only.

### Implement write-scope worktree allowlist

`scripts/lib/pr-write-scope.mjs` (`resolveWriteScopeViolations`, `isRatchetShapedPath`) plus `harness/implement-exit.mjs` (`loadWriteScopeEvaluator`) keep this lock: the webhook image allowlist is the floor; a worktree copy of `pr-write-scope.mjs` may waive only `scripts/check-*.mjs` and `scripts/tests/check-*.test.mjs`. `package.json`, `harness/**`, and other product paths stay violations even if the worktree finder returns `[]`. `harness/tests/implement-adw.test.mjs` and `scripts/tests/check-pr-write-scope.test.mjs` cover the waiver and the non-waiver. Prevents repeating the KIT-118 write-scope retry loop (branch added a new inbox-chrome ratchet to `RATCHET_SCRIPT_PATHS`; GitHub CI used the branch copy and passed; implement-exit used the stale image copy and retried). Tighten only.

### Name kills hook (harness-v2/48)

`.claude/hooks/block-name-kills.sh` (listed in `.claude/hooks/ratchets.json`; the reading is in `.claude/hooks/lib/name-kills.mjs`; tests in `.claude/hooks/tests/block-name-kills.test.mjs`) keeps a session from stopping processes by name. It does not look for kills by name: a command that names a stop word may hold only a short list of forms, and everything else is denied (fail closed). A new spelling is closed inside this model, never with a rule of its own.

- **Unreadable text is denied, stop word or not:** PowerShell `-EncodedCommand` (`-e`, `-ec`, `-enc`, ...) and a Bash `$'...'` with `\x`, `\u` or an octal escape. The flag counts wherever it stands in a command that names `pwsh` or `powershell` (also on a later line, after `2>&1`, in an argument list or before the launcher), as written or with quotes, backslashes, backticks, `^` and line continuations taken out; the guard does not read where the launcher's arguments end. A payload that is not JSON, a command that is not a string, and a Bash or PowerShell call without a command are denied; a Monitor call without a command is allowed.
- **Stop words**, any case, as a word of their own (not glued to letters, digits, `_` or `-`, and not before a file extension other than `.exe`): every tool made for stopping processes: `kill`, `pkill`, `killall`, `killall5`, `skill`, `slay`, `xkill`, `rkill`, `fkill`, `killport`, `kill-port`, `fuser`, `kill-server`, `kill-session`, `taskkill`, `tskill`, `pskill`, `pskill64`, `stop-process`, `spps`, `remove-wmiobject`, `rwmi`, `remove-ciminstance`, `rcim`, `invoke-wmimethod`, `iwmi`, `invoke-cimmethod`, `icim`, `closemainwindow`, `terminate`, and `delete` beside `wmic` or `Win32_Process`. `skill` is also an everyday word here and has no rule of its own: text with the singular word beside anything off the list is denied (write it to a file, or use `-F`/`--body-file`). So `name-kills.mjs`, `kill-switch`, `kill.md` and `skills` are not stop words; `.Kill()`, `/usr/bin/kill` and `TASKKILL.EXE` are. They are looked for in the text as written and with quotes (and the `$` before one), backslashes, backticks, `^` and line continuations taken out (`p\kill`, `pk""ill`, ``Sto`p-Process``). A command without one is allowed.
- **A tiny grammar.** A command that names a stop word must read as words (plain, `'...'`, `"..."`), the separators `;` `&&` `||` `|` `&` and newlines, `#` comments, output redirects and a heredoc whose delimiter is quoted (its body is text). Denied, never interpreted: `( ) { }`, a backtick outside single quotes, `$(` and `${` (also inside double quotes), Bash `$'...'` and `$"..."` (they quote differently), input redirects, `<<<`, an unquoted heredoc, PowerShell here-strings, `<# #>`, `--%` and a `#` inside a word, an open quote, smart quotes, a carriage return (PowerShell ends a line there and Bash does not), other control characters and other whitespace. Outside quotes a Bash backslash must be a line continuation; in PowerShell it is text. A Bash call is read as Bash, a PowerShell call as PowerShell, any other (Monitor) as both, and each reading must pass.
- **Every command in it** must then be one of: a stop by id, with the command word exactly so: `kill <pid>`, `kill -9|-KILL|-15|-TERM|-2|-INT <pid>`, `kill -0 <pid>`, `kill -s 0 <pid>`, `taskkill` (or `taskkill.exe`, any case) with one `/PID <pid>` and optionally `/F` (`/`, `//` or `-`; not `/T`, which also stops the child processes), `Stop-Process -Id <pid>` with optionally `-Force`, where `<pid>` is a number written out (`1234`; not `0`, `-1`, `$!`, a variable, a job or a list); a command that cannot run its arguments: `echo`, `grep`, `cat`, `head`, `tail`, `wc`, `ls`, `cd`, `pwd`, `sleep`, `true`, `Write-Output`, `Write-Host`, `Select-String`, `Set-Location`, `Start-Sleep` (not `printf`: `printf -v` evaluates a subscript); or `git commit`, `tag`, `log`, `add`, `status`, `diff`, `show` or `push` (optionally after `-C <dir>`), or `gh pr` or `gh issue`, with no stop word in any word except, for `git commit`, `tag`, `log` and for `gh`, the value of `-m`, `-am`, `--message`, `--grep`, `--title` or `--body` (also `--x=value`). A quoted heredoc body is text for every command. Anything else beside a stop word is denied, without a rule of its own: `sudo`, `env`, `xargs`, `find -exec`, `eval`, `bash -c`, `ssh`, `watch`, `trap`, `git -c`, `git rebase`, `git bisect` and every other git or gh command, loops, a path or variable as the command, a pipe into a shell.

The deny names the command it stopped at, says to stop only processes you started yourself, and only by their id, and lists the allowed forms. Two choices go beyond a bare `kill <pid>`: `Stop-Process -Id <pid>` stays because the ticket requires it to be allowed, and one fixed signal, `/F` and `-Force` are accepted because none of them changes which process is stopped.

Not seen: a name built at run time (`& ('pk'+'ill')`, `node -e`, base64 that a program decodes), a variable, glob or brace expansion that makes a name, a script file, an alias or function defined earlier. Not covered: a tool stopping its own services or machines (`systemctl stop`, `Stop-Service`, `docker stop`, `pm2 stop`, `wsl --shutdown`); the rule is about processes. It stops the ordinary mistake and is not a sandbox.

Known false denies, the price of failing closed: a command that names a stop word anywhere, even in a comment, may hold nothing but the forms above, so `pnpm test 2>&1 | grep kill`, `pgrep node` on the line before `kill 1234`, `Get-ChildItem | Select-String pkill`, `man pkill`, `which killall` and `command -v pkill` are denied; so is a wait loop such as `while kill -0 1234; do sleep 5; done` (start the work as a background task and let it report instead); so are `kill $!`, `kill $pid`, `kill %1`, `kill 1234 5678`, `kill -HUP 1234`, `kill -s TERM 1234`, `kill -l`, `Stop-Process 1234`, `spps -Id 1234`, `Stop-Process -Id $p.Id` and `taskkill /FI "PID eq 1234"` (write the id out, one per command), a commit or pull request text with a stop word inside `$(cat <<'EOF' ...)` (use `-F <file>`, `--body-file <file>` or `-F - <<'EOF'`), an unquoted heredoc, a PowerShell here-string, a `case` pattern, `[[ =~ (a|b) ]]` or an array naming a stop word, `$tool = "pkill"` or `"pkill" | Set-Content x`, `printf` beside a stop word, a command with a carriage return (a line ending written as CRLF), `git --no-pager log`, `git -c ... log`, `git stash`, `git merge -m`, `git fetch` and `gh api` or `gh run` beside a stop word; and, with or without a stop word, a command that names PowerShell and holds `-e`, `-E`, `-ec` or `-en...` anywhere, such as `grep -E 'PowerShell|Bash' log` (use the search tool, or leave out the flag). Prevents repeating a Reviewer running `taskkill //F //IM grep.exe` and `//IM bash.exe`, and a session stopping every `node.exe` on the shared machine. Tighten only.

### Pi CI-sleep hook

`.claude/hooks/block-pi-ci-sleep.sh` (listed in `.claude/hooks/ratchets.json`, tests in `.claude/hooks/tests/block-pi-ci-sleep.test.mjs`, CI via `node --test` in `.github/workflows/ci.yml`) denies `sleep` of 10 seconds or more, any `sleep` chained with `gh pr checks`, `gh pr checks --watch`, and `for`/`while` loops that call `gh pr checks`. A single `gh pr checks` snapshot stays allowed. Prevents repeating KIT-118 implement sessions that `sleep 30/60/90` and poll checks instead of exiting so the harness can wait. Tighten only.

### Review-loop ratchets (ADR-0050)

`scripts/check-code-english.mjs` and `scripts/check-doc-references.mjs` (run together by `pnpm check:review-gate` in the pre-review gate, and as steps of the CI `test` job; logic covered by `scripts/tests/check-code-english.test.mjs` and `scripts/tests/check-doc-references.test.mjs`) fail when a branch adds a Danish identifier or code file name (stems in `.claude/hooks/lib/danish-code-identifiers.mjs`, plus any `æ`, `ø`, `å` in a declared name), or when a living doc names a symbol, prop or Device-flow step the branch removed, or a repository path that does not exist on a line the branch added. Prevents repeating KIT-272 reviews 2 to 4 and KIT-267 review 5. Tighten only: extend the stem list, never an exemption.

`scripts/lib/review-matrix.mjs` (`LOCK_ROWS`, `planRecheck`) and `scripts/review-matrix.mjs` keep the workpad `### Review matrix` complete and say which rows a later review re-checks. `scripts/lib/fix-diff.mjs` and `scripts/classify-fix-diff.mjs` decide whether a `[text]` / `[name]` fix is light. Tests in `scripts/tests/review-matrix.test.mjs` and `scripts/tests/fix-diff.test.mjs`. A new lock-set row needs its path globs and a test.

Loosened (KIT-367): the classifier also calls a fix `light` when its only code change is the title string of a `test(...)`, `it(...)` or `describe(...)` call in a test file, with the rest of the line identical. A title change plus any other change on that line, a changed test body, or an added or removed test stays `full`. Why: KIT-348 (`8a051734`) and KIT-351 (`69ff9738`) fixed a `[text]` / `[name]` finding by rewording a test title, and the classifier called both `full`, forcing a whole extra fresh review. Nicklas approved this loosening on 2026-10-15 in KIT-367; it is an exception to "Tighten only" granted by a person, not by an agent.

Tightened (KIT-373): the classifier pairs removed and added lines within one `git diff -U0` hunk only, and a code line whose text is on both the removed and the added side is a move, so the fix is `full`. A move combined with a test-title change is `full` too; a title-only rename and a docs-only change stay `light`. Why: moving `test("a", () => {` above `setup();` used to classify `light` by position pairing (found by the KIT-367 review, PR #359).

`scripts/wait-for-checks.mjs` (tests in `scripts/tests/pr-checks.test.mjs`) is the sanctioned wait for required checks. `.claude/hooks/block-pi-ci-sleep.sh` still denies the watch flag, sleeps and loops; its message names the script. `scripts/run-ratchets.mjs --factory` runs its test files with every other script test.

### English code identifiers (Pi implement / helper / checker)

`.cursor/rules/code-english.mdc` is always-applied. The archived Pi harness injected it into every first run and checker run, and its role files repeated the one-liner. `scripts/check-code-english.mjs`, run by `pnpm check:review-gate`, fails a change that adds a Danish identifier or file name. `.claude/hooks/block-danish-code-identifiers.sh` denies `git add`/`commit` whose diff vs `HEAD` adds a declaration whose name includes a Danish stem (`indstillinger`, `fødselsdag`, `adgangskode`, …). UI copy and shipped Expo route slugs stay Danish. Prevents repeating Pi writing Danish into symbols while Nicklas’s Cursor user rule was Desktop-only. Tighten only.

### PR write-scope ratchet (KIT-39)

`scripts/check-pr-write-scope.mjs` (CI via direct `node` invocation in `.github/workflows/ci.yml`; pure logic in `scripts/lib/pr-write-scope.mjs`, covered by `scripts/tests/check-pr-write-scope.test.mjs`) fails when a pull request's changed files (vs `origin/development` via three-dot `...`, the merge base, so changes that reached the lane after the branch left it or last merged it are not counted as the branch's; the two-dot range from KIT-117 compared the two tips and failed every PR that was behind the lane, KIT-283 and KIT-295 on 2026-10-13/14) fall outside the `write-scope:` globs declared in the PR body, except ratchet-exception paths (`.claude/hooks/**`, `.cursor/rules/**`, `docs/agents/error-ratcheting.md`, `.github/workflows/**` for CI wiring, and the named ratchet script paths in `RATCHET_SCRIPT_PATHS`). When no `write-scope:` line is present, the check skips cleanly (exit 0) — write-scope is optional per `docs/agents/write-scope.md`. On `push` to feature branches without PR env vars, resolves scope from the open PR via `gh pr view` with `GITHUB_TOKEN`. Prevents repeating the KIT-39 checker fail (gratuitous edits outside declared issue scope, e.g. `seed/fkapi/tests/seed.test.ts` bundled into an admin slice) and the KIT-117 implement fail (merge-commits from `development` inflated PR #119 to 84 files while the issue diff was 22). Tighten only.

### Factory lock docs ratchet (KIT-114)

`harness/tests/harness-docs-locks.test.mjs` fails when generated `AGENTS.md` / `CONTEXT.md` orchestration omit empty Linear Agent, one role comment per transition, description AC on checker pass, or Auto-merge without Pi; when `WORKFLOW.md` still skips Implementing without Pi or keys Auto-merge on Pi delegate; when ADR-0025 loses its supersession note; or when `docs/agents/automations.md` omits land success/fail role comments. Prevents repeating the KIT-114 checker fails (Pi-delegate leftovers in factory locks, unregenerated `AGENTS.md`, rewritten ADR body, land-fail lock missing a role comment). Tighten only.

### Device flows ratchet (KIT-343)

A slice whose PR head holds its slice flow (`apps/mobile/.maestro/slices/<KEY>.yaml`) does not pass the review gate, and so never reaches the receipt or auto-land, before the `Device flows` status on that head is green. Until 2026-10-18 the pre-review gate waited for it, so the Reviewer started only after a 13 to 14 minute hosted run (KIT-291 spent about 45 minutes in pre-review on two runs). Since then (ADR-0059, amendment of 2026-10-18) the run is asked for as soon as the head exists and goes on while the Reviewer reviews; `scripts/gate.mjs review` waits for the status with the checks (`waitsForDeviceFlows`), and `deviceFlowsState` and `deviceFlowsStep` in `scripts/lib/gates.mjs` fold it in. A red flow closes the review gate and is the Engineer's next fix round, counted toward the round cap; the new head goes through the pre-review gate and a fresh review. A run that cannot reach a verdict is not: `error` once is asked for again by `scripts/request-device-flows.mjs` (the AFK developer workflow runs it in front of every slice of both gates), `error` again after that re-request closes the gate with `device-flows-no-verdict`, and a status still missing or pending when the five 480-second slices run out is tagged `device-flows-pending`. A first `error` does not burn the slices: `wait-for-checks` reads a status `error` as red and returns at once, so the gate first holds inside its own slice (`settleDeviceFlowsError`) until the re-requested run sets `pending`, and an `error` that never leaves it is tagged `device-flows-pending` too (otherwise each slice would ask again and cancel the run queued one slice earlier, and the run would end `ci-pending`). Both end `blocked needs-human: run device-run.sh on the Mac on <sha>` and move the issue to `Approval` (reason code `device-flows-no-verdict`, `### Waiting` stage `review gate`), with no fix round. The workflow fills `### Waiting` for that gate-detected stop with `node scripts/linear.mjs waiting <KIT-n> --stage <stage> --ask <sentence>`, run after the move to `Approval` (KIT-389). The `/build` pre-review gate row 9 says the Engineer asks for the run and does not wait for it. A cold hosted run took 58 minutes (ADR-0059), longer than the 40-minute budget, so a first run on a cold cache often ends this way; that is the chosen behaviour (Nicklas, option (b), 2026-10-17), and the budget is not raised. ADR-0059 stands. Tests: `scripts/tests/gates.test.mjs` (state, step, green/red/no slice flow, only the review gate waits) and `scripts/tests/afk-developer-workflow.test.mjs` (the blocked ending, the fix round on a red flow). Prevents repeating KIT-295 (PR #316): the Engineer reported `ready`, the Reviewer wrote a finding on a Device flow no worker in that run could act on, and a Reviewer pass and an Engineer round were spent. Tighten only: moving the wait from the pre-review gate to the review gate was Nicklas's decision of 2026-10-18; no head lands or reaches the receipt without a green flow, and the review gate keeps asking for the status whenever the head holds the slice flow. What it gives up: a Reviewer pass can now be spent on a head whose flow later turns red, which is the KIT-295 cost this ratchet first prevented; the Reviewer is told the status is not a finding, so the pass is not wasted on it.

## Raw styling in the mobile app

`scripts/check-mobile-design-tokens.mjs` fails on a numeric style value or a font name outside the theme modules. `scripts/mobile-style-baseline.json` counts the files that had them before Trøjerummet; the counts must match the code and may only shrink against the base branch.

## Fixed height in the mobile app

`scripts/check-mobile-fixed-height.mjs` (`pnpm check:mobile-fixed-height`) fails when a style object under `apps/mobile/app` or `apps/mobile/src` sets `height` (not `minHeight`, `maxHeight` or `lineHeight`) in a file that does not already hold that many in `scripts/mobile-fixed-height-baseline.json`. It enforces docs/design-system.md → Trøjerummet 7 → Large text, rule 2 (height is a minimum). It cannot tell a box with text from a box with an icon, a photo or a hairline, so it counts every fixed height instead of guessing: the baseline is what stood in the app on 2026-12-02, mostly icon boxes, avatars, crests, photos, rails and switches, with a few image sizes and theme tokens. Some in the capture flow (tab and header rows) may hold text and are follow-up work. The baseline may only shrink: a count above it fails, and so does a count below it until the baseline is lowered with `--write`. Tests: `scripts/tests/check-mobile-fixed-height.test.mjs`. Prevents repeating ticket 35's finding that six of nine screens broke at the largest accessibility text size. Tighten only.
