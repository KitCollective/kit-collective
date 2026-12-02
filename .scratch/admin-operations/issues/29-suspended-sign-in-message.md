# 29 · The app tells a suspended Collector why sign-in fails

Status: built
Blocked by: 27
write-scope: apps/mobile/src/**, apps/mobile/app/**, .scratch/admin-operations/**
Stories: 44

## What to build
When a sign-in answers `ACCOUNT_SUSPENDED`, the app says the account is suspended and how to reach support, instead of the generic error. A live session that ends with the same code lands on the same message.

## Acceptance criteria
- [ ] Every sign-in screen (password, Apple, Google, Facebook, sign-in code) shows the message on `ACCOUNT_SUSPENDED`.
- [ ] A signed-in app whose next call answers `ACCOUNT_SUSPENDED` signs out and shows the message once.
- [ ] The text is in the locale files (ADR-0072), Danish and English, and does not say why the account was suspended.

## Seams
The app's sign-in and session code with a fake API, as the existing app tests do.

## State 2026-12-02

Built on 28 (#608), so it carries 21 to 28 until they merge.

Sign-in: `verifySignInCode`, `loginSocial` and `fetchCurrentUser` read the API's error code (`identityAuthErrorWithCode`), so `isAccountSuspendedError` knows a refusal from `ACCOUNT_SUSPENDED`. `resolveAuthErrorFeedback` answers `showSuspendedBanner` and `codeFailureFromError` answers `"suspended"`; the first-session host shows `SuspendedBanner` on the door (Google and Facebook) and on the code screen, instead of the generic toast or a wrong-code state.

Live session: every API module now calls `apiFetch` (`src/api/api-fetch.ts`) instead of `fetch`. A 401 with `ACCOUNT_SUSPENDED` tells the one listener `AuthProvider` registers; `suspendedSessionEnd` signs out and shows the message as a toast once, however many calls fail together, and is reset by the next session. The answer still goes back to the caller. A session refused at launch goes the same way, since `/me` is one of those calls.

Text: `auth.suspended` in `locales/da` and `locales/en`, a proposal for Nicklas to approve. It says the account is suspended and how to reach KitCollective, not why. It names the support address when `SUPPORT_EMAIL` is set; today it is null, so it says "Kontakt KitCollective".

Not as written in the criteria: the app has no password sign-in and no Apple button, so those screens do not exist. The sign-in code cannot reach the message today: since 28 no mail reaches a Suspended User, so a suspended Collector never gets a code to type. The code screen handles the answer if a code was mailed before the suspension.

Tests: `account-suspended.test.ts` (8). 13 mutations, all caught.
