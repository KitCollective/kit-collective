# 03 · Anyone can withdraw, and one place says who may get what

Status: draft
Milestone: 0.1 Consent is recorded, confirmed and withdrawable
Blocked by: 02
write-scope: packages/api-contract/src/**, apps/api/src/waitlist/**, apps/api/src/notify/**, apps/api/tests/**, apps/web/src/pages/**, apps/web/src/scripts/**, .scratch/waitlist-consent/**
Stories: spec § Two kinds of signup, § Open and click tracking

## What to build
A signed, non-expiring link opens `/nyhedsbrev/afmeld#<token>`; its button posts to `POST /v1/newsletter/unsubscribe`, which appends `withdrawn`. One consent-state module answers, from the ledger and the row, whether an address may get the launch mail, the newsletter, and be tracked. Newsletter ticket 04 reads it.

## Acceptance criteria
- [ ] Confirmed new signup: launch mail, newsletter and tracking.
- [ ] Old signup: launch mail only, never tracked; its withdrawal appends `withdrawn` with purpose `launch`.
- [ ] Unconfirmed new signup: nothing.
- [ ] Withdrawal stops all three at once; only a new confirmed request restores them.
- [ ] State comes from the latest `confirmed`, `withdrawn` or `suppressed` event only; a later `requested` or `confirmation_sent` changes nothing, including which text version decides tracking.
- [ ] Tracking is allowed only if the confirmed text version names it.
- [ ] A repeated or forged unsubscribe is handled: repeated is harmless, forged is refused.
- [ ] The confirmed page offers withdrawal.
- [ ] Follows `.scratch/waitlist-consent/spec.md` and `copy.md`; anything they do not cover is flagged on this ticket, not invented.

## Seams
The consent-state module and the unsubscribe endpoint over HTTP against a real Postgres.
