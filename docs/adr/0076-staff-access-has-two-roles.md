# Staff access has two roles

Nicklas, 2026-12-01. Status: proposed. Supersedes in part ADR-0018, which made Staff access a binary grant and left scoped roles for later. Terms: **Staff access** in `CONTEXT.md`.

## Decision

1. `User.role` has three values: `user`, `support`, `admin`. No parallel grant column and no second login; that part of ADR-0018 stands.
2. **Owner** is the stored value `admin`. No existing account changes.
3. **Support** reads everything in Admin except the Waitlist, and may moderate (reports, Hide, Suspend, Take-down), grant and end Comp, and revoke a collector's Auth sessions.
4. **Only an owner** may change Staff access, the Offer and settings, start ingest jobs, delete a collector, and read or export the Waitlist.
5. A route declares the least role it needs, and the API refuses with 403. The SPA hides or disables what the role cannot use, but the rule is in the API.
6. The guards stay: nobody demotes themselves, and the last owner cannot be demoted.

## Consequences

- Every admin route needs a declared role; one without a declaration is refused rather than open.
- `support` is a new enum value, so clients that parse `User.role` must accept it before the first support account exists.
