# Admin operations: tickets

Local tickets (no Linear for now; decided 2026-12-01). Spec: `../spec.md`. A milestone is cut when the one before is done. Milestone 1 (01 to 13) is merged on `development` (2026-12-02). Milestone 2 (14 to 20) is merged on `development` (2026-12-02). Milestone 3 (21 to 33) is merged on `development` and its demo held (2026-12-04). Milestone 4 (34 to 40) is merged on `development` and its demo held (2026-12-04). Milestone 9 (41 to 53) is drafted; Nicklas chose it before Milestones 5 to 8 (2026-12-04), so every later page is built once in the new shell.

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

## Milestone 3: Moderation (merged)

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

ADR-0074 is accepted (2026-12-02). ADR-0075 is accepted (2026-12-03). Milestone 3 is done when the demo holds: a report filed from a foreign jersey shows in Reports with the jersey; Staff opens the report, reads the reported Conversation with a reason, hides the jersey and suspends the Collector; the reporter no longer finds either; every step is in the Audit table; the report is closed as actioned.

Each new action and target type joins the closed lists from ticket 14: `report.closed`, `user_jersey.hidden`, `user_jersey.restored`, `user.suspended`, `user.suspension_lifted`, `user.deleted`, `user.exported`, `conversation.read`; target types `report`, `user_jersey`, `conversation`.

The demo held on 2026-12-04, in a browser against the API on `development`: both reports showed in Reports, Staff read the reported Conversation with a reason, hid the jersey and suspended the Collector; the reporter then found neither the jersey, the Collector nor the Conversation, and the suspended Collector's sign-in was refused; both reports were closed as actioned, and the Audit table held each step with its reason. Before collectors rely on it, the privacy policy says who can read messages (ADR-0075).

## Milestone 4: Ingest in Admin

| Ticket | What it adds | Blocked by |
| --- | --- | --- |
| 34 | An Ingest place: jobs and the credit budget | none |
| 35 | A job's items; pause, resume, cancel and retry, audited | 34 |
| 36 | Start a job for clubs or a season range, with a dry run, audited | 34 |
| 37 | Ingest issues, and Resolve with a resolution, audited | 34 |
| 38 | Coverage per club, and start a job from a row | 34, 36 |
| 39 | Mappings: every source value and what it means | 37 |
| 40 | Map a value; the pages it blocked are parsed again | 39 |

Proposed order: 34, then 35, 36 and 37 one at a time (all three add to the same admin ingest controller and the Ingest page), then 38, then 39 and 40.

Decided 2026-12-04: Ingest is a third place beside Master Data and User Data until Milestone 9's shell; a dropped value is a mapping marked dropped, not a list of its own. The signed machine API (`/v1/ingest`) does not change: Admin calls the same Ingest service. ADR-0072 still reads "proposed" though its code is merged; Nicklas decides whether to accept it.

Milestone 4 is done when the demo holds: Staff starts a job for one club from Admin after a dry run, pauses and resumes it, resolves one issue and maps one unmapped value; every step is in the Audit table.

New actions and target types for the closed lists: `ingest_job.started`, `ingest_job.paused`, `ingest_job.resumed`, `ingest_job.cancelled`, `ingest_job.retried`, `ingest_issue.resolved`, `ingest_mapping.saved`; target types `ingest_job`, `ingest_issue`, `ingest_mapping`.

All seven tickets are built (2026-12-04). Milestone 8's story 79 (map a value once) is met by 39 and 40. Sponsors and Kit type values are left out of the mappings (no issue waits on them); a manufacturer alias set by a mapping has no Admin page to show on yet.

The demo held on 2026-12-04, in a browser against the API with #642's code and a local database: a dry run for Inverness Caledonian Thistle from Coverage (2 pages, 2 credits), the job started, paused and resumed, an issue resolved with a resolution, and an unmapped competition mapped (1 issue resolved, 1 page queued to parse again, 0 credits); the Audit table held all five steps. It found that the Issues list failed as soon as the image worker had raised an issue (its stage `image` was missing from the domain list), that a job's stop reason showed as its stored code, and that the budget's active jobs did not count a reparse a mapping had queued; all three are fixed after the milestone.

## Milestone 9: Admin 2.0 shell and the pages that exist today

Design lock: `docs/design-system.md`, Revision 2026-12-04 (Admin 2.0), locked by Nicklas in `/to-design` (#646). No ticket starts before it is merged.

| Ticket | What it adds | Blocked by |
| --- | --- | --- |
| 41 | The new shell: a left rail with every place, the open-report count, the old shell gone | none |
| 42 | One sheet, toast, menu, select and segmented control; every Staff action moved onto them | 41 |
| 43 | The shared data table, starting with Collectors | 41, 42 |
| 44 | Filters with counts per column | 43 |
| 45 | Reports and Conversations on the table and record pages | 42, 43 |
| 46 | A Collector's page and the Jerseys list | 42, 43 |
| 47 | Clubs, competitions, players and the Ingest views on the table | 43 |
| 48 | Vision Matcher: misses in plain words, proposals ranked | 42, 43 |
| 49 | Security: sign-ins and detections, a decision per detection | 42, 43 |
| 50 | Offer: what a change touches, now and after with a reason | 42 |
| 51 | Find (⌘K) | 41 |
| 52 | Login and reset as the new card; a non-Staff account is told so | 41 |
| 53 | The old shell's pieces deleted, the Audit log on the table, the demo | 43 to 52 |

Proposed order: 41, then 42 and 43 one at a time (both touch every page), then 44 to 52 (each its own place; 51 and 52 can run beside the others), then 53.

To settle before build:
- 41 moves the chrome of every page at once and deletes the old shell; the page bodies follow ticket by ticket. The lock's rollout line reads as if a page moves whole; Nicklas confirms this reading.
- 42's quick reasons per moderation action (a proposal is in the ticket).
- 46 keeps tables where the prototype shows 3:4 photo cards and a timeline; those need a short `/to-design` Gap first.

Milestone 9 is done when the demo holds: Find opens a Collector; Collectors filtered to trials and sorted by join date; a Vision miss read in plain words and a proposal applied; the Offer asks before it changes; every page runs in the new shell on the shared table, and the old shell is gone.
