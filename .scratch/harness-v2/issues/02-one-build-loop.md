# 02 · One build loop

Status: ready
Milestone: 1. Foundation
Blocked by: none
write-scope: .cursor/skills/**, scripts/tests/**, .scratch/harness-v2/**, .scratch/triage/**
Stories: 7

## What to build

There is one way to build a ticket and one way to review it: `implement` and `code-review`. What `build` and `review` do better moves into those two, including "break the behaviour and see the test go red". Then `build` and `review` are deleted. `verify` and the principle skills stay.

Approving this ticket approves deleting the `build` and `review` skills.

## Acceptance criteria

- [ ] The pull request has a table with every step and rule of `build` and `review`: moved (where), already covered (where) or dropped (why).
- [ ] `implement` requires seeing the new test fail when the behaviour is broken.
- [ ] `build` and `review` no longer exist, and no living file outside `.scratch/` refers to them as skills.
- [ ] `implement` and `code-review` still pass the script tests that read their text.
- [ ] Source and licence notes for borrowed text remain correct.
- [ ] `verify` and the principle skills still exist and every link to and from them resolves.

## Seams

Script tests under `scripts/tests/` that read skill files.

## Notes

Risk: low. On 2026-12-05 no file outside the two skills was found calling `build` or `review`; check again first.

Needs you: nothing beyond merging.

The rule in `build` that lets a loop widen its own write-scope is not moved: it contradicts the rule that write-scope is a hard boundary. The licence note needs rewording.

The names `plan`, `audit` and the new skill format belong to later milestones. Do not rename here.
