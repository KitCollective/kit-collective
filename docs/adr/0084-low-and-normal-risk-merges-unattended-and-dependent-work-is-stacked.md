# Low and normal risk merges unattended, and dependent work is stacked

Nicklas, 2026-12-06. Status: accepted. Supersedes ADR-0079 in part.

Nicklas is involved only where a person is needed. Waiting for a person to merge, and waiting for one ticket to merge before the next may start, are the two waits this removes.

## Decision

1. **Nothing changes until the parts exist.** The agents' own GitHub identity, the merge gate and the stack script are built and proven first. Until then ADR-0079 stands as written.
2. **Agents carry low and normal risk to the end.** They build, review, fix, rebase, merge into the integration lane, set `merged` and reap.
3. **Nicklas is asked for four things:** approving a ticket to `ready`, merging high risk, answering `needs-decision`, and promoting to staging and production.
4. **High risk** is the trust root (hooks, harness settings, CI, the merge gate, the stack script, factory config), sign-in, payments, personal data, schema changes, migrations, data deletion, secrets and infrastructure. It is decided both by what the ticket declares and by the paths the diff changes, and the stricter answer wins. Anything that cannot be classified is high.
5. **The merge gate is the only way an agent merges.** Right before it enqueues, it reads everything itself and refuses unless all of this holds: the required checks are green on that head; an independent reviewer on another model passed that head; every file is inside `write-scope:`; no pull request in the merge group is high risk or over the size limit; the kill switch is off; the daily ceiling is not reached; the breaker, which opens after three failed landings in a row, is closed.
6. **Agents act under their own GitHub identity**, with fewer rights than the owner, before the first unattended merge.
7. **Tickets that wait on each other are a stack.** When one ticket depends on another, or their `write-scope:` overlaps, they are built as stacked pull requests. Independent tickets run in parallel as ordinary pull requests. One ticket is still one branch and one pull request.
8. **A stack has at most three layers,** and a ticket that changes the trust root is never in one. A layer may start when the layer below is `built` and its required checks are green. Layers land bottom up through the merge queue, as merge commits.
9. **Only the stack script rewrites a branch,** only the unmerged ticket branches of its own stack, and only if nobody else has moved them. It never rewrites the integration, staging or production lanes. A direct force push stays forbidden to agents.
10. **A review pass follows a rebase only when the layer's own diff is unchanged** and the required checks are green on the new head. A conflict or any change to the diff needs a new review.

## What this supersedes

ADR-0079 point 4, "Nicklas merges", for low and normal risk. In its point 3, for the layers of one stack, the rule that every blocker is `merged` before a ticket starts. The rule that tickets with overlapping `write-scope:` run one at a time, for the layers of one stack.

## Consequences

- No person reads low or normal risk code before it is on the integration lane. The first human gate after that is the promotion to staging.
- The merge gate takes its conditions from ADR-0061, without the parts that depend on Linear. The earlier auto-land scripts are its starting point.
- Stacked branches are rebased. Merging the integration lane into a stacked branch breaks the stack.
- `WORKFLOW.md`, `docs/agents/issue-tracker.md` and `CONTEXT.md` change when the parts are built, not before.
- This answers the open question in the harness spec about unattended merging, and brings it ahead of the later milestones.

## Considered options

- *Nicklas merges everything*: every ticket waits for one person.
- *Stacks while Nicklas rebases and merges*: keeps the wait the change is meant to remove.
- *Starting the next layer only after the layer below passed review*: less rework, but once a pass merges by itself there is little left to gain from stacking.
- *Squash merging*: the reviewed commits leave the history, and the land and reap steps rely on the branch tip being on the integration lane.


## Note, 2026-12-07 (harness-v2/62)

This decision stands, and ADR-0085 does not suspend or delay it: agents carry low and normal risk to the end through the merge queue. The attention triggers in ADR-0085 are the only wait. They make a pull request wait for Nicklas's exact "merge <n>", and the list is wider than the high-risk list in point 4. An unattended merge no longer waits for the parts named in point 1 (the agents' own GitHub identity, the merge gate, the stack script). The stack points (7 to 10) are untouched.

## Note, 2026-12-08 (slack-bot/01)

ADR-0087 supersedes, from when it takes effect: "merging high risk" in point 3, which becomes merging what is Attention; the high-risk list in point 4, infrastructure among it; and "over the size limit" in point 5. The rest of point 5 and the stack points stand.
