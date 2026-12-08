# 02 · A signup is confirmed from a mail

Status: draft
Milestone: 0.1 Consent is recorded, confirmed and withdrawable
Blocked by: 01
write-scope: packages/db/**, packages/api-contract/src/**, apps/api/src/waitlist/**, apps/api/src/notify/**, apps/api/tests/**, apps/web/src/pages/**, apps/web/src/scripts/**, .scratch/waitlist-consent/**
Stories: spec § Double opt-in

## What to build
A `requested` signup gets the approved confirmation mail with a single-use link to `/nyhedsbrev/bekraeft#<token>`. The page's button posts to `POST /v1/newsletter/confirm`, which appends `confirmed`.

## Acceptance criteria
- [ ] One request sends one mail and appends `confirmation_sent`; the mail repeats the exact consent text of the version and has no marketing content.
- [ ] Only the token hash is stored; the token lasts 7 days.
- [ ] Opening the page changes nothing; pressing the button confirms; a second press shows confirmed.
- [ ] An expired or unknown token shows the "link no longer works" state.
- [ ] Per address: at most 1 mail per hour and 3 per 30 days; none to a confirmed or `suppressed` address. The signup answer does not change.
- [ ] A repeat signup changes no consent state: a confirmed address stays confirmed, and a withdrawn one stays withdrawn until the new request is confirmed.
- [ ] The confirmation mail is not tracked.
- [ ] Follows `.scratch/waitlist-consent/spec.md` and `copy.md`; anything they do not cover is flagged on this ticket, not invented.

## Seams
The signup and confirm endpoints over HTTP with the recording mailer; the page by hand in a browser (`apps/web` has no test setup).

## Notes
- The link base comes from configuration; the canonical domain is still open.
- The mail and the page need a look from the design pass (see README).

## Flags: API half (not covered by the spec or copy)

1. The mail has no headline, supporting line or reason line: the copy has none, and the E-mail 2.0 headlines are twelve pre-rendered images. It is built as lockup, rail, text, button, closing line and footer in the 2.0 colours (`renderPlainMail`). It needs the design pass.
2. The footer conflicts with the e-mail lock: Revision 2026-12-01 makes the legal sender line the one word **KitCollective**, copy.md asks for legal name, CVR and address. This mail prints `EMAIL_LEGAL_LINE`. While that is unset, blank or the placeholder itself, no confirmation mail is sent (review 2026-12-07); the name is listed in `.env.example`.
3. Tracking: the API sends no SES configuration set and marks both links `ses:no-track`. A default configuration set on the sender identity in AWS would still apply and could add an open pixel. Not verified: check the SES account before production.
4. A used link on an address that was withdrawn or suppressed afterwards answers `expired`. So does an unused link whose request is older than the withdrawal or suppression; only a newer request undoes either. The expired page invites a new signup, which sends nothing to a suppressed address.
5. A second link for an address already confirmed under the same text version answers `confirmed` and appends nothing.
6. `confirmation_sent` carries the surface of its request.
7. The confirm cap is 20 presses per IP per 15 minutes, with no environment override. The API configures no `trustProxy`, so behind a proxy this cap and the signup cap may count the proxy's address. Not verified on a deployed lane.
8. The mail is sent in-process after the signup is answered: a restart during the send loses it, and nothing retries. A send that times out counts as not accepted; if SES delivered it anyway, its link answers `expired`.
9. A Suspended User gets no confirmation mail (ADR-0074) and no `confirmation_sent`.
10. `WEB_BASE_URL` (https, http only for localhost) must be set on each lane; unset, no mail is sent. Without `CONSENT_MAIL_ENABLED=true`, `MAILER_ADAPTER=ses` or `EMAIL_LEGAL_LINE` nothing is sent: no link, no `confirmation_sent`, nothing counted against the address, and a log line `newsletter-confirm NOT SENT` names the reason. The ledger has no event of its own for this: a `requested` without `confirmation_sent` is the mark. Signups made while any of these or `WEB_BASE_URL` was missing are never mailed later.
11. For ticket 03: whatever appends `withdrawn` or `suppressed` should take the same per-address lock (`lockAddress`). For ticket 04: the purge must delete the `marketing_consent_token` rows of purged requests too.
12. `/privatliv`, which the mail footer and the consent text link to, does not exist yet (ticket 05, needs the company facts and Nicklas' approval of the text). Until it does, the link answers 404. So the mail is behind `CONSENT_MAIL_ENABLED`, off unless it is exactly `true` (decided 2026-12-07); set it only once `/privatliv` exists and `EMAIL_LEGAL_LINE` is set. The code does not check that the page answers.

## Flags: web half

1. The Confirmed state's "Meld fra" button is not rendered; ticket 03 builds it. The approved Confirmed text already mentions a link in every mail, which also depends on 03.
2. copy.md has no technical-failure text. The page reuses the waitlist strings; the "too many" one is worded for signups and needs a yes or its own text.
3. A 400 shows "link no longer works", on the assumption that it means a cut-off token.
4. copy.md has no heading, page title or sending text: hidden `h1` "KitCollective", title "KitCollective: Bekræft tilmelding"; the button only dims while sending.
5. Without JavaScript the button stays disabled with no explanation.
6. The confirm endpoint is derived from `PUBLIC_WAITLIST_ENDPOINT`, which must end in `/v1/waitlist`; the web origin must be in `CORS_ALLOWED_ORIGINS`.
7. Not tried: the fragment through the host's trailing-slash redirect on a deployed site, Safari, Firefox, a screen reader.
8. Design pass: placement on desktop, centred long text, no headline or footer, the error colour is not a token.

