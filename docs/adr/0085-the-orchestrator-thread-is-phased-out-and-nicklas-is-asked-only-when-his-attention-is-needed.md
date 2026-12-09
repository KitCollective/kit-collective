# The orchestrator thread is phased out, and Nicklas is asked only when his attention is needed

Nicklas, 2026-12-06 (the orchestrator) and 2026-12-07 (auto-merge); written down 2026-12-07 (harness-v2/62). Status: accepted. Supersedes the orchestrator wording of ADR-0051, ADR-0052, ADR-0053, ADR-0054, ADR-0056, ADR-0057 and ADR-0058, and the orchestrator part of harness-v2/54 (issue-root threads). Builds on ADR-0084: its auto-merge stands, and this record names when Nicklas's attention is required.

Work ran through an orchestrator thread: it queued tickets, started a root thread per issue, received one-line statuses and kept the run log. Nicklas phased it out. The Tech Lead starts the threads itself, and nothing in a thread has to be remembered by another thread. On 2026-12-07 Nicklas also decided that auto-merge is allowed unless a change really needs his attention ("auto merge skal være tilladt ved mindre det virkelig har brug for min attention").

Note, 2026-12-09 (harness-v2/66): ADR-0088 adds one trigger to point 5, a `## Decided by Nicklas` item added or changed, and for those pull requests the "merge <n>" is a comment on the pull request. The text below is unchanged.

## Decision

1. **No orchestrator thread.** The Tech Lead starts Engineer and Reviewer threads directly, with full access through T3. No thread routes work for other threads.
2. **State lives in the tracker files** (later GitHub Issues), never in a thread: the ticket's `Status` and `## Notes`, the pull request, its comments and its checks. A thread that ends loses nothing a later thread needs.
3. **Reviews run as Grok Build threads on t3-kc:** provider `cursor`, model `grok-4.7` (Grok 5.7 is not in the catalog yet), `reasoning_effort` high. Never in Grok Build's managed cloud. A high-risk pull request (hooks, auth, data, privacy) also gets a second reviewer on a non-Claude model through provider `cursor`, for example GPT-6.2. It is not Opus: the Engineer is Claude, and the Reviewer is never the Engineer's model.
4. **Agents auto-merge through GitHub's merge queue** when all of these hold on the current head: a reviewer passed that head, the required checks are green, the pull request is mergeable and clean, no blocking review comment is open, and no attention trigger applies. A short dedicated enqueue thread does it, and its only job is to put that one pull request in the merge queue. No Engineer or Reviewer thread merges or pushes to the integration lane.
5. **An attention trigger makes the pull request wait for Nicklas's exact "merge <n>",** given to the same enqueue thread. Vague approvals such as "pft" or "ok" do not count. The triggers are: hooks and guards; reviewer or merge gates; branch protection; CI workflows; deploy and infrastructure; auth, secrets and env; data, migrations, deletion, privacy and legal; money; user-facing copy and design; ADRs and agent files that change Nicklas's decisions or trust roots; a ticket in `needs-decision`; more than three review rounds; #676 and anything Nicklas flags. When unsure, ask Nicklas; do not auto-merge.
6. **GitHub also requires an approving review** on the integration lane. That setting is Nicklas's, and which identity can give the approval depends on harness-v2/44 and harness-v2/58 (harness-v2/61). This record does not change it.
7. **These rules do not change:** one new review per round; at most three rounds, and a third fail sets `needs-decision`; only Nicklas makes a ticket `ready`; the session that wrote the code does not give the verdict.

The text of points 3 to 5 is `## Run, review and merge` in `WORKFLOW.md` and in `docs/agents/issue-tracker.md`, word for word. Both change together.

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

## Relation to ADR-0084 and ADR-0079

ADR-0084's auto-merge stands. This record does not suspend or delay it. When no attention trigger applies, an agent carries a pull request to the end through the merge queue. The attention triggers in point 5 are the only wait: an unattended merge does not wait for the agents' own GitHub identity, the merge gate or the stack script, and this record replaces the wait in ADR-0084 point 1 with those triggers. The stack points (7 to 10) are untouched. ADR-0084's list of what Nicklas is asked for (approving `ready`, merging high risk, `needs-decision`, promotion) becomes the triggers in point 5, which are wider.

## Consequences

- Archived leftovers that mention an orchestrator (`bb-orchestrate`, `bb-harness`, the factory scripts and workflow files) are covered by harness-v2/41 and are not edited here.
- `CONTEXT.md` still has an Orchestration section and a Run log entry that name the orchestrating session. harness-v2/10 removes the section; the Run log entry needs its own note.
- This pull request changes ADRs and agent files that carry Nicklas's decisions, so it is itself an attention trigger.

## Considered options

- *Keep the orchestrator and add the merge sentence:* the orchestrator's queue, merge order and escalation lived in its own context; point 2 puts that state in the tracker files instead.
- *Let the Engineer thread start the Reviewer:* the session that wrote the code would choose who judges it.
- *Every merge waits for "merge <n>":* rejected by Nicklas on 2026-12-07; it keeps the wait ADR-0084 removes.
- *Opus as the high-risk second reviewer:* it is the Engineer's own vendor and model family, so it fails the rule that the Reviewer is never the Engineer's model.

## Note, 2026-12-08 (slack-bot/01)

From when they take effect: ADR-0087 supersedes point 5, the attention triggers; deploy and infrastructure, user-facing copy and design, and other agent files then merge by themselves. ADR-0086 supersedes, in point 1, that the Tech Lead is the one who starts threads: the Coordinator also starts runs. It is a service, not a thread. Until then both points apply as written.

## Note, 2026-12-09 (harness-v2/68)

ADR-0089 supersedes, in point 3, the extra reviewer on a high-risk pull request: one model reviews each round. It also says when the rounds of point 7 count and what may block in them. The text above is unchanged.
