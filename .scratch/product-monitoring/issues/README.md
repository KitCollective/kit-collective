# Product monitoring: tickets

Local tickets (Linear is not used). Spec: `../spec.md`, approved 2026-12-04. Decisions: `../decisions.md`, ADR-0078. A milestone is cut when the one before is done, but Milestones 1 and 2 have no edge between them and may run side by side.

## Milestone 1: Errors are reported

| Ticket | What it adds | Blocked by |
| --- | --- | --- |
| 01 | The API reports its errors to Sentry, without personal data | none |
| 02 | The app reports its crashes to Sentry, with readable stacks | none |
| 03 | Error data follows the account; production errors e-mail Nicklas | 01, 02 |

Demo: a forced error on staging appears in Sentry with our source line and no personal data, and a forced production-tagged error sends the e-mail.

## Milestone 2: Product events, with consent

| Ticket | What it adds | Blocked by |
| --- | --- | --- |
| 04 | The Event catalogue, and a saved jersey as the first Product event | none |
| 05 | The app's analysis gate: screens and the add-a-jersey steps after a yes | 04 |
| 06 | Consent withdrawal and deletion delete the PostHog person; the consent text | 04 |
| 07 | The rest of the business events from Nest | 04 |
| 08 | The rest of the UI events from the app | 05 |

Demo: on staging, a Collector who says no sends nothing; one who says yes adds a jersey and the five steps and `jersey_saved` appear in PostHog; withdrawing deletes the person.

## Milestone 3: Product health in Admin

| Ticket | What it adds | Blocked by |
| --- | --- | --- |
| 09 | Product health: the top production errors | 01, Admin ticket 43 |
| 10 | Product health: drop-off per step and searches with no result | 09, 05, 08 |

Demo: Product health lists a forced error and the drop-off from Milestone 2's demo. Overview's numbers and Settings → Connections land with Admin Milestones 5 and 8.

## Steps only Nicklas can take
- Create the Sentry organisation (EU) with an API and an app project, and the PostHog EU projects per lane; put the DSNs, keys and tokens into Coolify, EAS and CI (01, 02, 04).
- The alert rule in Sentry and the 12-month retention in PostHog (03, 06).
- Approve the Danish consent text and the privacy policy sections, and publish the privacy policy: the app's link to it is still empty (03, 06).
