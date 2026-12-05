# 02 · One build loop and one review

Status: in-progress
Milestone: 1. Foundation
Blocked by: none
write-scope: .cursor/skills/**, .cursor/agents/**, .cursor/rules/**, .bb/**, staff/**, scripts/**, docs/agents/**, AGENTS.md, WORKFLOW.md, skills-lock.json, .scratch/harness-v2/**, .scratch/triage/**
Stories: 7, 10

## What to build

There is one way to build a ticket, the `build` skill, and one way to review it, the `review` skill. `build` is today's `implement` plus what today's `build` does better, including "break the behaviour and see the test go red". `review` is today's `code-review` plus what today's `review` does better. The names `implement` and `code-review` go. `verify` and the principle skills stay. A session is given its permission once, when the build starts.

Approving this ticket approves deleting the `implement` and `code-review` skills and replacing the text of today's `build` and `review`.

## Acceptance criteria

- [ ] The pull request has a table with every step and rule of the four skills: kept, moved (where), already covered (where) or dropped (why).
- [ ] `build` requires seeing the new test fail when the behaviour is broken.
- [ ] `build` states at the start what the session may do without asking again: commit, push, and open or update the pull request into the integration lane. It does not ask for these again in that run, and no skill passes a yes from one session on to another. Who may merge is unchanged.
- [ ] `implement` and `code-review` no longer exist. A test fails if a living document, script, setting or skill calls either of them. ADRs and `.scratch/` history are not rewritten.
- [ ] `build` and `review` are started the same way `implement` and `code-review` were, and the script tests that read their text pass.
- [ ] Source and licence notes for borrowed text remain correct.
- [ ] `verify` and the principle skills still exist and every link to and from them resolves.

## Seams

Script tests under `scripts/tests/` that read skill files.

## Notes

Risk: medium. The rename reaches many files.

Needs you: nothing beyond merging.

Seen 2026-12-05: 36 files outside `.scratch/` and `docs/adr/` name `implement` or `code-review`.

The rule in today's `build` that lets a loop widen its own write-scope is not moved: it contradicts the rule that write-scope is a hard boundary. The licence note needs rewording.

Claude Code ships its own review skill, `code-review`, and documents `/review` as an alias for it. The documentation says a project skill replaces a bundled one of the same name, but is silent on a project skill named after the alias (read 2026-12-05, https://code.claude.com/docs/en/commands.md). Ticket 03, which makes Claude Code on Windows list the skills, checks what `/review` runs. A personal skill with the same name would win over the project's.

The name `plan` and the new skill format belong to later milestones. Do not rename here.
