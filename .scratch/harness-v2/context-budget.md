# Context budget: baseline

Measured 2026-12-05 by `node scripts/context-budget.mjs` on `origin/development` at `08cce81e` (harness-v2/01).
Scope: two machines, this project's Claude Code logs only. Windows measured directly. The Mac (read with Nicklas's yes, 2026-12-05) ran `--json`, and its file was merged with `--add`.
A session counts only where its working directory is this project's checkout, a folder inside it or one of its worktrees. On both machines every log folder the command counted was checked to be this project.
This file holds numbers and repository paths only: no session text, nothing from other projects.
The sessions counted include the session that produced this baseline.

Estimating method: characters / 4, rounded up (four characters per token; no tokenizer).

Counted set: instructions loaded at every session start (AGENTS.md and the two files it says to read first),
the files the engineer, build, verify and tdd skills, WORKFLOW.md, the principles every ticket meets
and the case's Role and area skills say to read,
and for the design lock both the whole file and only the sections the case needs
(Revision 2026-11-28: Trøjerummet (mobile); Goals; Principles; Scope; Foundations; Tokens; Design–code alignment; Using this file; plus the text before the first section).
Not counted: the ticket, its spec and milestone README (the work itself); the skill list the harness shows;
component and pattern sections and the Expo leaf skill a ticket names (they vary by ticket);
principle-fix-root-causes and principle-model-the-domain (only for a bug, red check or review finding,
or logic with state); codebase-design, diagnosing-bugs and signal-up (only for a plan, a fix round or
an out-of-scope finding); and documents only pointed at with “See”.

## Mobile UI ticket

| Document | Why loaded | Tokens |
| --- | --- | ---: |
| `AGENTS.md` | loaded at every session start (project instructions) | 1,840 |
| `factory.config.json` | AGENTS.md: read before writing code | 3,187 |
| `WORKFLOW.md` | AGENTS.md: read before writing code | 1,135 |
| `.agents/skills/engineer/SKILL.md` | /engineer starts the ticket | 460 |
| `.agents/specialists/engineer.md` | engineer step 1: read in full | 1,121 |
| `.agents/skills/build/SKILL.md` | engineer preloads build | 1,337 |
| `.agents/skills/verify/SKILL.md` | engineer preloads verify | 694 |
| `.agents/skills/verify/AREAS.md` | verify Reads | 696 |
| `.agents/skills/verify/PROOF.md` | verify Reads | 591 |
| `.agents/skills/tdd/SKILL.md` | engineer Build phase: tdd | 1,391 |
| `.agents/skills/tdd/tests.md` | tdd: see tests.md | 573 |
| `.agents/skills/tdd/mocking.md` | tdd: see mocking.md | 415 |
| `CONTEXT.md` | tdd: read CONTEXT.md for domain language | 22,036 |
| `.agents/skills/principle-test-behavior/SKILL.md` | build Principles: read when you write or keep a test | 357 |
| `.agents/skills/principle-smallest-change/SKILL.md` | build Principles: read when you size the change | 254 |
| `.agents/skills/principle-prove-it-works/SKILL.md` | build Principles: read before you say it is done | 231 |
| `.agents/specialists/frontend.md` | tdd spawns the Frontend Role for UI | 626 |
| `.agents/skills/area-design-system/SKILL.md` | Frontend loads design-system first | 163 |
| `.agents/skills/area-expo/SKILL.md` | Frontend loads Expo for apps/mobile | 168 |
| `.agents/skills/expo/expo-overview/SKILL.md` | area-expo: overview first | 2,155 |
| `docs/design-system.md` | build Reads it when UI changes; Frontend loads it | 79,149 whole / 33,618 sections |
| `docs/agents/device-flows.md` | WORKFLOW step 6 and verify PROOF: a mobile slice | 7,284 |
| `.scratch/Architecture/tech-stack.md` | WORKFLOW step 7: diff re-read against the architecture lock | 4,729 |
| **Total** | whole files | **130,592** |
| **Total** | design lock by section | **85,061** |

## API ticket

| Document | Why loaded | Tokens |
| --- | --- | ---: |
| `AGENTS.md` | loaded at every session start (project instructions) | 1,840 |
| `factory.config.json` | AGENTS.md: read before writing code | 3,187 |
| `WORKFLOW.md` | AGENTS.md: read before writing code | 1,135 |
| `.agents/skills/engineer/SKILL.md` | /engineer starts the ticket | 460 |
| `.agents/specialists/engineer.md` | engineer step 1: read in full | 1,121 |
| `.agents/skills/build/SKILL.md` | engineer preloads build | 1,337 |
| `.agents/skills/verify/SKILL.md` | engineer preloads verify | 694 |
| `.agents/skills/verify/AREAS.md` | verify Reads | 696 |
| `.agents/skills/verify/PROOF.md` | verify Reads | 591 |
| `.agents/skills/tdd/SKILL.md` | engineer Build phase: tdd | 1,391 |
| `.agents/skills/tdd/tests.md` | tdd: see tests.md | 573 |
| `.agents/skills/tdd/mocking.md` | tdd: see mocking.md | 415 |
| `CONTEXT.md` | tdd: read CONTEXT.md for domain language | 22,036 |
| `.agents/skills/principle-test-behavior/SKILL.md` | build Principles: read when you write or keep a test | 357 |
| `.agents/skills/principle-smallest-change/SKILL.md` | build Principles: read when you size the change | 254 |
| `.agents/skills/principle-prove-it-works/SKILL.md` | build Principles: read before you say it is done | 231 |
| `.agents/specialists/backend.md` | tdd spawns the Backend Role for /v1 | 628 |
| `.agents/skills/area-nest/SKILL.md` | Backend loads Nest for HTTP/auth | 178 |
| `.scratch/Architecture/tech-stack.md` | build Reads it when Nest /v1 or auth changes; WORKFLOW step 7 | 4,729 |
| `.scratch/Architecture/data-model.md` | Backend reads it for schema work | 2,651 |
| **Total** | whole files | **44,504** |

## What sessions actually read

Source: Claude Code session logs on 2 machines (558 files, subagents included in their session).
Read = tool output of a Read, Grep, Glob or shell call that named the document (a call naming several splits it);
a Skill call counts the file. Only sessions whose working directory is this project's checkout or worktree count.
A session is a UI session when it edited apps/mobile, an API session when it edited apps/api.

### All sessions

Sessions counted: 190

| Document | Sessions that read it | Median tokens read | Most read |
| --- | ---: | ---: | ---: |
| `AGENTS.md` | 37 | 1,504 | 16,315 |
| `factory.config.json` | 92 | 2,627 | 46,833 |
| `WORKFLOW.md` | 65 | 2,611 | 62,567 |
| `.agents/skills/engineer/SKILL.md` | 3 | 995 | 1,411 |
| `.agents/specialists/engineer.md` | 5 | 1,139 | 4,008 |
| `.agents/skills/build/SKILL.md` | 5 | 1,239 | 2,030 |
| `.agents/skills/verify/SKILL.md` | 72 | 683 | 17,063 |
| `.agents/skills/verify/AREAS.md` | 2 | 413 | 423 |
| `.agents/skills/verify/PROOF.md` | 2 | 910 | 1,274 |
| `.agents/skills/tdd/SKILL.md` | 5 | 567 | 1,373 |
| `CONTEXT.md` | 80 | 3,636 | 66,074 |
| `.agents/skills/principle-test-behavior/SKILL.md` | 2 | 357 | 709 |
| `.agents/skills/principle-smallest-change/SKILL.md` | 2 | 357 | 709 |
| `.agents/skills/principle-prove-it-works/SKILL.md` | 2 | 357 | 709 |
| `.agents/specialists/frontend.md` | 3 | 402 | 567 |
| `.agents/skills/area-design-system/SKILL.md` | 5 | 344 | 567 |
| `.agents/skills/area-expo/SKILL.md` | 4 | 373 | 567 |
| `.agents/skills/expo/expo-overview/SKILL.md` | 1 | 1,234 | 1,234 |
| `docs/design-system.md` | 114 | 6,921 | 143,552 |
| `docs/agents/device-flows.md` | 45 | 3,138 | 57,781 |
| `.scratch/Architecture/tech-stack.md` | 10 | 850 | 10,714 |
| `.agents/specialists/backend.md` | 2 | 417 | 567 |
| `.agents/skills/area-nest/SKILL.md` | 2 | 417 | 567 |
| `.scratch/Architecture/data-model.md` | 3 | 144 | 420 |
| **All of them together** | 158 | 10,047 | 236,013 |

### UI sessions

Sessions counted: 44

| Document | Sessions that read it | Median tokens read | Most read |
| --- | ---: | ---: | ---: |
| `AGENTS.md` | 6 | 698 | 3,735 |
| `factory.config.json` | 26 | 3,300 | 46,833 |
| `WORKFLOW.md` | 17 | 2,611 | 62,567 |
| `.agents/skills/build/SKILL.md` | 1 | 1,322 | 1,322 |
| `.agents/skills/verify/SKILL.md` | 28 | 931 | 17,063 |
| `CONTEXT.md` | 26 | 3,356 | 66,074 |
| `.agents/skills/area-design-system/SKILL.md` | 1 | 159 | 159 |
| `docs/design-system.md` | 42 | 7,656 | 143,552 |
| `docs/agents/device-flows.md` | 19 | 2,978 | 57,781 |
| `.scratch/Architecture/tech-stack.md` | 3 | 3,936 | 10,714 |
| `.scratch/Architecture/data-model.md` | 2 | 282 | 420 |
| **All of them together** | 44 | 12,185 | 236,013 |

### API sessions

Sessions counted: 34

| Document | Sessions that read it | Median tokens read | Most read |
| --- | ---: | ---: | ---: |
| `AGENTS.md` | 5 | 1,667 | 3,987 |
| `factory.config.json` | 19 | 3,155 | 18,053 |
| `WORKFLOW.md` | 13 | 3,714 | 62,567 |
| `.agents/skills/build/SKILL.md` | 1 | 1,322 | 1,322 |
| `.agents/skills/verify/SKILL.md` | 16 | 683 | 17,063 |
| `.agents/skills/tdd/SKILL.md` | 2 | 1,296 | 1,373 |
| `CONTEXT.md` | 23 | 8,263 | 66,074 |
| `.agents/skills/area-design-system/SKILL.md` | 1 | 159 | 159 |
| `docs/design-system.md` | 30 | 8,710 | 143,552 |
| `docs/agents/device-flows.md` | 9 | 5,932 | 57,781 |
| `.scratch/Architecture/tech-stack.md` | 3 | 1,135 | 10,714 |
| `.scratch/Architecture/data-model.md` | 1 | 144 | 144 |
| **All of them together** | 32 | 18,041 | 236,013 |

## Reading the numbers

- A UI ticket's instructions point at 130,592 tokens with the whole design lock, and 85,061 when only the needed sections of the lock are read.
- An API ticket's instructions point at 44,504 tokens. `CONTEXT.md` is half of it (22,036).
- Without `docs/design-system.md`, `CONTEXT.md`, `docs/agents/device-flows.md` and `.scratch/Architecture/tech-stack.md`, a UI ticket carries 17,394 tokens: session start (6,162), the engineer, build, verify and tdd skills with the three principles (8,120) and the Frontend Role with its area skills (3,112).
- Sessions read far less than the instructions point at. In UI sessions (44), the median session read 12,185 tokens of all counted documents together, including 7,656 of `docs/design-system.md` (42 of 44 sessions read it), 3,356 of `CONTEXT.md` and 2,978 of `docs/agents/device-flows.md` (19 sessions). They read in slices, with Grep and line ranges.
- The tail is long. The heaviest session's calls that named these documents returned 236,013 tokens. A call's whole output is counted, including other files it printed, so the tail is an upper bound.
- "Actual reads" are tool calls. Text the harness loads on its own (`AGENTS.md` at session start) is not in them, so the instruction-side numbers are the ones to budget.

## Confirmed budget

UI ticket: **30,000 tokens** of governing documents, unchanged. The numbers do not argue for another target: the median UI session already reads 12,185 tokens of these documents, so 30,000 leaves room for the ticket's own component and pattern sections. What it removes is the tail, where the instructions point at more than 85,000 tokens.

What has to leave to reach it, from 85,061 (design lock by section):

| Document | Now | Budget | Leaves | Where |
| --- | ---: | ---: | ---: | --- |
| `docs/design-system.md`, sections a UI ticket needs | 33,618 | 9,000 | 24,618 | harness-v2/07, 08, 09 |
| `CONTEXT.md` (becomes `GLOSSARY.md`) | 22,036 | 4,500 | 17,536 | harness-v2/10 |
| `docs/agents/device-flows.md` | 7,284 | 1,000 | 6,284 | `.scratch/triage/issues/2026-12-05-device-flows-guide-by-task.md` |
| `.scratch/Architecture/tech-stack.md` in a UI ticket | 4,729 | 0 | 4,729 | `.scratch/triage/issues/2026-12-05-architecture-lock-reread-only-for-nest.md` |
| `factory.config.json` | 3,187 | 1,200 | 1,987 | `.scratch/triage/issues/2026-12-05-factory-config-holds-only-what-sessions-use.md` |
| The other fixed instructions (session start, skills, principles, Role) | 14,207 | 14,207 | 0 | |
| **Total** | **85,061** | **29,907** | **55,154** | |

- The design lock: the history in the 2026-11-28 Trøjerummet revision (15,591 tokens) and the "Modes" line before the first section (most of its 4,013 tokens) move to git and records. Foundations (9,476) is split so a ticket reads only its own surface. The 9,000 budget is close to the median 7,656 that UI sessions read today.
- `CONTEXT.md` keeps definitions only. The 4,500 budget is close to the median 3,356 that UI sessions read today.
- The three rows filed under `.scratch/triage/` have no ticket yet; Product decides whether each becomes one. Without them the UI total is 42,907.
- Component and pattern sections a ticket names are not in this count. They are read per ticket on top of the 30,000, and the split in harness-v2/07 is what makes them small.

Merging this file confirms the budget. Write another number on the pull request.
