# Issue tracker: local files

Specs and tickets are files in this repository (ADR-0079). Linear is not used: never create, read or update anything there. GitHub holds pull requests, CI and Environments; GitHub Issues are not used.

## Layout

| What | Where |
| --- | --- |
| Spec | `.scratch/<effort>/spec.md` |
| Milestones | `.scratch/<effort>/issues/README.md`: per milestone a table (ticket, what it adds, blocked by) and a demo line |
| Ticket | `.scratch/<effort>/issues/NN-slug.md`, referred to as `<effort>/NN` |
| Leftovers | `.scratch/triage/issues/`, one file each, named `YYYY-MM-DD-slug.md` |

## Ticket format

```markdown
# NN · Title

Status: draft
Milestone: 1. Name
Blocked by: none
write-scope: apps/api/src/**, .scratch/<effort>/**
Stories: 1, 2

## What to build

## Acceptance criteria
- [ ] …

## Seams

## Notes
```

`Blocked by` lists ticket numbers in the same effort, or `<effort>/NN`. Older efforts have small differences; follow the file you are in and do not rewrite them.

## Status

| Status | Meaning | Who sets it |
| --- | --- | --- |
| `triage` | A leftover nobody has shaped | `/signal-up`, proposals |
| `draft` | Shaped, not approved | `/to-tickets`, humans |
| `ready` | Approved to build | Nicklas only, directly or by approving the `/to-tickets` quiz |
| `in-progress` | A session is building it | that session |
| `built` | The pull request is open | that session |
| `merged` | The pull request is merged into `lanes.integration` and its checks are green | the session that verifies it with `gh` |
| `needs-decision` | Waiting for Nicklas; the question is under Notes | any session |
| `canceled` | Dropped | Nicklas |

`landed` and `done` in older files read as `merged`.

## Starting a ticket

Nothing dispatches by itself. Nicklas starts a session for named tickets. A ticket may start when it is `ready` and every ticket in `Blocked by` is `merged`. Tickets whose `write-scope` overlaps run one at a time.

## When a skill says "publish to the issue tracker"

| Skill | What to create |
| --- | --- |
| `/to-spec` kickoff | `.scratch/<effort>/spec.md` and `issues/README.md` with the milestones. No tickets yet |
| `/to-spec` feature | `spec.md` for the effort; a new milestone only if the feature is its own staging increment |
| `/to-tickets` | One ticket file per vertical slice, listed under one milestone. `draft`, or `ready` for those Nicklas approved in the quiz |
| `/signal-up` | A Triage file in `.scratch/triage/issues/` with `Status: triage` (`docs/agents/signal-up.md`) |

## When a skill says "fetch the relevant ticket"

Read the ticket file, the effort's `spec.md`, the milestone README and, if a pull request exists, its description, comments and review threads (`gh pr view <n> --comments`). Plans, questions and answers are under the ticket's `## Notes`.

## Pull requests

One ticket, one branch, one pull request into `lanes.integration`. The title starts with the reference: `<effort>/NN: …`. The description carries the `write-scope:` line, the Acceptance criteria with a verdict, and the evidence. Review findings are pull request comments.

**Merge.** Merge only after Nicklas writes "merge <n>", through a short dedicated thread whose only job is to put that one pull request in GitHub's merge queue. Vague approvals such as "pft" or "ok" do not count. Under that rule, GitHub requires one approving review before a pull request enters the merge queue or merges into `development`: a second lock, not a replacement. The approval comes from an identity that is not the pull request's author, because GitHub does not count a self-approval; the reviewer threads (the Grok Build review on t3-kc, and the Opus reviewer on high-risk pull requests) approve under that identity. Open until harness-v2/44 (agent identity) and harness-v2/58 (persona comments under their own name) are done: agents and Nicklas open pull requests from the same GitHub account, so nobody can give that approval yet. Until then the GitHub setting stays off and "merge <n>" alone holds the line (harness-v2/61).
