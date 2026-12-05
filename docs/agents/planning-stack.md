# Planning stack

Operator path from idea to landed work. Matt's engineering loop, with local files as the tracker (ADR-0079).

## Path

```text
/grill-with-docs → /to-design (when UI needs shared rules) → /to-spec → /to-tickets
  → Nicklas approves tickets (draft → ready)
  → Nicklas starts a session for named tickets
  → /implement (/tdd + domain helpers) → pull request with evidence (built)
  → review (/code-review) with findings on the pull request
  → Nicklas merges into lanes.integration → merged
  → milestone complete → staging → production
```

Use **`/grill-with-docs`**, never `/grill-me`. Grill-me writes no files and needs no repo. This factory always has a repo.

| What you have | Skill |
| --- | --- |
| Whole product, no spec yet | `/grill-with-docs` **kickoff** → `/to-spec` kickoff (spec and milestones) |
| New feature on a specified product | `/grill-with-docs` **feature** → `/to-spec` feature |
| Too big for one sitting | Same grill, more rounds. The effort's spec and milestone README are the map |

Keep `/to-tickets` (Matt's name). It slices vertical tickets into a **milestone**: a handful of tickets that promote to staging together.

## What each step owns

| Step | Output |
| --- | --- |
| `/grill-with-docs` | Shared understanding. Terms in `CONTEXT.md` Language. Sparse ADRs |
| `/to-design` | Visual lock in `docs/design-system.md`. HITL. Skip when the work is not visual |
| `/to-spec` | `.scratch/<effort>/spec.md` and the milestones. Seams confirmed |
| `/to-tickets` | Ticket files per milestone, with `Blocked by` and `write-scope` |
| `/implement` | One ticket: branch, pull request, evidence → `built`. Mobile/EAS slices load `.cursor/skills/expo/` |
| Review | Judge-only `/code-review` and GitHub CI. Findings on the pull request |
| Nicklas | Reads the pull request and merges |
| Staging | When a milestone's tickets are all `merged` or `canceled`; a person merges the promotion pull request |

## Router

Lost? `/ask-me` (Matt's `/ask-matt`). Hints the next slash. Does not fire another user-invoked skill.

Message didn't land? `/wait-what`.

Architecture upkeep? `/improve-codebase-architecture` (survey → grill → `/to-spec`, no implement).

Design question you can't settle on paper? `/prototype`. Visual system still implicit? `/to-design`. Reading legwork? `/research`. Session must travel? `/handoff`. Human-only setup? `/wizard`.

New factory skill? `/create-new-skill`.

## Still not copying

Conductor `/factory/*`, wayfinder GitHub tickets, GitHub Issues as source of truth, `/grill-me`, `/setup-matt-pocock-skills`. `/triage` is the status line here, not Matt's skill. Merge conflicts: Cursor `fix-merge-conflicts`.
