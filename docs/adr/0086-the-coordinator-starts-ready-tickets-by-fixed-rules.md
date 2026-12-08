# The Coordinator starts Ready tickets by fixed rules

Nicklas, 2026-12-08; written down in slack-bot/01. Status: accepted. Supersedes ADR-0079 point 3 in part and ADR-0085 point 1 in part, and is the new decision ADR-0073 point 4 asks for. What waits for Nicklas is ADR-0087.

**Takes effect** when the milestone 2 gate change of the slack-bot effort merges. Until then today's rules apply and nothing dispatches by itself. From then the switch in point 6 governs starts and unattended merges.

A ticket starts today only when Nicklas names it, so work stands still when Nicklas is not writing.

## Decision

1. **The Coordinator is Sam:** the one service in `#max-code` that watches the factory, starts Ready tickets by fixed rules and brings Nicklas what only Nicklas decides. It is a service, not a thread. Fixed code chooses what starts and where; a model never does.
2. **A ticket starts when all of these hold:**
   - its status is Ready;
   - it has no open "blocked by";
   - its write scope overlaps no ticket that is In progress, In review or To merge;
   - a build machine has a free place (point 4);
   - the switch is on.

   A ticket without a write scope does not start, and the refusal is shown. The status names are the tracker's names after the move to GitHub Issues (repo-boundary/13).
3. **Order:** Urgency first (`urgent`, `normal`, `later`; none counts as `normal`), then the ticket that has been Ready longest.
4. **Placement.** The compute is balanced across machines.
   - The build machines are `t3-kc` and the PC. Each takes at most two builds at a time.
   - When a ticket starts, fixed code reads each machine's load through T3 and picks the one with the most room. A machine under pressure is skipped.
   - A started run stays where it is.
   - The PC takes builds only after it has completed one whole build from the `kc-issue` workflow.
   - The Mac is not a build machine. When a ticket touches the app, only the Simulator test runs on the Mac, as its own step in `kc-issue`, and a failed test goes back to the build thread.
   - The limit on `t3-kc` is raised only after the use of one build is measured.
   - T3's own Auto balance covers threads started in the app, so the Coordinator and `kc-issue` do the choosing themselves.
5. **What counts and what is held.**
   - Requested starts count toward capacity and overlap, and candidates in one pass are checked against each other.
   - A ticket with a live run or an open pull request holds its write scope, whatever its status.
   - A run waiting on a question does not count as building.
   - After "Stop" or a failed run, the Coordinator holds the ticket. Only "Prøv igen" releases it, and it then follows the start rule.
6. **One switch.** The Coordinator ships with it off, and only Nicklas turns it on. With it off nothing starts, no merge answer is sent, and every run, also one already going, asks Nicklas before it merges anything.
7. **State.** The Coordinator's own store holds events, cards, requests, the audit log and waiting times. Ticket state stays in the tracker.

## What this supersedes and answers

| Record | Part | What changes |
| --- | --- | --- |
| ADR-0079 | Point 3, "Nothing dispatches by itself. Nicklas starts a session for named tickets." | The Coordinator also starts tickets. Nicklas can still start a session for named tickets. Ready and merged blockers stay conditions of a start. |
| ADR-0073 | Point 4, "A new factory is a new decision." | This is that decision, for starting work. Nothing ADR-0073 removed comes back. |
| ADR-0085 | Point 1, "The Tech Lead starts Engineer and Reviewer threads directly" | The Coordinator also starts runs. "No thread routes work for other threads" stands, because the Coordinator is not a thread. |

## Consequences

- A ticket with an open blocker never starts, so the Coordinator starts no layer of a stack above an unmerged one. ADR-0084's stack points are otherwise untouched.
- `WORKFLOW.md`, `AGENTS.md` and `docs/agents/issue-tracker.md` still say that nothing dispatches. They change when this takes effect, not before.

## Considered options

- *A model chooses what to start:* a choice that cannot be reproduced or tested.
- *A standing coordinator thread:* it acts only on a message, and what it holds is lost with its context (ADR-0085 point 2).
- *Keep starting by hand:* the wait this removes.
