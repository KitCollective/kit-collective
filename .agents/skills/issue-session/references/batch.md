# Batch

Read this when the human named more than one ticket, or said parallel.

## Sequential (default)

Run the [SKILL.md](../SKILL.md) **pipeline** through reporting the PR link to the Tech Lead (or skip/cap) on the first ticket, then the next.

Honor `Blocked by`: B starts only when A is `merged`; A merges through the queue when no attention trigger applies, otherwise on Nicklas's exact "merge <n>" (`WORKFLOW.md`, `## Run, review and merge`). When B waits on A, report A's PR link to the Tech Lead, say what waits on it, and go on with tickets that are not blocked. Do not stack B on A's branch.

Honor write-scope: two tickets with overlapping `write-scope:` globs are not built at the same time; the later one waits until the earlier is `merged`. Test globs under `apps/` and `packages/` do not count (`docs/agents/write-scope.md`). A ticket with no `write-scope:` line does not skip others for path overlap.

One git checkout: sequential uses this workspace. Branch every ticket from the latest `origin/<lanes.integration>`.

## Parallel

Fan-out only when the human asked for parallel.

Each ticket gets its own Task. That child follows the full **pipeline** for that ticket alone. Isolated git worktree (or Cloud Agent environment) per child — two pipelines must not share one dirty working tree.

Do **not** start two children whose `write-scope:` globs overlap, and do **not** start B while its blocker A is not `merged`. Put the later ones in a remainder for after the blocker has merged.

Parent: one message with multiple Task calls for the current wave. Aggregate the after-batch list.

If worktrees or Cloud Agents are unavailable, say so and run sequential instead of overlapping branches on one tree.

## Device work is shared

Parallel children share one Mac, one simulator and one local database. Each runs `apps/mobile/.maestro/device-run.sh`, which queues on a lock (`docs/agents/device-flows.md`), so children may implement in parallel and their device runs are served one at a time. A child waiting in the queue is not stuck; do not start the API, a build or the flows by any other command, and do not kill a run to let another in.
