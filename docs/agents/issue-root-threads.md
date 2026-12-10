# Issue threads

One issue, one Engineer thread, and a new Reviewer thread per review round. The Tech Lead starts each of them directly, with full access through T3 (`WORKFLOW.md`, `## Run, review and merge`). There is no orchestrator thread above them (ADR-0085).

The earlier model of harness-v2/54, one issue-root thread per issue with the Engineer and the Reviewer as its subagents and an orchestrator above it, is historical. What stays from it: one thread owns an issue's branch and worktree from start to pull request, and a Reviewer starts fresh each round. The file keeps its name because skills and specialists link to it.

State is in the tracker files: the ticket's `Status` and `## Notes`, the pull request, its comments and its checks. A thread's own context is never the record, so a thread that ends loses nothing the next one needs.

## The Engineer thread

| What | Rule |
| --- | --- |
| Title | `Issue #<NNN> · <Project>`: NNN is the ticket number with three digits; Project is one of `Harness 2.0`, `Mobile App`, `Admin`, `Website`. Example: `Issue #014 · Harness 2.0` |
| Access | Full access through T3, as the Tech Lead starts it |
| Owns | The ticket's branch and worktree, the pull request, the status changes the Engineer makes (`in-progress`, `built`) |
| Runs | `/engineer`, then `build` and the phases in `.agents/specialists/engineer.md`, for its one ticket |
| Links | The issue and the pull request to the thread, then `watch_pull_request`, so CI results and comments wake it |
| Ends | One short result to the Tech Lead: `built` with the pull request link, or `blocked` with the reason. The long output stays in the thread |

The watch wakes the thread after a turn has ended. It never replaces a wait inside a turn: the Engineer still waits for required checks in the foreground as `build` step 9 says.

The Engineer, not the Tech Lead, sets the ticket `in-progress` (`/engineer` step 5): its start check accepts only `ready`, so a ticket claimed before it starts stops the run. A fix round starts from the pull request and the verdict's findings, not from memory of the build.

## The Reviewer thread

| What | Rule |
| --- | --- |
| Start | The Tech Lead starts a new thread per round. The same Reviewer never judges twice |
| Provider and model | As `WORKFLOW.md` `## Run, review and merge` says: one model per round, and its six rules |
| Context | Fresh. Its brief holds the ticket and the pull request (number and head), and from round 2 the last verdict; never the build history or the Engineer's conversation |
| Model | Another model than the Engineer's. The Tech Lead names both models in the brief, for example `Engineer: Claude Opus 5.5 · Reviewer: z-ai/glm-5.3-flash`. Same model: the round does not start |
| Checkout | Its own: the detached worktree from `review` step 2, never the Engineer's worktree |
| Verdict | Posted on the pull request by the Reviewer, as `review` Reply says. To the Tech Lead it returns one line: verdict, round, head |

## The enqueue thread

The Enqueue workflow does this by itself for a pull request with no attention trigger once it is switched on (ADR-0092, `docs/agents/auto-enqueue.md`). The Tech Lead starts the thread when the pull request may merge as `WORKFLOW.md` `## Run, review and merge` says and the workflow does not cover it: after Nicklas writes "merge <n>" for an attention pull request, or while the workflow is switched off. Its one job is to put that one pull request in GitHub's merge queue. It reviews nothing, fixes nothing, rebases nothing and sets no ticket status. Once the queue has merged the pull request, a session confirms it with `gh`, sets `merged` and reaps the worktree (`WORKFLOW.md` Landing).

## One-line status messages

An Engineer thread or a Reviewer thread tells the Tech Lead one line, and only when the status changes. The status is one of five:

| Status | Sent by | When |
| --- | --- | --- |
| `built` | Engineer | The Engineer returned `built`; the pull request is open with its evidence |
| `review pass` | Reviewer | The verdict is pass |
| `review fail` | Reviewer | The verdict is fail; a fix round follows |
| `To merge` | Tech Lead, from the files | Pass on the head and the required checks green, and an attention trigger applies: waiting for Nicklas's "merge <n>" |
| `blocked` | Either | Only a person can settle it, or a round cap is reached; the ticket says why |

Shape: `<title>: <status> · <pull request link>`, and for `blocked` a short reason. Everything else is in the ticket and the pull request.

## The Tech Lead

The Tech Lead handles three things:

1. **Queue.** Which `ready` ticket gets its threads next.
2. **Merge order.** Which pull request Nicklas is asked to merge first when several touch the same files, and which Engineer rebases after a merge.
3. **Escalation.** A `blocked` line goes to Nicklas with the thread's link.

It does not do the Engineer's or the Reviewer's work, does not read a run's transcript to judge it, and does not merge: only an enqueue thread does.

## Rules that do not change

The thread model changes where work runs, not the rules of the work. These stay as the files that hold them say:

- One new review per round; the same Reviewer never judges twice.
- At most three review rounds; a third fail sets the ticket to `needs-decision`.
- An `incomplete` verdict is not a round, and a ticket gets at most two.
- Only Nicklas makes a ticket `ready`.
- The session that wrote the code does not give the verdict.
- When an attention trigger applies, only Nicklas's "merge <n>" starts the merge. No Engineer, Reviewer or Tech Lead thread merges.
