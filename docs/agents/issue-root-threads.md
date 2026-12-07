# Issue-root threads

One issue, one top-level thread. The **issue-root thread** owns the issue's branch and worktree from start to merge, and runs the Engineer and the Reviewer inside it as subagents. The orchestrator thread no longer starts a top-level thread per Engineer run, Reviewer round or fix round, and no longer carries a run in its own context (harness-v2/54).

This file is where the orchestrator's guidance lives. There is no orchestrator specialist file.

## The root

| What | Rule |
| --- | --- |
| Title | `Issue #<NNN> · <Project>`: NNN is the ticket number with three digits; Project is one of `Harness 2.0`, `Mobile App`, `Admin`, `Website`. Example: `Issue #014 · Harness 2.0` |
| Mode | **auto**. Never full-access: the orchestrator cannot reach a thread that runs with broader modes than its own |
| Owns | The ticket's branch and worktree, the pull request, the ticket's status changes the Engineer makes |
| Runs | `/issue-session` for its one ticket. The build runs in an Engineer subagent (`.agents/specialists/engineer.md`), each review round in a new Reviewer subagent (`.agents/specialists/reviewer.md`) |
| Links | The issue and the pull request to the thread, then `watch_pull_request`, so CI results and comments wake the root |
| Between rounds | Runs `/compact`, so a round starts from the ticket, the pull request and the open findings, not from the last round's transcript |

The watch wakes the root after a turn has ended. It never replaces a wait inside a turn: the Engineer still waits for required checks in the foreground as `build` step 9 says.

## The Engineer subagent

Started by the root with the ticket path, or for a fix round the pull request and the verdict's findings. It follows `/engineer` and `build` as written. It, not the root or the orchestrator, sets the ticket `in-progress` (`/engineer` step 5): its start check accepts only `ready`, so a ticket claimed before it starts stops the run. It returns a short result: `built` with the pull request link, or `blocked` with the reason. The long output stays in the subagent.

## The Reviewer subagent

| What | Rule |
| --- | --- |
| Context | Fresh. Its brief holds the ticket and the pull request (number and head), and from round 2 the last verdict; never the build history or the Engineer's conversation |
| Model | Another model than the Engineer's. The root names both models in the brief, for example `Engineer: Claude Opus 5.5 · Reviewer: Claude Sonnet 5.5`, and starts the subagent on the Reviewer's. Same model: the round does not start |
| Checkout | Its own: the detached worktree from `review` step 2, never the root's worktree |
| Verdict | Posted on the pull request by the Reviewer, as `review` Reply says. To the root it returns one line: verdict, round, head |

## One-line status messages

The root sends the orchestrator one line, and only when the status changes. The status is one of five:

| Status | When |
| --- | --- |
| `built` | The Engineer returned `built`; the pull request is open with its evidence |
| `review pass` | The Reviewer's verdict is pass |
| `review fail` | The Reviewer's verdict is fail; a fix round follows |
| `To merge` | Pass on the head and the required checks green: waiting for Nicklas |
| `blocked` | Only a person can settle it, or a round cap is reached; the ticket says why |

Shape: `<title>: <status> · <pull request link>`, and for `blocked` a short reason. Nothing else goes to the orchestrator.

## The orchestrator

The orchestrator handles three things:

1. **Queue.** Which `ready` ticket gets a root next, and creating that root with the title and mode above.
2. **Merge order.** Which pull request Nicklas merges first when several touch the same files, and which root rebases after a merge.
3. **Escalation.** A `blocked` line goes to Nicklas with the root's link.

It does not set a ticket's status, does not run the Engineer or the Reviewer, does not read a run's transcript, and does not judge a pull request. When Nicklas has merged the pull request, it settles the root.

## Rules that do not change

The root model changes where work runs, not the rules of the work. These stay as the files that hold them say:

- One new Reviewer per round; the same Reviewer never judges twice.
- At most three review rounds; a third fail sets the ticket to `needs-decision`.
- An `incomplete` verdict is not a round, and a ticket gets at most two.
- Only Nicklas makes a ticket `ready`.
- Nicklas merges. No root, subagent or orchestrator merges.
