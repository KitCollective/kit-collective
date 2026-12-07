# The orchestrator thread is phased out, and a merge needs "merge <n>"

Nicklas, 2026-12-06; written down 2026-12-07 (harness-v2/62). Status: accepted. Refines ADR-0079 point 4. Supersedes the orchestrator wording of ADR-0051, ADR-0052, ADR-0053, ADR-0054, ADR-0056, ADR-0057 and ADR-0058, and the orchestrator part of harness-v2/54 (issue-root threads).

Work ran through an orchestrator thread: it queued tickets, started a root thread per issue, received one-line statuses and kept the run log. Nicklas phased it out. The Tech Lead starts the threads itself, and nothing in a thread has to be remembered by another thread.

## Decision

1. **No orchestrator thread.** The Tech Lead starts Engineer and Reviewer threads directly, with full access through T3. No thread routes work for other threads.
2. **State lives in the tracker files** (later GitHub Issues), never in a thread: the ticket's `Status` and `## Notes`, the pull request, its comments and its checks. A thread that ends loses nothing a later thread needs.
3. **Reviews run as Grok Build threads on t3-kc:** provider `cursor`, model `grok-4.7`, `reasoning_effort` high. Never in Grok Build's managed cloud. A high-risk pull request (hooks, auth, data, privacy) also gets a Claude Opus reviewer.
4. **A pull request is merged only after Nicklas writes "merge <n>",** through a short dedicated thread whose only job is to put that one pull request in GitHub's merge queue. #676 and any pull request he flags stay his own decision. Vague approvals such as "pft" or "ok" do not count. The required approving review in GitHub is harness-v2/61; this decision only states the sentence.
5. **These rules do not change:** one new review per round; at most three rounds, and a third fail sets `needs-decision`; only Nicklas makes a ticket `ready`; the session that wrote the code does not give the verdict.

The text of points 3 and 4 is `## Run, review and merge` in `WORKFLOW.md` and in `docs/agents/issue-tracker.md`, word for word. Both change together.

## What this supersedes

The older ADRs below keep their bodies as written; each gets a dated note that points here. What still holds in each:

| ADR | Still holds | Historical |
| --- | --- | --- |
| 0051 | A read-only Lead writes `### Plan`; the implementer reads it | "the orchestrator replans": the session that runs `/issue-session` starts the Lead again |
| 0052 | Nothing: it belongs to the Linear and bb flow archived by ADR-0079 | The orchestrator as the only writer of the run log |
| 0053 | A gate is a script with one verdict line, and no gate rests on a thread's memory | The orchestrator that runs the gates; Linear reads |
| 0054 | The merge queue on the lane is the final authority | The orchestrators that take the lock |
| 0056 | The stance: provenance, not unforgeability | The orchestrator that runs the receipt |
| 0057 | Nothing in force: the statuses are those of ADR-0079 | "the orchestrator claims" and every Linear state |
| 0058 | Nothing in force: archived with the bb flow | The orchestrator, as in "the workflow's runner workers are the orchestrator" |

harness-v2/54 (one issue-root thread per issue, with the Engineer and the Reviewer as its subagents, and an orchestrator above it) is historical for the orchestrator and for the subagent shape. What stays from it: one thread owns an issue's branch and worktree from start to pull request; the Reviewer starts fresh each round, on its own checkout, with only the ticket, the pull request and the last verdict; a status goes to the person who started the thread in one line.

## Consequences

- Archived leftovers that mention an orchestrator (`bb-orchestrate`, `bb-harness`, the factory scripts and workflow files) are covered by harness-v2/41 and are not edited here.
- ADR-0084 (low and normal risk merges unattended) is not in effect: its parts are not built, and its points 2, 3 and 5 would change point 4 above. If Nicklas decides to build them, he supersedes point 4 in an ADR of its own. Its stack points (7 to 10) are untouched.
- `CONTEXT.md` still has an Orchestration section and a Run log entry that name the orchestrating session. harness-v2/10 removes the section; the Run log entry needs its own note.

## Considered options

- *Keep the orchestrator and add the merge sentence:* the orchestrator's queue, merge order and escalation lived in its own context; point 2 puts that state in the tracker files instead.
- *Let the Engineer thread start the Reviewer:* the session that wrote the code would choose who judges it.
