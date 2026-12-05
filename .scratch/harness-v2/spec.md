# Harness v2

Status: draft. Written 2026-12-05 against `origin/development` at `f43960d3`. Approved so far: what stands under "Chosen by Nicklas", and milestone 1 tickets 00–06. The other tickets in [issues/](issues/README.md) are drafts.

Planning skills (grill, spec, tickets) have their own design: [planning-chain.md](planning-chain.md). Findings from a week of sessions and the proposed hooks: [session-review.md](session-review.md).

## Problem Statement

- Agent instructions make local files the tracker (ADR-0079, PR #668, merged 2026-12-05 as `b414647`). Nicklas has since chosen GitHub Issues.
- `.claude/skills` and `.claude/agents` are git symlinks. On the Windows checkout (`core.symlinks=false`) they are plain text files, so Claude Code sees no factory skill there.
- The governing documents are very large: `docs/design-system.md` about 317 KB, `CONTEXT.md` about 96 KB, `docs/agents/error-ratcheting.md` about 65 KB. By size, the first two are roughly 100,000 tokens. How much an agent reads of them has not been measured.
- Two build loops overlap: `implement` with `code-review`, and `build` with `review`.
- Rules can only be added. No path retires one.
- Planning turns loose ideas into tickets without a required round of objections.
- Claude Code does not read the ten rules in `.cursor/rules/*.mdc`.
- The Claude Code hook matchers do not name PowerShell, so on Windows a PowerShell command passes no guard.
- On Windows 11 of 58 hook tests fail, all in the guard against pushing a branch that is behind (run 2026-12-05).
- On Windows the holdout guard allows reads and searches inside a holdout clone; 5 of its 15 tests fail (run 2026-12-05).

## Solution

One tracker (GitHub), two specialists (Fullstack Developer, Reviewer), short skills with checks behind them, and one workflow per ticket. Nicklas shapes and approves; the workflow carries a ready ticket to a pull request and closes it out.

```text
idea → grill → brief → to-spec → to-tickets → Ready (Nicklas)
     → run-ticket: plan → build → verify → gate → review → risk gate → merge → close-out
     → promote (development → staging → production)
```

## User Stories

1. As Nicklas, I want my loose idea played back and challenged before it is specified, so that I build the right thing.
2. As Nicklas, I want to be asked only the decisions that are mine, so that approval means something.
3. As Nicklas, I want to see which tickets will stop and wait for me before I approve them, so that an unattended run stays unattended.
4. As Nicklas, I want one board with milestones and blockers, so that I can see what may start.
5. As Nicklas, I want a pull request that shows what changed, the proof and whether it can be rolled back, so that I can decide quickly.
6. As the Fullstack Developer, I want to load only the rules for the surface I touch, so that my context holds the ticket.
7. As the Reviewer, I want one bar for blocking, so that review ends.
8. As Nicklas, I want a repeated mistake to become a check, so that I do not correct it twice.
9. As Nicklas, I want no agent to publish a change to its own skills, rules or hooks.
10. As Nicklas, I want to give a session its permission once, so that I am not asked to say push again.
11. As the Fullstack Developer, I want to overturn a choice whose premise no longer holds, so that old records do not steer new work.
12. As the Fullstack Developer, I want to see before a push what CI will say, so that red does not appear first in CI.
13. As Nicklas, I want sessions that run at the same time not to damage each other, so that I can run several.

## Implementation Decisions

### Chosen by Nicklas

- GitHub Issues, Milestones and Projects are the tracker. This needs a new ADR that supersedes ADR-0079's rejection of GitHub Issues.
- Agents are defined as specialists with skills. The first is the Fullstack Developer.
- The objection round in `grill` is required, also for small features. It may end with no objections (2026-12-05).
- Cursor is retired. `.claude/` becomes the one source for skills, specialists, hooks and rules (2026-12-05).
- Superseding the line above for skills and specialists: `.agents/` is their one source, and `.claude/` and `.grok/` reach it through committed symbolic links. Hooks and rules stay in `.claude/` (2026-12-05, later the same day).
- `CONTEXT.md` is renamed to `GLOSSARY.md` while it is slimmed (2026-12-05).
- The skills and agents listed under "Removed after approval" are removed, each in the milestone that replaces it. Nothing is deleted before Nicklas has seen the ticket that deletes it (2026-12-05).
- Target: at most 30,000 tokens of governing documents for a UI ticket, confirmed after the baseline (2026-12-05).
- The PowerShell gap in the guards is closed first, in its own ticket (2026-12-05).
- The one build loop is named `build` and the one review `review`, since it covers more than code (2026-12-05).
- Records are split into rules, choices and decisions, so an agent can overturn an outdated choice itself (2026-12-05).

### Tracker

| Concept | GitHub |
| --- | --- |
| Effort milestone | Milestone `<effort> · M1 <name>` |
| Ticket | Issue from an issue form |
| Blocked by | Native issue dependency |
| Status | One Project: `Draft → Ready → In progress → In review → To merge → Done`, plus `Needs decision` |
| Evidence and findings | The pull request |
| Specs, ADRs, skills, workflows | Stay in the repository |

Only Nicklas moves `Draft` to `Ready`. After that only the workflow moves status. A pull request writes `Refs #n`; `close-out` closes the issue after the proof.

### Specialists

A specialist file states: Profile, Instructions by phase, Skills (preloaded and on demand), Rules with what enforces each, Tools, Model and limits, Hand-over, Never changes itself.

| Specialist | Owns | Limits |
| --- | --- | --- |
| Fullstack Developer | One ready ticket: plan, build, verify, fix | May not merge or review its own work |
| Reviewer | The verdict, in a fresh context on another model | Read-only. Three rounds, then `Needs decision` |

The first draft of the Developer's instructions is mined from this project's earlier session logs (pstack's `automate-me`): only patterns seen more than once, shown to Nicklas as a proposal.

The Reviewer blocks only on a failing run at the current head, a bug a user would hit, an unmet acceptance criterion or a broken trust rule. A problem the base already has is one line. A style rule that matters becomes a lint or CI check.

When two fixes that share a premise fail the same gate, the premise is written down and tested before a third fix. Each fix round gets a fresh context with the ticket, the findings and the branch.

### Autonomy

The specialist decides what can be undone and says afterwards what it chose and why. It stops for: merge, deploy, data deletion, force-push, a message outside the repository, product, copy and design decisions, and any change to the trust root.

Trust root: `.claude/**`, `.github/**`, hooks and gate scripts, `factory.config.json`, secrets, migrations, production promotion, and the Cloudflare account with its MCP portals.

### Rules, choices and decisions

| Kind | What it is | Lives in | Who may change it |
| --- | --- | --- | --- |
| Rule | What holds now, in the present tense | Glossary, design lock, area rules or a check | Follows what it states: a rule from a decision needs a new decision; any other, the agent in a pull request |
| Choice | Can be undone | The pull request: choice, reason, evidence | The agent, also to overturn it |
| Decision | Hard to undo, or Nicklas's: product behaviour, copy, design, money, data, privacy, security | A dated record | Nicklas. A new record supersedes the old one |

An agent may overturn a choice when it names the old choice and the premise it rested on, shows that the premise no longer holds, and changes the rule in the same pull request. A change to the trust root waits for Nicklas whatever its kind.

ADRs are history: read to answer "why", not as the current rule. New records are named by date and slug, not by number. The existing ADRs are not rewritten; each is sorted once, its rule moved to where it lives and the rest left as history. This changes the authority order in `AGENTS.md` and needs its own record.

### Skill format

```markdown
---
name: <name>
description: Use when <trigger>. Don't use when <anti-trigger>.
---
Kind: Procedure | Principle | Setup
Starts: user | workflow | model
Reads: <records and files, at most two relations deep>
You own: <one sentence>

## Steps          (numbered, each with its expected result)
## Done when      pass | fail | not verified | blocked
## Needs a yes    (names the hook or gate that enforces it)
## Reply          (exactly what is handed back)
## Hard rules
## Tests          good, bad, should start, should not start
```

Writing rules: keep only text that changes a decision. No incident history. A rule a check can enforce becomes the check, and the text goes.

### Skill map

| New | From | Note |
| --- | --- | --- |
| `grill`, `grilling`, `domain-modeling` | `grill-with-docs` | See planning chain |
| `to-spec`, `to-tickets` | same | Rewritten, see planning chain |
| `to-design`, `prototype`, `research`, `codebase-design` | same | `to-design` reuses `grilling` |
| `plan` | `lead` agent | Two shapes before code that crosses a module boundary |
| `build` | `implement`, `build` | Keeps "break the behaviour, see the test go red" |
| `diagnosing-bugs` | same | Reproduce first; the failing test is committed before the fix |
| `verify`, `verify-mobile`, `verify-admin` | `verify` | Launch, check, drive as a user, keep evidence, clean up |
| `review` | `code-review`, `review`, `checker` agent | Includes blast radius: the one fact the change is safe because of, proven by running code |
| `pr` | new | Smallest useful picture, before and after proof, one-way or two-way door, blast radius |
| `close-out` | `land`, `reap-worktree` | Script first. Proof on `development`, close the issue, clean up |
| `promote` | `release` agent | |
| `area-expo`, `area-nest`, `area-design-system`, `area-delivery` | area skills; `backend`, `frontend`, `devops` agents | |
| `why`, `retro` | new | `retro` proposes; Nicklas approves; retires a rule that a check now enforces |
| `signal-up`, `ask-me`, `handoff`, `wait-what`, `wizard`, `sync-development`, `improve-codebase-architecture`, `create-new-skill`, `seed-run`, `to-video-brief` | same | |
| Principles | the five existing | Add `principle-attack-the-premise` and `principle-decide-the-reversible` |

Merging is a workflow step, not a skill.

Removed after approval: `implement`, `code-review`, `issue-session`, `land`, `reap-worktree`, `bootstrap-linear`, `bb-orchestrate`, and the agents `lead`, `checker`, `release`, `backend`, `frontend`, `devops`, `backend-nest`, `db-drizzle`, `react-expo`, `ui-ux`, `planner`.

Borrowed text from pstack (Lauren Tan) and Matt Pocock's skills is copied in, never installed as an auto-updating plugin. Sources and licence notes stay in `.cursor/skills/NOTICE.md` and `skills-lock.json`, or their new location.

### Rules and vendor skills

- Rules move to `.claude/rules/`; path-scoped rules keep their paths. This follows from retiring Cursor and was found while ticketing.
- The vendor Expo skills stay one folder deeper than Claude Code lists skills. They are read by path, so they cost no context until used.

### Context diet

- Measure first: what a UI ticket and an API ticket load today, from session transcripts.
- `docs/design-system.md`: current rules only, split by surface and component. History stays in git and ADRs.
- `CONTEXT.md`: a glossary and nothing else.
- `docs/agents/error-ratcheting.md`: a table of rule and enforcer. History moves to ADRs.
- No rule is lost silently: every removed claim is listed as enforced by a named check, moved, or dropped with Nicklas's yes.

### Workflow `run-ticket`

One T3 thread and worktree per ticket. Every script step reads the actual state and can run twice. Steps: claim, plan, build, verify, gate (CI, write-scope, evidence), review, risk gate, merge, close-out. Mobile tickets run on the Mac. `close-out` may list simulators and build caches to delete; deletion needs a yes.

## Testing Decisions

- Test through the existing script seam: `node --test` under `scripts/tests/`.
- Hooks: a parity test lists every hook before and after the move. None may disappear or weaken.
- Context: a CI check fails when a governing file passes its size budget.
- Skills: the "should start / should not start" cases, plus a blinded comparison for `grilling` and `review`.
- `run-ticket` is proven on one real low-risk ticket before a second starts.
- Baseline before change: review rounds per ticket, tokens per ticket and mid-run stops for Nicklas, from the run log where it exists.

## Milestones

| # | Milestone | Complete when |
| --- | --- | --- |
| 1 | Foundation | #668 is merged (done 2026-12-05); Claude Code on Windows lists the skills; the context budget holds; one build loop; one local command matches CI; sessions do not damage each other; rules, choices and decisions are told apart |
| 2 | Planning chain | One real idea goes from loose text to approved tickets through the new skills |
| 3 | Tracker | New ADR; issue form and Project exist; open tickets are issues |
| 4 | Specialists and verification | Fullstack Developer and Reviewer deliver one ticket by hand-started steps, with app-level evidence |
| 5 | `run-ticket` | One real ticket goes from Ready to Done with gates enforced |
| 6 | Unattended | The approved risk levels run to Done without Nicklas; `promote`, `retro` and verify upkeep run |

Milestone 1 moves hooks. `protect-ratchet.sh` blocks removing them from `.cursor/`, so that step is Nicklas's to approve and is not worked around.

## Out of Scope

- App features.
- Running KitCollective on an external factory. Skills and workflows are written so they can move; no engine is built for it.
- Parallel multi-attempt skills (`arena`, `swarm`) and formal verification.
- A decision-ticket map for very large efforts. Revisit after milestone 3.

## Decisions for Nicklas

Open. Each is worded so that yes accepts the recommendation.

1. Make the repository private on a paid plan before tickets become GitHub Issues (milestone 3)? Recommended: yes. Issues in a public repository are public. On the Free plan a private repository loses rulesets and environment secrets; a merge queue on a private repository needs Enterprise Cloud (web search 2026-12-05, check before acting). Actions minutes become a cost.
2. Developer on Opus 5.5 and Reviewer on Fable 5.2 (milestone 4)? Recommended: yes.
3. After milestone 5 is proven, may low-risk tickets merge without you? Recommended: yes, low risk only. This reverses ADR-0079's "Nicklas merges" and needs its own ADR.

## Further Notes

- ADR numbers 0079 and 0080 are used. Records written after the split under "Rules, choices and decisions" lands carry a date and a slug.
