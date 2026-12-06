# 42 · Every Staff action opens the same sheet and ends in a toast

Status: built
Blocked by: 41
write-scope: apps/admin/src/**, .scratch/admin-operations/**, apps/api/src/admin/**, apps/api/tests/**
Stories: 94, 95, 96

## What to build
Build the lock's Sheet (right side, 440 px, question title, consequence, now and after, reason with quick reasons, confirm named after the action), Toast (one at a time, links to the audit record), Menu, Select, Segmented control and the loading Button once, and move every existing mutation onto them: Comp, revoke, demote, Hide, restore, Take-down, suspend and lift, close report, open messages, Vision improve Apply and Dismiss, ingest start, pause, resume, cancel, retry, resolve and map.

## Acceptance criteria
- [ ] One Sheet component replaces `ConfirmSheet`, `CloseReportSheet`, `GrantCompSheet`, `ResolveIssueSheet`, `MapValueSheet` and the rest; each action keeps its API call and its wording of consequence.
- [ ] Hide, suspend and close report offer three quick reasons as chips above the editable reason (the reasons are in the Notes, decided 2026-12-04). Take-down and Open messages keep a free reason only until their quick reasons are decided; flag them, do not invent any.
- [ ] Every successful action ends in a toast that links to its audit record (`/audit?…` filtered to that record). A failure keeps the sheet open with the API's sentence above the fields.
- [ ] A running action shows the loading Button and refuses a second press; this holds for exports and Fetch kits too.
- [ ] Menu, Select and Segmented control exist and are used where the moved sheets need them; native `<select>` inside the moved sheets is gone.
- [ ] If the API does not answer the new audit record's id, it is added to the responses of the moved mutations (no behaviour change otherwise).
- [ ] Follows `docs/design-system.md`, Revision 2026-12-04 (Admin 2.0); anything it does not cover is flagged on this ticket, not invented.

## Seams
Admin behaviour tests against a fake API for each moved action; API tests only where a response gains the audit record's id.

## Notes
- Quick reasons, decided by Nicklas 2026-12-04: Hide: "Not the Collector's own photo", "Offensive content", "Spam or advertising". Suspend: "Repeated reports", "Harassment in Conversations", "Fake deals". Close report: "Nothing against the rules", "Dealt with", "Duplicate report".

## State 2026-12-04

Built on 41 (#651).

Components in `apps/admin/src/components`:
- `Sheet.tsx` (was `ConfirmSheet.tsx`): from the right, 440 px, full height; the question, one paragraph of consequence, now → after (`changes`), the fields, Cancel and a confirm named after the action (`danger` only when destructive). ⌘↵ or Ctrl+↵ confirms when the confirm is on; Esc closes. While it works the confirm keeps its name and width with a spinner (`aria-busy`) and refuses a second press. The ⌘↵ hint sits beside the confirm, so the button's name stays the action's.
- `Toast.tsx`: `ToastProvider` (in the shell) and `useToast`: one toast at a time, bottom centre, five seconds, "View in audit log" linking to the Audit log filtered to the action, target type and target id (`auditHref`). No API change: the audit list already filtered by `targetId`; the Audit table now reads `audit_target_id` from the address, with a chip that drops it.
- `ReasonField.tsx`: the reason with quick reasons as chips above the editable text; `quick-reasons.ts` holds the ones decided for Hide, Suspend and Close report.
- `Select.tsx`: a labelled trigger and a list with radio marks; arrows, Enter, Esc back to the trigger, a click outside closes.

Moved onto them: Comp (its own sheet is now the shared one, confirm "Grant comp"), Staff access, revoke sessions, export (loading button), delete account, Hide and Restore, Take-down, Suspend and Lift, Close report (outcome is a Select), Open messages, Vision improve Apply and Dismiss (now behind the Sheet), ingest start (scope is a Select), pause, resume, cancel, retry, resolve and map, and the Offer (its change table is the Sheet's now → after). Each success ends in a toast with its audit link; the Offer's and Mappings' banners became toasts. A refused Offer save and a refused Vision decision now keep the Sheet open with the answer, as the lock says.

Not as written:
- Menu and Segmented control are not built here: none of the moved sheets needs them. They come with 43 (row menus) and 47 (the Ingest views), where they are used.
- No audit record id was added to any response: the Audit log filtered to action and target opens with the record on top, so the link needs none.
- Take-down's toast links to the owner's records: the API records a take-down against the user, since the jersey is gone.
- Fetch kits already showed its work and refused a second press; it is unchanged.
- "Revoke all sessions" on the Account page signs the Staff member out, so it has no toast.

Flagged: Take-down and Open messages keep a free reason until their quick reasons are decided.

Tests: `apps/admin/src/components/sheet.test.tsx` (11: Sheet, Toast, ReasonField, Select), the audit table's target filter (2), and toast, link and quick-reason assertions in the existing tests of each moved action, and the export's working state. 27 mutations, all caught.
