# Waitlist newsletter consent: tickets

Local tickets (Linear is not used). Spec: `../spec.md`, copy: `../copy.md`, approved 2026-12-04. Ticket 01 is built; the others are drafts. This is Milestone 0 of `.scratch/newsletter/`.

## Milestone 0.1: Consent is recorded, confirmed and withdrawable

| Ticket | What it adds | Blocked by |
| --- | --- | --- |
| [01](01-record-signup.md) | A signup under the new text is recorded in the ledger | none |
| [02](02-confirm-by-mail.md) | A signup is confirmed from a mail | 01 |
| [03](03-withdraw-and-eligibility.md) | Anyone can withdraw, and one place says who may get what | 02 |
| [04](04-retention.md) | Unconfirmed signups and old proof are deleted on time | 03 |

Demo: On staging, a signup with the text version gets a mail, confirms with the button, withdraws again, and the ledger shows each step.

## Milestone 0.2: The landing page asks for consent

| Ticket | What it adds | Blocked by |
| --- | --- | --- |
| [05](05-privacy-page.md) | The privacy page exists | none to draft |
| [06](06-landing-consent.md) | Both forms ask with the approved text | 03, 05 |

Demo: On the live landing page, a new signup ends as confirmed consent.

Order: 06 is what stops the loss of signups, so 01, 02, 03, 05 and 06 come first. Newsletter ticket 04 (launch mail) needs 03; newsletter ticket 14 (welcome flow) needs 06.

## Steps only Nicklas can take
- Give the legal name, CVR, postal address and contact address (05).
- Pick `kitcollective.dk` or `kitcollective.app`, and the confirmation sender (02, 05).
- Confirm that production SES can send to any address (before 06).
- Run a design pass (`/to-design`) for the hero text, the confirm and unsubscribe pages and the confirmation mail (02, 06).
- Get a lawyer to read the bundled consent, the privacy page, and whether earlier hero signups may get the launch mail (before 06 goes live).
