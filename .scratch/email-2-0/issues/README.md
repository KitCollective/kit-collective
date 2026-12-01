# E-mail 2.0: tickets

Local tickets (no Linear for now). Spec: `../spec.md`. Rules: `docs/design-system.md` → Transactional e-mail (Revision 2026-12-01).

| Ticket | What | Status | Blocked by |
| --- | --- | --- | --- |
| 01 | Skeleton, headline images, dark and phone | in-progress: built on its branch, not pushed; the by-hand client check is outstanding | Trøjerummet 26, 29, 32 landed |
| 02 | Jersey mails 05, 06, 07, 09, 12 | needs-decision | 01 |
| 03 | Code mails 01, 02 | needs-decision | 01 |
| 04 | Text mails 03, 04, 08 | needs-decision | 01 |
| 05 | Plus mails 10, 11 | needs-decision | 01, E-mail 1.0 KIT-328 |
| 06 | Remove the old template, boards and lockup | ready | 02, 03, 04 |

Decided by Nicklas on 2026-12-01 and written into the lock, the spec and the tickets: one address is From and Reply-To (not chosen yet, so no mail invites a reply); mail 10 names no price; mail 11 shows the neutral wish jersey; mail 12 has no photo; the legal sender line is just **KitCollective**. 02 to 05 stay `needs-decision` because their Danish lines are still proposals (the list for approval is in the shared notes as `email-2-wording-for-approval.md`) and each has open points left under "Needs a decision".

Order: 01 first. 03 can run beside 02 or 04. 02 and 04 both change `mail-event.ts` and `kinds/registry.ts`, so they run one at a time. 06 is last; it does not wait for 05, because 10 and 11 have no old version to remove.

The old and the new renderer live side by side from 01 until 06: a kind moves over in its own ticket, and a kind that has not moved keeps rendering exactly as today.

"Trøjerummet 26, 29, 32" are `.scratch/trojerummet-1-0/issues/`; they are built on the unpushed branch `claude/trojerummet-notify-26-29-32`, which adds kinds 08 and 09 and changes `template/render.ts` and `template/types.ts`. Starting 01 before that branch lands means a conflict in the same files.

Status values: `ready`, `needs-decision`, `in-progress`, `done`. A `needs-decision` ticket can be built up to the approved lines; the unapproved lines stay visibly flagged (`[MANGLER: …]`, as today) until Nicklas approves them.

## Checks every ticket runs

Every ticket's "How it is checked" names its own cases. These are common:

- `cd apps/api && pnpm build && pnpm exec vitest run tests/notify.test.ts tests/bid-mails.test.ts tests/account-mails.test.ts` (plus the ticket's own test file), then `pnpm --filter @kit/api typecheck`, `pnpm format:check`, `pnpm lint:anti-slop`, `pnpm check:review-gate`.
- A picture of each changed mail beside its Paper board, from the fixture pages ticket 01 adds, in `.scratch/email-2-0/evidence/<ticket>/`. Only the mails the ticket changes.
- What the repo's checks do **not** cover: any real mail client (see the spec). Each ticket therefore opens its changed mails once by hand in Apple Mail (macOS, light and dark), Gmail web, and the Gmail app on a phone in dark, and saves one picture per client. Outlook for Windows is not available on this machine: say so in the evidence instead of claiming it.
