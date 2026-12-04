# Admin operations: tickets

Local tickets (no Linear for now; decided 2026-12-01). Spec: `../spec.md`. A milestone is cut when the one before is done. Milestone 1 (01 to 13) is merged on `development` (2026-12-02). Milestone 2 (14 to 20) is merged on `development` (2026-12-02). Milestone 3 (21 to 33): 21 to 29 and 32 are merged on `development` (2026-12-04); 30 and 31 are built on their own branches.

## Milestone 1: Admin is correct (merged)

| Ticket | What it fixes | Blocked by |
| --- | --- | --- |
| 01 | Comp never overwrites a paid plan | none |
| 02 | The last Staff account cannot be demoted | none |
| 03 | A failed Take-down changes nothing; bidders are told | none |
| 04 | Collectors and jerseys page | none |
| 05 | Auth events page; reading security does not write | none |
| 06 | Master data lists page; only real filters | none |
| 07 | Vision improve states and paging | none |
| 08 | Session expiry, sign out, errors | none |
| 09 | Search per table, URL state, loading | 04, 05, 06, 07, 08 |
| 10 | Offer asks before saving | 08 |
| 11 | Fetch kits in the background | 06 |
| 12 | Build needs an API address | none |
| 13 | A browser may PATCH and DELETE | none |

Proposed order: 01, 02, 03, then 08, 04, 05, 07, 06, then 10, 09, 11, 12. Tickets whose write-scope overlaps run one at a time: 02, 03 and 04 share the collection service; 04, 05 and 07 share the Collectors page; 08 touches every page.

Not cut: story 25 (remove Pin, Notifications and Help). `docs/design-system.md` places them in the admin header, so it goes with the Milestone 9 design lock.

## Milestone 2: Staff audit log (merged)

| Ticket | What it adds | Blocked by |
| --- | --- | --- |
| 14 | The audit record, its read route, and the first action (role change) | none |
| 15 | Comp and Offer audited | 14 |
| 16 | Take-down needs a reason and is audited | 14 |
| 17 | Staff revoke audited and shown in the Collector's Auth events | 14 |
| 18 | Vision decisions and Fetch kits audited | 14 |
| 19 | Audit table in Admin | 14 |
| 20 | Staff actions on the Collector drill | 14 |

Proposed order: 14, then 15, 16 and 17 one at a time (all three change the collection routes), with 18 beside them, then 19 and 20 (both read the same route; 19 and 20 touch different pages). Every Staff mutation that exists today is in 14 to 18 except refreshing Sentinel detections, which 18 leaves out and says why. Milestone 2 is done when the demo holds: a Take-down with a reason appears in the Audit table and on the Collector drill with actor and before and after.

## Milestone 3: Moderation

| Ticket | What it adds | Blocked by |
| --- | --- | --- |
| 21 | Reports table, report states and Close, audited | none |
| 22 | A report from a jersey names the jersey (API and app) | 21 |
| 23 | Report drill, and the open count in the shell | 21 |
| 24 | Staff is mailed when a report is filed | 21 |
| 25 | Hide and restore a jersey, hidden in every Collector read | 21 (ADR-0074 accepted) |
| 26 | The owner sees a notice on a hidden jersey (app) | 25 |
| 27 | Suspend and lift; sign-in and sessions refused | 21, ADR-0074 |
| 28 | A suspended Collector is gone for others; Bids declined; mail and push stop | 27 |
| 29 | The app says why a suspended sign-in fails | 27 |
| 30 | Staff deletes a Collector, through the self-delete | none |
| 31 | Staff exports a Collector's data, through the self-export | none |
| 32 | Conversations table and drill without message text | 21 |
| 33 | Open a reported Conversation's messages, with a reason | 32, ADR-0075 |

Proposed order: 21, then 23 and 24 beside 30 and 31, then 25, 27 and 28 one at a time (all three change Collector reads or the identity routes), then 22, 26 and 29 (the app), then 32 and 33.

ADR-0074 is accepted (2026-12-02). Before 33 starts, Nicklas accepts ADR-0075 (proposed). Milestone 3 is done when the demo holds: a report filed from a foreign jersey shows in Reports with the jersey; Staff opens the report, reads the reported Conversation with a reason, hides the jersey and suspends the Collector; the reporter no longer finds either; every step is in the Audit table; the report is closed as actioned.

Each new action and target type joins the closed lists from ticket 14: `report.closed`, `user_jersey.hidden`, `user_jersey.restored`, `user.suspended`, `user.suspension_lifted`, `user.deleted`, `user.exported`, `conversation.read`; target types `report`, `user_jersey`, `conversation`.
