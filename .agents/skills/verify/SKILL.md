---
name: verify
description: Use when you must prove a change works in KitCollective, while building or reviewing. The commands per area and what counts as proof. Not for writing the change; use build.
---
Kind: Procedure
Starts: model
Reads: the diff against `origin/development`, [AREAS.md](AREAS.md), [PROOF.md](PROOF.md)
You own: one proof per changed area, each a command you ran and its output.

## Steps

1. **Areas.** List the areas the diff touches: `apps/mobile`, `apps/api`, `apps/admin`, `apps/web`, a package, `scripts/`, mail templates, a migration. Done when each changed file belongs to an area.
2. **Set up.** Install and build the packages once, as [AREAS.md](AREAS.md) says. For API or database code, load the worktree's own database. Done when the one-file command runs.
3. **Scope.** Run `git diff --name-only $(git merge-base HEAD origin/development)`. Done when every file is inside `write-scope:` or listed with a reason.
4. **Per area.** Run the touched package's whole suite and its typecheck, from [AREAS.md](AREAS.md). Done when each is green, or red on the base too.
5. **Migration.** When the diff adds one, run it on the copy of development and read the report. Done when it applies clean and the report shows only the change the ticket asks for.
6. **Repo-wide.** Run `pnpm format:check`, `pnpm lint:anti-slop` and `pnpm check:review-gate` (on Windows see [AREAS.md](AREAS.md)). Done when all are green; a line that cannot run here is `not verified` with why, never left out.
7. **Area proof.** Match each change to its proof in [PROOF.md](PROOF.md), and for a screen change run its Device flow. Done when each has its evidence, or `not verified` with why.

## Done when

- pass: every line is green and every change has its proof.
- fail: a line you caused is red; name it.
- not verified: a proof could not run here (a Device flow off the Mac, a native-only effect); say which and why.
- blocked: the database or toolchain cannot start; give the error.

## Needs a yes

Nothing. Migrating, pushing a schema to or running DDL on development, staging or production never happens here (ADR-0071). Enforced by `scripts/factory-db.sh`, which only touches the worktree's own databases.

## Reply

One line per step: the command, pass or fail, and the output line that shows it. A red line you did not cause names the base commit where it is also red.

## Hard rules

- Proof is a command you ran and its output. "It compiles" or "the test file exists" is not proof.
- Suspect the check before the system: wrong command, wrong directory, a skipped build step.
- Wait for a command in the foreground with a bound (the tool's timeout of at most 10 minutes); one that will not fit runs again in parts. `t3_background_wait` never blocks: it is a marker that keeps the thread `Working` while a background command runs, returns at once, and is only for a command you start and then end the turn on. Start a background command only with the tool's own background start and record its task id, never with `( cmd & )` or another way that loses the id. Before you start a runner again, check the first is gone by its process id (`tasklist /FI "PID eq <pid>"` on Windows, `ps -p <pid>` elsewhere) and by whether its log grew; an empty log is not proof it died. Stop it only by its id (harness-v2/48).

## Tests

Should start: "prove it works", "kør testene for API'et". Should not start: "write the test", "review PR 712".
Good run: the whole package suite ran, not only the new file.
Bad run: a red check called pre-existing without a run on the base.
