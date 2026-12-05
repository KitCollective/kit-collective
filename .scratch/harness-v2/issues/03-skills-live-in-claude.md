# 03 · Skills and specialists live in `.claude/`

Status: ready
Milestone: 1. Foundation
Blocked by: 02
write-scope: .claude/**, .cursor/skills/**, .cursor/agents/**, .cursor/rules/**, .bb/**, scripts/**, tools/oxlint/**, docs/agents/**, docs/adr/**, AGENTS.md, WORKFLOW.md, README.md, CONTEXT.md, factory.config.json, factory.config.example.json, skills-lock.json, oxlint.config.ts, .dockerignore, .gitignore, seed/mcp/tests/**, biome.json, DESIGN.md, staff/**, .scratch/harness-v2/**, .scratch/triage/**
Stories: 6

## What to build

A Claude Code session on Windows finds the factory's skills and specialists. They live as real folders under `.claude/`, which replaces the two symbolic links. Every script, test, setting and living document points at the new place. Content moves unchanged. An ADR records that Cursor is retired and that `.claude/` is the source. The vendor Expo skills stay one folder deeper, read by path.

## Acceptance criteria

- [ ] On a Windows checkout with `core.symlinks=false`, a new Claude Code session lists every factory skill and specialist. Proof: the listing in the pull request, compared with the folder listing.
- [ ] No symbolic link remains for skills or specialists, and the old folders are gone.
- [ ] A test fails if a living document, script, test or setting names the old skill or specialist folder. ADRs and `.scratch/` history are not rewritten.
- [ ] A test checks that every listed skill has a name matching its folder and a description.
- [ ] In that session, `/build` and `/review` run the factory skills. If `/review` still reaches Claude Code's own review, the ticket stops and asks. Proof: what the session loaded, in the pull request.
- [ ] Skill and specialist files differ from before only in paths. Proof: a rename-aware diff summary in the pull request.
- [ ] Every skill that points at a vendor Expo skill points at a file that exists.
- [ ] `AGENTS.md` and `CONTEXT.md` are edited by hand; the old documentation generator is not run.
- [ ] Moved skill files get the same lint and format treatment as before: the repository's format and lint checks pass without rewriting them.
- [ ] A new ADR records the retirement of Cursor and `.claude/` as the one source.
- [ ] The CI suites that watched the old folders watch the new ones, and the required check is green.

## Seams

Script tests under `scripts/tests/`; a fresh Claude Code session.

## Notes

Risk: medium. Any open branch that edits a skill or a specialist will conflict; run this when no other harness work is open.

Needs you: writing under `.claude/` may raise permission prompts in the session.

The hook files and hook list do not move here (ticket 04).

The format and lint settings skip the old Cursor folder but not `.claude/`; without a change the moved skill scripts would be checked for the first time.

Claude Code lists project skills at `.claude/skills/<name>/SKILL.md` (Claude Code documentation, read 2026-12-05), which is why the Expo folder stays unlisted.
