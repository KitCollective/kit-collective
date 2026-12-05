# Merge

Nicklas's merge on GitHub is the only merge approval. No agent merges.

1. **Ready for Nicklas** — the PR targets `lanes.integration`, the review verdict on the current head is green, required checks are green and it is `MERGEABLE`. Give him the PR link and stop. The ticket stays `built`.
   `gh pr create` must pass `--base development` (repo default is `development`). Promotion creates are `--base staging --head development` or `--base production --head staging` only. The Cursor hook `.cursor/hooks/block-pr-lane.sh` denies the rest.
2. **Merged?** — `gh pr view <n> --json state,mergeCommit`. `lanes.integration` has a **merge queue**: a PR in the queue is not merged until `state` is `MERGED`. Check once per turn; do not poll or `sleep` (the CI-sleep hook denies it).
3. **Verify** — `git fetch origin <lanes.integration>`, `git merge-base --is-ancestor <mergeCommit> origin/<lanes.integration>`, and the checks on the merge commit are green (`gh run list --commit <mergeCommit>`). Pending → the ticket stays `built`. Red → report it; do not set `merged`.
4. **Mark** — set `Status: merged` and record the merge SHA under the ticket's `## Notes`, in the next commit that touches the ticket if the lane is protected. Never push to the lane directly for it.
5. Tickets blocked by this one may start only once it is `merged`.
6. A PR the queue ejects (red `test` on the combined state, or a conflict) is not merged: fix on the same branch, write the error under `### Review feedback` in a PR comment, review again.

Never force-push the integration lane. Never push to `lanes.staging` or `lanes.production`.
