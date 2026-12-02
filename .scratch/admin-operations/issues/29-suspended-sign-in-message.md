# 29 · The app tells a suspended Collector why sign-in fails

Status: draft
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
