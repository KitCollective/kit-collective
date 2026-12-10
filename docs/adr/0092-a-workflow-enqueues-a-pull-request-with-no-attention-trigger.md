# A workflow, not a thread, enqueues a pull request with no attention trigger

Nicklas, 2026-12-09 ("ready 72" on harness-v2/72, then "jeg er enig" to its three recommendations); written down in harness-v2/72. Status: accepted. It changes the enqueue-thread text of `WORKFLOW.md` and amends ADR-0084 point 5 ("the merge gate is the only way an agent merges") in part: until the merge gate of harness-v2/45 exists, this workflow is a second route into the queue, with fewer conditions than point 5 lists (see Consequences). Nothing else about what waits for Nicklas changes.

`WORKFLOW.md` lets a pull request with no attention trigger merge through the merge queue, and said that a short enqueue thread does it. Nothing started that thread. The Tech Lead had to, and an Engineer may not: a pull request that was green, reviewed and had nothing to decide stood open until a thread was started by hand (public pull request 749, 2026-12-09).

## Decision

1. **A workflow does it.** `.github/workflows/enqueue.yml` runs on `CI` and `Non-Claude review` finishing and every 15 minutes, and puts a pull request in the merge queue when every condition of `docs/agents/auto-enqueue.md` holds on its current head. The enqueue thread stays for an attention pull request after Nicklas's word, and for any pull request while the workflow is off.
2. **It reads, and believes nothing it is told.** Checks, review verdict, the review workflow run, files, labels, reviews and head come from GitHub in the script's own process. What a description, a comment or an agent says about them changes nothing. A verdict check run is believed only beside a successful `Non-Claude review` workflow run on the same head, because any workflow with a token can write a check run of that name.
3. **Attention stays attention.** It never enqueues a high-risk path, anything under `.github/`, a review marked high risk, a review that went past its round limit, a pull request labelled `needs-nicklas`, one with a `## Decided by Nicklas` section, or one without a `Risk:` line of `low` or `normal`. A fact it cannot judge is attention.
4. **The ticket's risk comes from the description.** The tickets are private, so the Engineer copies the `Risk:` line into the pull request description. A missing line is attention. The path list and the review's risk mark are code and are checked first; the line is the part an Engineer writes.
5. **It ships switched off.** The repository variable `AUTO_ENQUEUE` is set by Nicklas from the repository settings, never from a file, so a pull request cannot switch it on. A daily ceiling of 100 merges and a stop after three failures in a row hold, as ADR-0087 point 7 says.
6. **No new key.** It uses the workflow's own token with the permissions listed in the file, and runs the script from the default branch only. If that token cannot enqueue, the run fails and says so. No personal access token is added; a GitHub App token is Nicklas's decision.
7. **One decision function.** The conditions live in `scripts/lib/enqueue-decision.mjs`, so the merge gate of harness-v2/45 can call the same one.

## Consequences

- A pull request with no attention trigger merges without a person starting anything, once the switch is on. Until then nothing changes.
- The merge queue's `non-claude-review` job still checks the review for the whole group, so a mistake in the workflow is caught a second time at the queue.
- The workflow's token needs `contents: write` to enqueue. That is wide; the first real run shows whether a narrower set works, and the file is changed then.
- ADR-0086 and ADR-0087 take effect with the slack-bot milestone 2 gate change. When ADR-0086's switch is off, nothing merges by itself, and this workflow must read that switch too. Whichever of the two lands second does it.
- ADR-0084 point 5 lists more conditions than this workflow reads: every file inside `write-scope:`, a size limit, and a kill switch. The write-scope check is `scripts/check-pr-write-scope.mjs`, which the `static` job runs with every other check script and which the required `test` check waits for, so it is read through that check. The size limit is gone under ADR-0087 point 7. The kill switch is the `AUTO_ENQUEUE` variable. When harness-v2/45 is built, it calls the same decision function, and this workflow is kept or retired in that ticket.
- The Risk line is the one input the Engineer writes. It can understate; the path list and the review's risk mark cannot be talked down.

## Considered options

- **Keep a thread for every pull request.** Rejected: something has to start it, and that is a person.
- **A read token for the private repository, so the workflow reads the real ticket.** Rejected for now: it puts a private-repository secret in the public CI. Nicklas can choose it later.
- **A personal access token to enqueue.** Rejected: one more key, with Nicklas's rights.
