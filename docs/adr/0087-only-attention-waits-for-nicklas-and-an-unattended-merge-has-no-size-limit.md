# Only Attention waits for Nicklas, and an unattended merge has no size limit

Nicklas, 2026-12-08 and 2026-12-09; written down in slack-bot/01. Status: accepted. Supersedes ADR-0085 point 5, ADR-0084 points 3 to 5 in part, ADR-0064 point 2, the size and risk class of ADR-0061 point 3 (d) and what its point 3 (g) counts.

**Takes effect** when the milestone 2 gate change of the slack-bot effort merges. One week of waiting time is measured before that change is made. Until then today's rules apply: the attention triggers in `WORKFLOW.md`. From then the switch of ADR-0086 governs starts and unattended merges.

Too much waits for Nicklas. Only what is dangerous should.

## Decision

1. **Attention** is what makes a pull request wait for Nicklas's `merge <n>`: auth; secrets and environment variables; data, migrations, deletion and privacy; money; legal text; decision records; the merge gate; hooks; CI; a ticket with Risk `high`; a ticket in Needs decision (`needs-decision` before the move to GitHub Issues); more than three review rounds; and anything Nicklas flags.
2. **The merge gate** is: the review check and its script, code owners, the Attention definition, branch rules, the workflow contract document, the review skill and the reviewer specialist file, the `kc-issue` workflow and the Coordinator. The scripts that land a pull request today count as part of it.
3. **Merges by itself:** user-facing copy and design, infrastructure, and other agent files. A file that is both one of these and Attention is Attention. Risk `high` is kept for what really matters. Nothing merges by itself while the switch of ADR-0086 is off: every run then asks Nicklas before it merges anything.
4. **The stricter answer wins** between the ticket's Risk and what the changed files say. Code may raise a ticket's risk from the files, never lower it. A ticket without Risk, or a change the gate cannot judge, is Attention.
5. **The flag** is the label `needs-nicklas`, on the pull request or the ticket.
6. **The run reads Risk, flags and head again** just before it enqueues.
7. **No size limit** on an unattended merge. At most 100 unattended merges a day, and a stop after 3 failures in a row. A failure is a merge whose merge commit goes red (harness-v2/45), or an attempt that never merges because the queue drops the pull request or the enqueue fails (Nicklas, 2026-12-09). The ceiling counts merges, not attempts; attempts that never merge are bounded by the stop.
8. **One definition**, used by the run's gate and shown on the card that asks Nicklas.

## Paths per category

A pull request is Attention when it changes a file that matches a path in either table below, or when a signal below applies. `**` spans folders and `*` stays inside one, as in `write-scope:`. A moved or renamed file counts under both its old and its new path, and a deleted file under the path it had.

| Category | Paths | Signal when no path can mark it |
| --- | --- | --- |
| Auth | `apps/api/src/identity/**`, `apps/api/src/admin/admin-auth*`, `apps/api/src/ingest/ingest-hmac.guard.ts`, `apps/api/src/e2e/**`, `apps/mobile/src/auth/**`, `apps/admin/src/auth/**`, `apps/mobile/src/api/identity.ts`, `apps/mobile/src/first-session/code-*`, `apps/mobile/src/first-session/door*`, `packages/api-contract/src/identity/**`, `packages/domain/src/identity.ts` | |
| Secrets and environment variables | `.env*`, `**/.env*`, `**/*-env.ts`, `apps/api/src/config/**`, `apps/mobile/app.config.js`, `apps/mobile/eas.json`, `apps/mobile/.maestro/local.env.sh`, `scripts/*secrets*`, `scripts/*-env*.sh`, `scripts/github-app-token.mjs`, `.cursor/rules/secrets.mdc` | Ticket Risk, for a variable read in any other file |
| Data, migrations, deletion and privacy | `packages/db/migrations/**`, `packages/db/src/**`, `apps/api/src/db/**`, `apps/api/src/waitlist/**`, `apps/api/src/moderation/**`, `apps/api/src/audit/**`, `apps/api/src/admin/admin-collection*`, `apps/api/src/admin/admin-report*`, `apps/api/src/collection/collection.service.ts`, `apps/api/src/collection/*delete*`, `apps/api/src/vision/create-vision.adapter.ts`, `apps/api/src/vision/gemini-vision.adapter.ts`, `apps/api/src/vision/openrouter-vision.ts`, `apps/mobile/src/consent/**`, `apps/mobile/app/**/data-consent.tsx`, `apps/mobile/app/**/privatlivsindstillinger.tsx`, `apps/mobile/src/profile/delete-account-sheet.tsx`, `apps/mobile/src/first-session/cookie-*`, `packages/domain/src/consent.ts`, `scripts/private-home.mjs` | Ticket Risk, for a write or delete in any other file |
| Money | `apps/api/src/billing/**`, `apps/api/src/config/entitlement-gate.ts`, `apps/api/src/admin/admin-billing*`, `apps/mobile/src/premium/**`, `apps/mobile/src/api/billing.ts`, `apps/mobile/src/first-session/first-session-entitlement.ts`, `packages/api-contract/src/billing/**`, `packages/api-contract/src/admin/billing.ts`, `packages/api-contract/src/admin/offer.ts`, `packages/domain/src/billing.ts`, `apps/admin/src/pages/Offer*`, `apps/admin/src/pages/offer*` | Ticket Risk, for spend with a vendor |
| Legal text | `packages/domain/src/consent.ts`, `apps/mobile/src/links/legal-links.ts`, `apps/mobile/src/locales/*/first-session.ts`, `apps/mobile/src/locales/*/premium.ts`, `apps/mobile/src/locales/*/settings.ts`, `apps/web/src/components/Closing.astro`, `apps/web/src/pages/nyhedsbrev/**` | Ticket Risk, for legal text added in any other file |
| Decision records | `docs/adr/**` | |
| Hooks | `.claude/hooks/**`, `.claude/settings.json`, `.githooks/**` | |
| CI | `.github/workflows/**`, `.github/actions/**`, `scripts/check-*.mjs`, `scripts/tests/check-*`, `scripts/lib/**`, `scripts/run-ratchets.mjs`, `scripts/select-checks.mjs`, `scripts/verify.mjs`, `scripts/lint-workflows.sh`, `scripts/*-baseline.json`, `package.json`, `turbo.json`, `biome.json`, `oxlint.config.ts`, `tools/oxlint/**`, `factory.config.json` | |
| Ticket with Risk `high` | | Ticket Risk |
| Ticket in Needs decision | | Ticket status |
| More than three review rounds | | Review rounds |
| Anything Nicklas flags | | The label `needs-nicklas` |

The merge gate, part by part:

| Part | Paths | Where it lives when no path can mark it |
| --- | --- | --- |
| Review check and its script | `.github/workflows/non-claude-review.yml`, `scripts/non-claude-review.mjs`, `scripts/lib/review-risk.mjs` | |
| Code owners | `.github/CODEOWNERS` | |
| Attention definition | `CONTEXT.md`, `scripts/lib/review-risk.mjs`, `factory.config.json`, `docs/adr/**` | |
| Branch rules | `.github/rulesets/**` (the committed copy) | A GitHub setting |
| Workflow contract document | `WORKFLOW.md`, `docs/agents/issue-tracker.md` | |
| Review skill and reviewer specialist file | `.agents/skills/review/**`, `.agents/skills/reviewer/**`, `.agents/specialists/reviewer.md`, `.claude/skills`, `.claude/agents`, `.grok/skills` | |
| Scripts that land a pull request | `scripts/gate.mjs`, `scripts/auto-land.mjs`, `scripts/land-approved.mjs`, `scripts/merge-lock.mjs`, `scripts/check-pr-write-scope.mjs`, `scripts/wait-for-checks.mjs`, `scripts/audit-receipt.mjs`, `scripts/sync-pr.mjs`, `.bb/**`, `scripts/lib/**` | |
| `kc-issue` workflow | | The private repository |
| Coordinator | `apps/coordinator/**` (not built yet, matches no file) | |

## What this supersedes

| Record | Part | What changes |
| --- | --- | --- |
| ADR-0085 | Point 5, the attention triggers, and "When unsure, ask Nicklas" | Points 1 to 6 above. Deploy and infrastructure, user-facing copy and design, and other agent files no longer wait. |
| ADR-0084 | Point 3, "merging high risk"; point 4, what high risk is; point 5, "over the size limit" | Attention replaces the high-risk list, infrastructure no longer counts, and there is no size limit. The rest of point 5 stands. |
| ADR-0064 | Point 2, the diff cap of 4,000 lines | No cap. |
| ADR-0061 | Point 3 (d), the risk class and the size of a diff; point 3 (g), what the ceiling counts | Attention replaces the first two. The ceiling stays 100 a day and counts unattended merges instead of auto-land starts. The `write-scope:` check stands. |

ADR-0085 points 4, 6 and 7 stand.

## Consequences

- `.github/CODEOWNERS`, `scripts/lib/review-risk.mjs`, `WORKFLOW.md`, `docs/agents/issue-tracker.md` and the `kc-issue` gate change to match this record, together with the switch, the ceiling and the breaker, when it takes effect.
- A file that holds both ordinary copy and legal text, such as a locale file, waits for Nicklas on any change.
- A path list goes stale when code moves. The move itself waits, because it counts under the old path. Until the list is corrected, the ticket's Risk is what marks a later change to the file, or any file the list misses.
- **Accepted risk** (Nicklas, 2026-12-09): a sensitive file on no list, in a pull request that no signal marks, merges by itself while the switch is on.

## Considered options

- *Keep the wider list of ADR-0085:* the wait this removes.
- *Every file on no list waits for Nicklas:* nearly every product change would wait, which is the wait this removes. The list is the rule (Nicklas, 2026-12-09). A file on no list is therefore not a change the gate cannot judge (point 4): the list and the ticket's Risk have judged it.
- *A size limit on unattended merges:* it measures how large a change is, not how dangerous (ADR-0064).
