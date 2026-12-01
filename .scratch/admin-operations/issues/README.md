# Admin operations: tickets

Local tickets (no Linear for now; decided 2026-12-01). Spec: `../spec.md`. Only milestone 1 is cut; later milestones are cut when the one before is done. Nicklas approved 01 to 03 on 2026-12-01; they are built. 13 was found while proving 01 and comes next: without it no Admin change saves in a browser. The rest are `draft` until he approves.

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
