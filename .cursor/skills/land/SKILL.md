---
name: land
description: After Nicklas has merged a ticket's GitHub PR into the integration lane, verify merge and checks with gh, set the ticket to `merged` and reap the worktree. Merges nothing.
---

# Land

Read [../_shared/factory.md](../_shared/factory.md). Details: [references/merge.md](references/merge.md).

**Nicklas merges.** No agent merges a pull request: not on a green review, not on a status line and not from a workflow. There is no auto-land (ADR-0079). This skill is what a session does around that merge.

A merged slice owes no Device flows run on the integration lane (ADR-0049). The regression flows run on request at a milestone or before a promotion to `staging`: `E2E_FLOWS=regression apps/mobile/.maestro/device-run.sh`.

After the ticket is `merged`, follow [reap-worktree/SKILL.md](../reap-worktree/SKILL.md) to verify integration and reap the ticket worktree.
