# 12 · One local command that matches CI

Status: draft
Milestone: 1. Foundation
Blocked by: 00
write-scope: scripts/**, package.json, .nvmrc, .github/workflows/ci.yml, .github/actions/**, factory.config.json, .cursor/skills/**, docs/agents/**, .scratch/harness-v2/**, .scratch/triage/**
Stories: 12

## What to build

Before a push, one command tells a session what the CI `static` job would say about the current head, and names the step that fails.

## Acceptance criteria

- [ ] One command runs the steps of the CI `static` job for the current head and names each failing step. A test fails when the job has a step the command neither runs nor names as one that needs CI.
- [ ] It builds what the checks depend on first, so a stale built package can neither fail nor pass a check. Proof: a test or a recorded run after a merge that changed a package.
- [ ] The Node version is pinned in one place that CI and local runs both read, and the command stops with a reason on another major version.
- [ ] With uncommitted changes it never reports a pass for the head; it says what it did not check.
- [ ] A step that cannot run on the machine makes the result incomplete, never green. On Windows this is shown by a run.
- [ ] The build loop requires the command before a push.

## Seams

Script tests under `scripts/tests/`.

## Notes

Risk: medium. It touches the CI workflow and factory settings, which are part of the trust root.

Needs you: merge; allow edits under `.github/`.

Seen in sessions 2026-11-28 to 12-05: red results that appeared only in CI, stale built packages causing false failures, and a failure that differed between the local Node version and CI's. Seen 2026-12-05: CI uses Node 22 and the repository pins no version.

The existing verify script runs the suites in the factory settings; start from it rather than adding a second runner.
