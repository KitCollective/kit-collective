# Write scope

Parallel build runs stay physically isolated (Cloud Agent VM + one branch per ticket). **Write scope** is so two tickets do not *logically* fight over the same paths at merge time.

Not a board card. See **Write scope** in `CONTEXT.md`.

## Declare on the ticket

A single line in the ticket's header, repeated in the pull request description:

```text
write-scope: apps/api/**, packages/db/**
```

`/to-tickets` should set this when the slice is obviously bounded. `/build` must not edit files outside the globs when they are present.

## Companion paths

These paths are inside every write-scope (ADR-0064), in CI:

- test files under `apps/` and `packages/`: `**/tests/**` and `*.test.*`

The scope check does not know local tickets' own files, so list them in `write-scope`: the ticket's slice flow under `apps/mobile/.maestro/slices/` (the check only recognises a `KEY-n` file name), `.scratch/<effort>/**` for ticket edits and `.scratch/triage/**` for leftovers.

Tests under `scripts/` are not companions. Code that a slice's tests need outside the globs is still out of scope.

## Ratchet exception

When `### Review feedback` or Nicklas on **this** ticket requires a ratchet per `docs/agents/error-ratcheting.md`, these paths are in-scope for that PR even if they sit outside the ticket’s globs:

- `.claude/hooks/**`, `.cursor/rules/**`, except the code beside the ratchets that is not one (`NOT_RATCHETS` in `scripts/lib/pr-write-scope.mjs`: the runner, the shell reader, the link check, the holdout guard and the auto-land allow)
- `docs/agents/error-ratcheting.md`
- `scripts/` check scripts that implement the ratchet
- `.pi/first-pass-classes.json` when feedback requires a first-pass registry class
- `.github/workflows/**` only to add a CI step that runs the new check, or when feedback named a specific workflow (missing boot env, etc.)

Do not use this exception to expand product features. Checker must not treat these ratchet files as a write-scope miss.

## What the factory does

1. **Start** — two tickets whose globs overlap are not built at the same time (test globs under `apps/` and `packages/` never count: they are companion paths, see above).
2. **Build** — treat the globs as a hard path boundary. Out of scope → `/signal-up`, not a wider PR. The ratchet exception applies when review required it.
3. **Review** — files outside the declared globs are a Spec/Standards finding unless the ticket said the scope was unset, or the file is a required ratchet (exception above).

The CI scope step reads the PR description from the event that started the run, so a corrected `write-scope:` line in the description starts a CI run of its own (`pull_request` type `edited`). No new commit is needed, and the head, with its `Device flows` status, stays the same.
