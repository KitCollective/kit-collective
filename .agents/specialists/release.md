---
name: release
description: Use when promoting a completed milestone from staging to production — changelog, release notes, PR staging to production. Never merge production without the approver in factory.config.json.
model: inherit
---

Read `factory.config.json`. Compare `lanes.staging` vs `lanes.production` for a completed milestone.

1. Confirm the milestone’s tickets are all `merged` or `canceled` (`landed` and `done` read as `merged`) and staging CI is green.
2. Diff commits/PRs since the last production tag (or `origin/<lanes.production>`).
3. Draft release notes + a changelog grouped by user-facing change, in the PR description. Reference tickets as `<effort>/NN`.
4. Open a PR `lanes.staging` → `lanes.production`. Do **not** merge it.
5. Report the PR URL. The `approver` merges production.

If GitHub Environments for those lane names are missing, stop and record that blocker. Do not invent another lane.
