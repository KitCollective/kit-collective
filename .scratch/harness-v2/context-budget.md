# Context budget: baseline

Measured 2026-12-05 by `node scripts/context-budget.mjs` on `origin/development` at `08cce81e` (harness-v2/01).
Scope: two machines, this project's Claude Code logs only. Windows measured directly. The Mac (read with Nicklas's yes, 2026-12-05) ran `--json`, and its file was merged with `--add`.
On the Mac, three temporary scratchpad folders that only share the name are not counted. Neither is `kit-collective-private`.
This file holds numbers and repository paths only: no session text, nothing from other projects.
The sessions counted include the session that produced this baseline.

Estimating method: characters / 4, rounded up (four characters per token; no tokenizer).

Counted set: instructions loaded at every session start (AGENTS.md and the two files it says to read first),
the files the engineer, build, verify and tdd skills and the case's Role and area skills say to read,
and for the design lock both the whole file and only the sections the case needs
(Revision 2026-11-28: Trøjerummet (mobile); Goals; Principles; Scope; Foundations; Tokens; Design–code alignment; Using this file; plus the text before the first section).
Not counted: the ticket and its spec (the work itself), the skill list the harness shows, component
and pattern sections a ticket names (they vary by ticket), and documents only pointed at with “See”.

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
| `CONTEXT.md` | tdd: read CONTEXT.md for domain language | 22,129 |
| `.agents/specialists/frontend.md` | tdd spawns the Frontend Role for UI | 626 |
| `.agents/skills/area-design-system/SKILL.md` | Frontend loads design-system first | 163 |
| `.agents/skills/area-expo/SKILL.md` | Frontend loads Expo for apps/mobile | 168 |
| `.agents/skills/expo/expo-overview/SKILL.md` | area-expo: overview first | 2,155 |
| `docs/design-system.md` | build Reads it when UI changes; Frontend loads it | 79,149 whole / 33,618 sections |
| **Total** | whole files | **117,830** |
| **Total** | design lock by section | **72,299** |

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
| `CONTEXT.md` | tdd: read CONTEXT.md for domain language | 22,129 |
| `.agents/specialists/backend.md` | tdd spawns the Backend Role for /v1 | 628 |
| `.agents/skills/area-nest/SKILL.md` | Backend loads Nest for HTTP/auth | 178 |
| `.scratch/Architecture/tech-stack.md` | build Reads it when Nest /v1 or auth changes | 4,729 |
| `.scratch/Architecture/data-model.md` | Backend reads it for schema work | 2,651 |
| **Total** | whole files | **43,755** |

## What sessions actually read

Source: Claude Code session logs on 2 machines (566 files, subagents included in their session).
Read = tool output from calls that named the document (Read, Grep, shell); a Skill call counts the file.
A session is a UI session when it edited apps/mobile, an API session when it edited apps/api.

### All sessions

Sessions counted: 189

| Document | Sessions that read it | Median tokens read | Most read |
| --- | ---: | ---: | ---: |
| `AGENTS.md` | 35 | 1,523 | 16,315 |
| `factory.config.json` | 90 | 2,643 | 48,554 |
| `WORKFLOW.md` | 63 | 2,764 | 70,014 |
| `.agents/skills/engineer/SKILL.md` | 1 | 1,411 | 1,411 |
| `.agents/specialists/engineer.md` | 2 | 1,139 | 2,229 |
| `.agents/skills/build/SKILL.md` | 3 | 1,337 | 2,030 |
| `.agents/skills/verify/SKILL.md` | 50 | 694 | 1,388 |
| `.agents/skills/verify/AREAS.md` | 1 | 402 | 402 |
| `.agents/skills/tdd/SKILL.md` | 2 | 481 | 1,401 |
| `CONTEXT.md` | 78 | 3,832 | 75,757 |
| `.agents/specialists/frontend.md` | 1 | 402 | 402 |
| `.agents/skills/area-design-system/SKILL.md` | 3 | 163 | 402 |
| `.agents/skills/area-expo/SKILL.md` | 2 | 168 | 402 |
| `docs/design-system.md` | 114 | 6,939 | 143,757 |
| `.scratch/Architecture/tech-stack.md` | 9 | 1,135 | 11,050 |
| `.scratch/Architecture/data-model.md` | 3 | 144 | 420 |
| **All of them together** | 152 | 9,169 | 196,864 |

### UI sessions

Sessions counted: 44

| Document | Sessions that read it | Median tokens read | Most read |
| --- | ---: | ---: | ---: |
| `AGENTS.md` | 6 | 634 | 3,843 |
| `factory.config.json` | 26 | 3,195 | 48,554 |
| `WORKFLOW.md` | 17 | 2,611 | 70,014 |
| `.agents/skills/build/SKILL.md` | 1 | 1,337 | 1,337 |
| `.agents/skills/verify/SKILL.md` | 20 | 694 | 694 |
| `CONTEXT.md` | 26 | 3,271 | 75,757 |
| `.agents/skills/area-design-system/SKILL.md` | 1 | 163 | 163 |
| `docs/design-system.md` | 42 | 7,581 | 143,757 |
| `.scratch/Architecture/tech-stack.md` | 3 | 3,936 | 11,050 |
| `.scratch/Architecture/data-model.md` | 2 | 144 | 420 |
| **All of them together** | 44 | 10,627 | 196,864 |

### API sessions

Sessions counted: 33

| Document | Sessions that read it | Median tokens read | Most read |
| --- | ---: | ---: | ---: |
| `AGENTS.md` | 5 | 1,667 | 3,987 |
| `factory.config.json` | 18 | 2,764 | 18,181 |
| `WORKFLOW.md` | 13 | 3,714 | 70,014 |
| `.agents/skills/build/SKILL.md` | 1 | 1,337 | 1,337 |
| `.agents/skills/verify/SKILL.md` | 15 | 694 | 694 |
| `.agents/skills/tdd/SKILL.md` | 1 | 1,401 | 1,401 |
| `CONTEXT.md` | 22 | 7,625 | 75,757 |
| `.agents/skills/area-design-system/SKILL.md` | 1 | 163 | 163 |
| `docs/design-system.md` | 29 | 8,596 | 69,893 |
| `.scratch/Architecture/tech-stack.md` | 3 | 1,135 | 11,050 |
| `.scratch/Architecture/data-model.md` | 1 | 144 | 144 |
| **All of them together** | 31 | 13,203 | 196,864 |

## Reading the numbers

- A UI ticket's instructions point at 117,830 tokens with the whole design lock, and 72,299 when only the needed sections of the lock are read.
- An API ticket's instructions point at 43,755 tokens. `CONTEXT.md` is half of it (22,129).
- Without `docs/design-system.md` and `CONTEXT.md`, a UI ticket carries 16,552 tokens: session start (6,162), the engineer, build, verify and tdd skills (7,278) and the Frontend Role with its area skills (3,112).
- Sessions read far less than the instructions point at. In UI sessions (44), the median session read 10,627 tokens of all counted documents together, including 7,581 of `docs/design-system.md` (42 of 44 sessions read it) and 3,271 of `CONTEXT.md`. They read in slices, with Grep and line ranges.
- The tail is long. The heaviest session read 196,864 tokens of these documents, and one read 143,757 of the design lock, more than the whole file, by reading it again and again.
- "Actual reads" are tool calls. Text the harness loads on its own (`AGENTS.md` at session start) is not in them, so the instruction-side numbers are the ones to budget.

## Confirmed budget

UI ticket: **30,000 tokens** of governing documents, unchanged. The numbers do not argue for another target: the median UI session already reads 10,627 tokens of these documents, so 30,000 leaves room for the ticket's own component and pattern sections. What it removes is the tail, where the instructions point at more than 70,000 tokens and some sessions read all of it.

What has to leave to reach it, from 72,299 (design lock by section):

| Document | Now | Budget | Leaves | Ticket |
| --- | ---: | ---: | ---: | --- |
| `docs/design-system.md`, sections a UI ticket needs | 33,618 | 9,000 | 24,618 | harness-v2/07, 08, 09 |
| `CONTEXT.md` (becomes `GLOSSARY.md`) | 22,129 | 4,500 | 17,629 | harness-v2/10 |
| Fixed instructions (session start, skills, Role) | 16,552 | 16,500 | 52 | harness-v2/02 |
| **Total** | **72,299** | **30,000** | **42,299** | |

- The design lock: the history in the 2026-11-28 Trøjerummet revision (15,591 tokens) and the "Modes" line before the first section (most of its 4,013 tokens) move to git and records. Foundations (9,476) is split so a ticket reads only its own surface. The 9,000 budget is close to the median 7,581 that UI sessions read today.
- `CONTEXT.md` keeps definitions only. The 4,500 budget is close to the median 3,271 that UI sessions read today.
- Component and pattern sections a ticket names are not in this count. They are read per ticket on top of the 30,000, and the split in harness-v2/07 is what makes them small.

Merging this file confirms the budget. Write another number on the pull request.
