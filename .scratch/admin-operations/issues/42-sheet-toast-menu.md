# 42 · Every Staff action opens the same sheet and ends in a toast

Status: draft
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
