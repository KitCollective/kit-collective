# 52 · Login and reset are the new card and tell a non-Staff account so

Status: built
Blocked by: 41
write-scope: apps/admin/src/**, .scratch/admin-operations/**, packages/api-contract/src/admin/**, packages/api-contract/src/index.ts, apps/api/src/admin/**, apps/api/tests/**, apps/api/src/identity/**
Stories: 97, 98, 99

## What to build
The login, reset and verify pages become the lock's 400 px card: lockup, "Sign in to Admin", e-mail, password with "Forgot it?", Sign in, then Google and Facebook.

## Acceptance criteria
- [ ] A Collector without Staff access who signs in is told "This account has no Staff access" and is not let in.
- [ ] A reset request answers the same sentence whether or not the address exists (an API test proves the bodies are equal).
- [ ] One error message above the fields; focus moves to the first field with an error.
- [ ] The Account page moves into the new shell.
- [ ] Follows `docs/design-system.md`, Revision 2026-12-04 (Admin 2.0); anything it does not cover is flagged on this ticket, not invented.

## Seams
`/v1/identity` reset over HTTP; Admin behaviour tests against a fake API.

## State 2026-12-04

Built on 41, 42 and 43 (all on `development`).

Cards (`apps/admin/src/pages`): `LoginPage`, `ResetRequestPage`, `ResetCompletePage` and `VerifyPage` keep the 400 px card on `fill.secondary` with the lockup. Sign in reads "Sign in to Admin": E-mail, Password with "Forgot it?" (to `/reset`) beside its label, Sign in, then Continue with Google and Continue with Facebook. The old "Forgot password · Verify email" line is gone; Verify is still reached from its e-mail link. Reset is the same card with one field and answers "If an account exists for that e-mail, a reset link is on its way." whatever the address.

Messages: each card shows one message above its fields (`role="alert"`), and the field it is about gets `aria-invalid`, is described by it, and takes focus. The cards check themselves before sending (`noValidate`): an empty e-mail, password or code, and a new password under 8 characters, each name the first such field. A refused sign-in marks the e-mail. On Sign in, what just went wrong replaces "Your session has ended"; the throttle stays a warning and marks no field. `components/card-message.ts` holds the shared message, field marks and focus.

Staff access: `AuthProvider` refuses a session whose User is not `admin` with "This account has no Staff access", for e-mail and for Google or Facebook, keeps nothing, and ends the session the API opened (`POST /v1/identity/logout` with that Bearer) so it does not outlive the refusal. `LoginPage` takes the social id-token requester as a prop so the behaviour test can pass its own.

Account (`AccountPage.tsx`): a record-page header in the shell: "Account", the signed-in Staff member as a person cell (initials in ink, handle over e-mail) with a neutral "Staff" pill, and Revoke sessions on the right as a secondary button in danger text (the danger fill stays on the sheet's confirm). Auth events is one hairline-topped section below it.

API: no change. `/v1/identity/password-reset` already answered the same; `apps/api/tests/admin-login-card.test.ts` proves the status, raw body, content type and length are byte-equal for a Staff address, a Collector address and an unknown one, and that a Collector signs in as `user` and their session ends on logout.

Not as written (flag for the lock):
- The lock names Google and Facebook but not their button style; the existing secondary and tertiary buttons stay. The lock's Secondary is "white, hairline border", while the shared `.btn-secondary` is still the grey fill.
- The lock says reset is "the same card with one field"; the second step (code and new password) has two fields and is not drawn. Kept as is.
- The Account page has no right rail: the lock's record page has one, but names no details for Account. Not invented.
- Messages for empty fields ("Enter your e-mail.", "Enter the code from the e-mail.", "Use at least 8 characters.") are not in the lock; they follow the cards' existing English tone.

Tests: `apps/admin/src/pages/login-card.test.tsx` (20) and `account-page.test.tsx` (2) against a fake API; `apps/api/tests/admin-login-card.test.ts` (2). 34 mutations; all caught but one equivalent (the focus guard on a message with no field).
