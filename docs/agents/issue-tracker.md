# Issue tracker: private GitHub Issues

Tickets are GitHub Issues in `kit-collective-private`, moved on one private organization Project (ADR-0091, which supersedes ADR-0079). Linear stays retired: never create, read or update anything there. The public repository holds pull requests, CI and Environments; no ticket is a public issue.

## The script

Reach the Issues and the Project only through `node scripts/tracker.mjs` (the repository and Project number come from `factory.config.json`):

| Command | Does |
| --- | --- |
| `list` | Prints the Ready tickets whose blockers are all closed, one `#<issue> <title>` per line |
| `read <issue>` | Prints title, Project status, milestone, blockers and body |
| `status <issue> <status>` | Moves the ticket in the Project, adding it first when it is not there. `Done` also closes the issue, which is what makes it a merged blocker |
| `note <issue> [-m <text>]` | Adds a comment: the plan, a question, a result. The text comes from stdin without `-m` |

A ticket has a blocker when the issue has a native dependency; a ticket's milestone is `<effort> · M<n> <name>`. The Project statuses are `Draft`, `Ready`, `In progress`, `In review`, `To merge`, `Done` and `Needs decision`. They read as the file statuses below: `Draft` is `draft`, `Ready` is `ready`, `In progress` is `in-progress`, `In review` is `built`, `Done` is `merged`, `Needs decision` is `needs-decision`; `To merge` is a pull request that passed review and waits to be merged. Only Nicklas moves a ticket from `Draft` to `Ready`; GitHub cannot enforce that and the script does not check it. The pull request writes `Refs KitCollective/kit-collective-private#<n>` and nothing from the ticket body.

## Tickets that are still files

repository-boundary/13 converts the open tickets to Issues. Until a ticket is converted it stays a file, and everything below this heading (layout, ticket format, file statuses, `scripts/ticket-startable.mjs`) applies to it and to nothing else. When 13 is done this part is removed.

Since repo-boundary/02 the public `.scratch/` takes no new file: its current files can still be updated, but a new spec, ticket or leftover is written in the private repository (`product/specs/<effort>/`, `tracker/triage/`) with `node scripts/private-home.mjs`, and a push that adds one is stopped (`docs/agents/private-home.md`). Read the layout below for where files are, not for where new ones go.

## Run, review and merge

The Tech Lead starts Engineer and Reviewer threads directly, with full access through T3. State lives in the ticket (a private Issue, or its file until converted), never in a thread. No thread routes work for other threads (ADR-0085).

Reviews run headless through Pi on OpenRouter, started through T3: model `openrouter/z-ai/glm-5.3-flash`, fallback `openrouter/deepseek/deepseek-v4.1-flash-1017`, thinking high, read-only tools (`--tools "read,grep,find,ls" --no-mcp`). These two are the only allowed reviewer models: never Grok, GPT or any other model, and never in a managed cloud. If both are unavailable, the pull request is held as `needs-decision` for Nicklas; a thread never picks another model itself. A reviewer is never Opus and never the Engineer's model. Grok is parked until Nicklas says otherwise.

Six rules hold for every review round, the Pi review and the `non-claude-review` check alike (ADR-0089):

1. **One model per round.** A high-risk path (hooks, auth, data, privacy) makes the review stricter and the pull request attention; it does not add a reviewer.
2. **GLM gives the verdict.** DeepSeek stands in only when GLM gave no usable answer, never beside it, and then the same rules apply to it.
3. **A blocking finding carries proof:** a command or test that really gets through (expected against actual), or the exact file and line with a hole that can be reproduced, and the steps. Without proof it is a comment.
4. **No answer is not a finding.** An empty, cut off, unparsable or failed answer is asked again, at most three calls per model, then the fallback. Only a real finding asks for changes.
5. **Later rounds are narrow.** Round 1 reads the whole diff. Rounds 2 and 3 block only on what changed since the previous verdict, or on an earlier blocking finding that is not fixed. Something new in unchanged code is a comment.
6. **At most three rounds.** A round is a verdict from a usable answer. A third round with a blocking finding ends the review: no model is asked again, the ticket goes to `needs-decision`, and only Nicklas's "merge <n>" takes it further. Never open a new pull request to get new rounds.

Agents auto-merge through GitHub's merge queue when all of these hold on the current head: a reviewer passed that head, the required checks are green, the pull request is mergeable and clean, no blocking review comment is open, and no attention trigger applies. A short dedicated enqueue thread does it, and its only job is to put that one pull request in the merge queue. No Engineer or Reviewer thread merges or pushes to the integration lane.

An attention trigger makes the pull request wait for Nicklas's exact "merge <n>", given to the same enqueue thread. Vague approvals such as "pft" or "ok" do not count. The triggers: hooks and guards; reviewer or merge gates; branch protection; CI workflows; deploy and infrastructure; auth, secrets and env; data, migrations, deletion, privacy and legal; money; user-facing copy and design; ADRs and agent files that change Nicklas's decisions or trust roots; a ticket in `needs-decision`; more than three review rounds; a `## Decided by Nicklas` item added or changed; #676 and anything Nicklas flags. When unsure, ask Nicklas; do not auto-merge.

GitHub also requires one approving review before a pull request enters the merge queue or merges into `development`: a second lock, not a replacement. The approval comes from an identity that is not the pull request's author, because GitHub does not count a self-approval; the reviewer thread (the Pi review) approves under that identity. Open until harness-v2/44 (agent identity) and harness-v2/58 (persona comments under their own name) are done: agents and Nicklas open pull requests from the same GitHub account, so nobody can give that approval yet. Until then the GitHub setting stays off, and the reviewer pass, the required checks and the attention triggers hold the line (harness-v2/61).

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

`Stack-parent: <effort>/NN` (optional) makes the ticket a layer of a GitHub stack on that ticket, and `Repository: <owner/repo>` (optional, default this repository) names where it builds; both are read by `scripts/ticket-startable.mjs` (`docs/agents/stacked-pull-requests.md`).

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

Nothing dispatches by itself. Nicklas names tickets and the Tech Lead starts the threads (`## Run, review and merge`). A ticket may start when it is `ready` and every ticket in `Blocked by` is `merged`. Tickets whose `write-scope` overlaps run one at a time.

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

One ticket, one branch, one pull request into `lanes.integration`. The title starts with the ticket key: `ENG-NN: …` (`WORKFLOW.md`, "Keys"). The description carries the `write-scope:` line, the Acceptance criteria with a verdict, and the evidence. Review findings are pull request comments. The merge follows `## Run, review and merge`.
