# Attention is a short list, and the server-side ruleset is the safety net

Proposed for Nicklas, 2026-12-09 (draft, not live until he says `merge <n>` on its pull request). Status: proposed. Narrows ADR-0087 and the trigger list in `WORKFLOW.md`.

Too many pull requests wait for Nicklas's exact `merge <n>`, so he babysits the harness. Hooks, agent files, ADRs and small CI changes are written by agents and reviewed by a non-Claude model, and the ruleset already enforces what an agent cannot be trusted to follow.

## Decision

1. **Waits for `merge <n>`:** auth, secrets and env; data, migrations, deletion, privacy and legal; money; deploy and infrastructure; changes to a gate, the ruleset, branch protection or the workflows and scripts that enforce them; user-facing copy and design; `needs-decision`; more than three review rounds; a `## Decided by Nicklas` item; #676 and anything he flags.
2. **Auto-merges** on a passing non-Claude review of the current head, green checks and a clean pull request: hooks, agent files (`AGENTS.md`, `.agents/**`, `.claude/**`), ADRs, docs, and all other code.
3. **CODEOWNERS and `scripts/lib/review-risk.mjs` follow point 1.** They are the same list; `.github/workflows/**` stays owned, because a workflow added on a branch could forge the `non-claude-review` check.

## Consequences

- An agent can change its own hooks and instructions without Nicklas. What stops a bad change is the non-Claude review, the required checks and the ruleset (no bypass, code owner review on the list above), not the hook itself.
- Undo: put the paths back in `CODEOWNERS` and `review-risk.mjs`.
