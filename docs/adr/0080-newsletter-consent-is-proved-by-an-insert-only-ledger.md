# Newsletter consent is proved by an insert-only ledger

Nicklas, 2026-12-04. Status: accepted. Terms: **Waitlist signup**, **Newsletter consent**, **Consent ledger** in `CONTEXT.md`. Effort: `.scratch/waitlist-consent/`.

The waitlist collected e-mails for the launch only. A signup now also asks for the newsletter, and we must be able to prove who agreed to what, when and where, for as long as we use the consent and for two years after.

## Decision

1. **One consent.** Signing up on the waitlist asks for the newsletter, launch notice included. It counts only once confirmed from a mail (double opt-in).
2. **The ledger is the truth.** `marketing_consent_event` holds one row per event. The state of an address is its latest `confirmed`, `withdrawn` or `suppressed` event per purpose; with none there is no consent, and `requested` and `confirmation_sent` change nothing, so a repeat signup undoes neither a confirmation nor a withdrawal. A later request does not change which text version decides tracking. No status column is kept.
3. **Insert only, enforced by the database.** A trigger refuses `UPDATE`, `DELETE` and `TRUNCATE`. The one exception will be the retention job, which a later migration opens for deletes only.
4. **The e-mail is the subject.** No foreign key to `waitlist_signup` or `user`, so deleting either keeps the proof.
5. **Texts are immutable versions in the repo** (`packages/domain/src/consent.ts`). A row and its events carry the version id; a test fails if a published version changes.
6. **No IP address and no user agent** are stored with a consent event.

## Considered options

- *A status column on `waitlist_signup`*: simpler to read, but it overwrites the history that is the proof.
- *Consent texts in the database*: editable without a deploy, which is what proof must not be.
- *Keeping the IP address as proof*: the Ombudsman's guidance says an IP address is not sufficient proof, so it would be personal data without a use.

## Consequences

- Signups made before the new text keep a null version, get no events and may get the launch mail only.
- Removing an address from the ledger on request is not possible while the proof must be kept; the retention job removes it when the period ends.
