# 04 · Unconfirmed signups and old proof are deleted on time

Status: draft
Milestone: 0.1 Consent is recorded, confirmed and withdrawable
Blocked by: 03
write-scope: packages/db/**, apps/api/src/waitlist/**, apps/api/tests/**, .scratch/waitlist-consent/**
Stories: spec § Consent ledger

## What to build
A scheduled job, the only thing allowed to delete from the ledger. It removes requests never confirmed after 30 days, and proof 2 years after last use.

## Acceptance criteria
- [ ] After 30 days an unconfirmed request, its tokens and its new-style waitlist row are gone.
- [ ] An old row with an unconfirmed new request keeps the row and loses the request.
- [ ] Proof for a confirmed or withdrawn address stays until 2 years after the last send or withdrawal.
- [ ] Any other delete or update on the ledger still fails.
- [ ] Follows `.scratch/waitlist-consent/spec.md` and `copy.md`; anything they do not cover is flagged on this ticket, not invented.

## Seams
The job run with a fixed clock against a real Postgres.

## Notes
- Must be live within 30 days of ticket 06 going live.
- Deleting old signups after the launch mail belongs with the launch, not here.
