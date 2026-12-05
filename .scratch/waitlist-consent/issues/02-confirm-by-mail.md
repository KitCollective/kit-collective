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
