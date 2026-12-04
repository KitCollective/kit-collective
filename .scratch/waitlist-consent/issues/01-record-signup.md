# 01 · A signup under the new text is recorded in the consent ledger

Status: built, in review (PR into `development`; not merged or deployed)
Milestone: 0.1 Consent is recorded, confirmed and withdrawable
Blocked by: none
write-scope: packages/db/**, packages/domain/src/**, packages/api-contract/src/**, apps/api/src/waitlist/**, apps/api/tests/**, CONTEXT.md, docs/adr/**, .scratch/waitlist-consent/**

## What to build
`waitlist_signup` gets a nullable `consent_text_version`. `marketing_consent_event` is added, insert only, with the columns in the spec. The approved consent text lives in the repo as an immutable version (`newsletter-da-1`). `POST /v1/waitlist` takes an optional `textVersion`; with it, it writes the row and appends `requested`. `CONTEXT.md` gets the new **Waitlist signup**, **Newsletter consent** and **Consent ledger**, and an ADR records the ledger.

## Acceptance criteria
- [x] A signup with a known version stores it on the row and appends exactly one `requested` with surface and version.
- [x] A signup without a version behaves as today: null version, no event.
- [x] An unknown version is a 400; known and unknown addresses get the same 204.
- [x] An old row that signs up again keeps its null version and gets a `requested` event.
- [x] `UPDATE` and `DELETE` on the ledger fail in the database.
- [x] A test fails if a published text version changes.
- [x] No IP address or user agent is stored.
- [x] Follows `.scratch/waitlist-consent/spec.md` and `copy.md`; anything they do not cover is flagged on this ticket, not invented.

## Seams
`POST /v1/waitlist` over HTTP against a real Postgres (prior art: `apps/api/tests/waitlist.test.ts`).

## Notes
- Next migration on `origin/development` at cutting time: 0076.

## Evidence (2026-12-04)

| Criterion | Shown by |
| --- | --- |
| Known version stored, one `requested` with surface and version | `apps/api/tests/waitlist-consent.test.ts`: "stores the version on the row and appends one requested event" |
| No version: null, no event | same file: "stores a signup without a version as a launch-only one" |
| Unknown version 400; same 204 for known and unknown | "rejects an unknown version and stores nothing", "answers a known and an unknown address the same way" |
| Old row keeps null and gets `requested` | "keeps an old row's null version when it signs up again, and records the request" |
| `UPDATE` and `DELETE` fail in the database | "refuses UPDATE / DELETE / TRUNCATE on the Consent ledger" |
| A changed published version fails a test | `apps/api/tests/consent-text-versions.test.ts` (seen red before the fingerprint was recorded) |
| No IP address or user agent | "stores neither the IP address nor the user agent" |

## Flags: not covered by the spec or copy

1. A `textVersion` from a `source` other than `hero` or `closing` is a 400: the ledger's surfaces name only those two forms. A signup without a version still takes any source.
2. `consentText` in `newsletter-da-1` ends at "tilbage."; the **Privatliv** link after it is stored beside it.
3. The confirmation mail footer (legal name, CVR, address) is not part of the version: the facts are still missing. Ticket 02 adds it.
4. `request_id` is required and `text_version` may be null. A later event without a request (an old signup's withdrawal, ticket 03) needs a new request id.
5. `TRUNCATE` on the ledger is refused too.
6. Every versioned signup appends `requested`, also a repeat. The per-address mail limits are ticket 02.
7. The version is pinned from now on. If legal review changes the text, add a new version; replacing `newsletter-da-1` is only safe if the form never showed it, and needs the fingerprint changed on purpose.
8. Ticket 03 must decide whether a confirmed version names tracking, but its write-scope leaves out `packages/domain`, where the versions live.
9. The migration is 0077, not the number in the notes above: KitCollective/kit-collective#665 merged first with the earlier one. The ADR is 0080 because KitCollective/kit-collective#668 uses 0079.
10. Resolved: read literally, "latest event" let a repeat signup make a confirmed, withdrawn or suppressed address look merely requested. Nicklas decided the rule on 2026-12-04; see spec.md § Consent ledger and tickets 02 and 03.
