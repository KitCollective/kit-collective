# 03 · Skills and specialists have one source in `.agents/`, linked into each harness

Status: in-progress
Milestone: 1. Foundation
Blocked by: 02
write-scope: .agents/**, .claude/**, .grok/**, .cursor/skills/**, .cursor/agents/**, .cursor/rules/**, .bb/**, .gitattributes, scripts/**, tools/oxlint/**, docs/agents/**, docs/adr/**, AGENTS.md, WORKFLOW.md, README.md, CONTEXT.md, factory.config.json, factory.config.example.json, skills-lock.json, oxlint.config.ts, .dockerignore, .gitignore, seed/mcp/tests/**, biome.json, DESIGN.md, staff/**, .scratch/harness-v2/**, .scratch/triage/**
Stories: 6
Risk: medium. A Windows checkout without symbolic links loses every skill; the session-start warning below is the guard.

## What to build

Skills and specialists are written in one place: `.agents/skills/` and `.agents/specialists/`. Each harness that does not read `.agents/` itself gets a relative symbolic link to it, committed as a link:

| Harness | Reads | Link |
| --- | --- | --- |
| Claude Code | `.claude/skills/`, `.claude/agents/` | `.claude/skills` to `../.agents/skills`, `.claude/agents` to `../.agents/specialists` |
| Grok CLI | `.grok/skills/` | `.grok/skills` to `../.agents/skills` |
| Codex, Cursor | `.agents/skills/` directly | none |

Content moves from `.cursor/skills` and `.cursor/agents` unchanged. Specialist files keep Claude Code's frontmatter (`name`, `description`, `model`, `tools`); other harnesses ignore what they do not use. The vendor Expo skills stay one folder deeper, under `.agents/skills/expo/`, read by path. Every script, test, setting and living document points at the new place. An ADR records that `.agents/` is the one source, that each harness is reached through a link, and that Cursor is retired as a place to write in.

## Acceptance criteria

- [ ] On Windows with Developer Mode on and `core.symlinks=true`, a new Claude Code session lists every factory skill and specialist. Proof: the session's listing in the pull request beside `ls .agents/skills .agents/specialists`.
- [ ] Git stores `.claude/skills`, `.claude/agents` and `.grok/skills` as symbolic links with the targets in the table, and nothing else under `.claude/` or `.grok/` duplicates a skill or a specialist. Proof: a script test that reads `git ls-files -s` (mode `120000`) and the link targets.
- [ ] When a link is checked out as a plain file (Windows without symbolic links), the session-start hook says so in one line, names the fix (Developer Mode, `git config core.symlinks true`, check the links out again), and does not block the session. Proof: a hook test with the link replaced by a file.
- [ ] A Grok CLI session lists the factory skills, or the verdict is `not verified` with what is missing. Proof: the listing, or the reason, in the pull request.
- [ ] Codex and Cursor list the skills from `.agents/skills`, or each is `not verified` with the reason. Proof: the listing, or the reason, in the pull request.
- [ ] `.cursor/skills` and `.cursor/agents` are gone. A test fails if a living document, script, test or setting names them. ADRs and `.scratch/` history are not rewritten. Proof: the script test.
- [ ] A test checks that every listed skill has a name matching its folder and a description, read through `.agents/skills`. Proof: the script test.
- [ ] In the Claude Code session, `/build` and `/review` run the factory skills. If `/review` still reaches Claude Code's own review, the ticket stops and asks. Proof: what the session loaded, in the pull request.
- [ ] Skill and specialist files differ from before only in paths. Proof: a rename-aware diff summary in the pull request.
- [ ] Every skill that points at a vendor Expo skill points at a file that exists. Proof: `check-doc-references` green.
- [ ] Moved skill files get the same lint and format treatment as before: the format and lint checks pass without rewriting them. Proof: the checks at the head.
- [ ] `AGENTS.md` no longer says "Do not recreate `.agents/`", and its skill-layer table names `.agents/` as the source and the links. `AGENTS.md` and `CONTEXT.md` are edited by hand; the old documentation generator is not run. Proof: the diff.
- [ ] A new ADR records `.agents/` as the one source, links as the way each harness reaches it, and Cursor's retirement. It supersedes the spec line that made `.claude/` the source. Proof: the ADR file.
- [ ] The CI suites that watched the old folders watch `.agents/`, and the required check is green on Linux. Proof: the check run at the head.

## Seams

Script tests under `scripts/tests/`; the session-start hook; a fresh session in each harness.

## Needs you

- Turn on Windows Developer Mode (Settings, System, For developers). Measured on 2026-12-05 on this machine: it is off, and creating a symbolic link is refused ("Operation not permitted"). Without it, Windows checkouts get the links as small text files, as `.claude/skills` is today.
- After that, the session may run `git config core.symlinks true` in the main checkout and check the links out again. Worktrees share that setting.
- Writing under `.claude/` and `.agents/` may raise permission prompts.

## Notes

Rewritten 2026-12-05 on Nicklas's word: `.agents/` as the source, symbolic links as the mirror, this ticket as the place. It replaces the earlier version, which moved everything into real `.claude/` folders. Generated copies with a CI drift check were the alternative; Nicklas chose links.

Any open branch that edits a skill or a specialist will conflict; run this when no other harness work is open. Public #696 and #697 edit `.cursor/skills` and `.cursor/agents`; run after both are merged.

Hooks do not move here (ticket 04), and rules stay with ticket 05. Both still target `.claude/`, since hooks and rules are read per harness.

The format and lint settings skip the old Cursor folder but not `.agents/`; without a change the moved skill scripts would be checked for the first time.

Where each harness looks, read 2026-12-05 from secondary sources and to be confirmed by the listings above: [Cursor skills](https://cursor.com/docs/skills), [Codex skills](https://codex.danielvaughan.com/2026/03/27/codex-cli-skills-ecosystem/), [Grok and others](https://martinp7r.github.io/tome/tool-landscape.html), [portability across harnesses](https://yage.ai/share/agent-skills-harness-portability-en-20260720.html). Claude Code lists project skills at `.claude/skills/<name>/SKILL.md`; whether it follows a linked folder is what the first criterion proves.

Public pull request text names the ticket and technical facts only.
