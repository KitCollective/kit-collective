# Staff can hide a jersey and suspend a collector

Nicklas, 2026-12-01. Status: accepted (Nicklas, 2026-12-02). Terms: **Take-down**, **Hidden by Staff**, **Suspended** in `CONTEXT.md`. Spec: `.scratch/admin-operations/spec.md`.

A collector can report another collector, but the only thing Staff can do about content is Take-down, which is permanent and destroys the evidence. Nothing stops a collector from signing in.

## Decision

1. **Hidden by Staff** is a reversible state on one UserJersey, set by Staff with a reason. Every read that omits a Private UserJersey for other collectors omits a hidden one. The owner still sees it, with a notice. It is not the owner's Jersey visibility and does not change it.
2. **Take-down keeps its definition.** It is still a permanent removal and not a hide flag. Hide is the step before it.
3. **Suspended** is a reversible state on a User, set by Staff with a reason. Sign-in is refused with a message that says so, every Auth session is revoked, mail and push stop, and pending Bids they sent or received are declined.
4. **For other collectors a suspended collector works as a blocked one does**: no profile, no UserJerseys, and the Conversation is hidden while the suspension lasts. No second visibility rule is invented.
5. Nobody can suspend themselves or the last owner.

## Consequences

- Each read that filters blocked peers or private jerseys gains the new condition; a missed one shows hidden content, so each is tested through the collector routes.
- Declined Bids stay declined when a suspension is lifted.
- The app needs a message for a suspended sign-in and a notice on a hidden own jersey, in the locale files (ADR-0094, app text).

## Note 2026-12-02

Point 3's "mail and push stop" has one exception, decided by Nicklas while building ticket 29: the sign-in code is still mailed. Typing it is how a suspended Collector learns that sign-in is refused, and the code route answers the same for any e-mail, so refusing it there would tell anyone that an address is suspended.
