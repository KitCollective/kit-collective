# 01 · Measure what a ticket loads

Status: in-progress
Milestone: 1. Foundation
Blocked by: none
write-scope: scripts/context-budget.mjs, scripts/lib/**, scripts/tests/**, .scratch/harness-v2/**, .scratch/triage/**
Stories: 6

## What to build

One command that says how much governing text a ticket carries, so the later tickets are judged by numbers. It covers two cases: a mobile UI ticket and an API ticket. For each it lists the documents the instructions tell an agent to read, with an estimated size in tokens and the method of estimating. A second part reports from session logs what sessions actually read. The first result is committed as the baseline, with a recommendation to keep or change the target of 30,000 tokens for a UI ticket. Nothing fails a build yet.

## Acceptance criteria

- [ ] One command prints, for a mobile UI ticket and for an API ticket, each governing document, why it is loaded and its estimated tokens, plus a total. Proof: a script test on a fixture tree, and the real output in the pull request.
- [ ] The estimating method is stated in the output.
- [ ] The counted set is defined in the output: instructions loaded at every session start, files the skills for that case say to read, and for the design lock both the whole file and only the sections the case needs.
- [ ] The report shows what sessions actually read of the same documents, from the session logs on the machine that runs it, with the number of sessions counted. With no logs it says so instead of printing zero.
- [ ] The committed baseline holds numbers and repository paths only: no text from any session and nothing from other projects. The repository is public.
- [ ] The baseline ends with a UI-ticket budget, 30,000 tokens unless the numbers argue otherwise, and what has to leave to reach it. It is written in `.scratch/harness-v2/context-budget.md` under "Confirmed budget".
- [ ] The command fails no build.

## Seams

Script tests under `scripts/tests/` with a fixture tree and a fixture log.

## Notes

Risk: low. Read-only apart from the report.

Needs you: merging confirms the budget written there; say another number on the pull request if you want one. Numbers from the Mac are included only if you approve reading its logs; without that the baseline says it covers one machine.

Sizes seen 2026-12-05, estimated at four characters per token: design lock about 78,000, `CONTEXT.md` about 22,000, error-ratcheting about 16,000.

Signal-up (fix round 1): what has to leave to reach the UI budget and has no ticket yet:
- `.scratch/triage/issues/2026-12-05-device-flows-guide-by-task.md`
- `.scratch/triage/issues/2026-12-05-architecture-lock-reread-only-for-nest.md`
- `.scratch/triage/issues/2026-12-05-factory-config-holds-only-what-sessions-use.md`
