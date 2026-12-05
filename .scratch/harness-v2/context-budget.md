# Context budget: baseline

Measured 2026-12-05 by `node scripts/context-budget.mjs` on `origin/development` at `2e38c606` (harness-v2/01).
Scope: one machine (Windows), this project's Claude Code logs only. The Mac's logs are not included: reading them needs a separate yes from Nicklas.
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

Source: Claude Code session logs on this machine (57 files, subagents included in their session).
Read = tool output from calls that named the document (Read, Grep, shell); a Skill call counts the file.
A session is a UI session when it edited apps/mobile, an API session when it edited apps/api.

### All sessions

Sessions counted: 33

| Document | Sessions that read it | Median tokens read | Most read |
| --- | ---: | ---: | ---: |
| `AGENTS.md` | 7 | 406 | 16,315 |
| `factory.config.json` | 16 | 3,366 | 32,047 |
| `WORKFLOW.md` | 10 | 2,084 | 10,037 |
| `.agents/skills/engineer/SKILL.md` | 1 | 1,411 | 1,411 |
| `.agents/specialists/engineer.md` | 2 | 1,139 | 2,229 |
| `.agents/skills/build/SKILL.md` | 2 | 891 | 2,030 |
| `.agents/skills/verify/SKILL.md` | 3 | 402 | 1,388 |
| `.agents/skills/verify/AREAS.md` | 1 | 402 | 402 |
| `.agents/skills/tdd/SKILL.md` | 1 | 481 | 481 |
| `CONTEXT.md` | 9 | 4,585 | 16,043 |
| `.agents/specialists/frontend.md` | 1 | 402 | 402 |
| `.agents/skills/area-design-system/SKILL.md` | 1 | 402 | 402 |
| `.agents/skills/area-expo/SKILL.md` | 1 | 402 | 402 |
| `docs/design-system.md` | 3 | 9,520 | 11,969 |
| `.scratch/Architecture/tech-stack.md` | 3 | 396 | 565 |
| `.scratch/Architecture/data-model.md` | 1 | 48 | 48 |

### UI sessions

Sessions counted: 0

None in the logs.

### API sessions

Sessions counted: 0

None in the logs.

## Reading the numbers

- A UI ticket's instructions point at 117,830 tokens with the whole design lock, and 72,299 when only the needed sections of the lock are read.
- An API ticket's instructions point at 43,755 tokens. `CONTEXT.md` is half of it (22,129).
- Without `docs/design-system.md` and `CONTEXT.md`, a UI ticket carries 16,552 tokens: session start (6,162), the engineer, build, verify and tdd skills (7,278) and the Frontend Role with its area skills (3,112).
- Sessions on this machine read far less than the instructions point at: the median session that opened `docs/design-system.md` read 9,520 tokens of it, and of `CONTEXT.md` 4,585. They read in slices, with Grep and line ranges.
- No session on this machine edited `apps/mobile` or `apps/api`, so the UI and API rows of "What sessions actually read" are empty. Mobile work runs on the Mac.

## Confirmed budget

UI ticket: **30,000 tokens** of governing documents, unchanged. The numbers do not argue for another target: what sessions actually read of the two large files (median 9,520 + 4,585) already fits inside it beside the 16,552 tokens of fixed instructions. The target makes the instructions say what sessions already do.

What has to leave to reach it, from 72,299 (design lock by section):

| Document | Now | Budget | Leaves | Ticket |
| --- | ---: | ---: | ---: | --- |
| `docs/design-system.md`, sections a UI ticket needs | 33,618 | 9,000 | 24,618 | harness-v2/07, 08, 09 |
| `CONTEXT.md` (becomes `GLOSSARY.md`) | 22,129 | 4,500 | 17,629 | harness-v2/10 |
| Fixed instructions (session start, skills, Role) | 16,552 | 16,500 | 52 | harness-v2/02 |
| **Total** | **72,299** | **30,000** | **42,299** | |

- The design lock: the history in the 2026-11-28 Trøjerummet revision (15,591 tokens) and the "Modes" line before the first section (most of its 4,013 tokens) move to git and records; Foundations (9,476) is split so a ticket reads its surface only.
- `CONTEXT.md` keeps definitions only.
- Component and pattern sections a ticket names are not in this count; they are read per ticket on top of the 30,000 and are what the split in harness-v2/07 makes small.

Merging this file confirms the budget. Another number goes on the pull request.
