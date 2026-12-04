# 16 · A Take-down needs a reason and is audited

Status: merged on development 2026-12-02
Blocked by: 14
write-scope: apps/api/src/admin/admin-collection*.ts, apps/api/src/collection/**, packages/api-contract/src/admin/collectors.ts, packages/domain/src/**, apps/admin/src/pages/CollectorJerseyDrillPage.tsx, apps/admin/src/components/**, apps/admin/src/styles/admin.css, .scratch/admin-operations/**
Stories: 27, 28

## What to build
`DELETE …/jerseys/:jerseyId` requires a reason. The Take-down Sheet in Admin asks for it, and the record holds it. The owner's mail already prints a reason; it now always has one.

## Acceptance criteria
- [x] A Take-down without a reason, or with only spaces, is 400 and changes nothing.
- [x] The Take-down Sheet has a required reason field, sends it, and keeps the Sheet open with the message on a refusal.
- [x] The record holds the reason and, as before, what identifies the UserJersey (club, season, type), with the owner as target. No photo bytes or keys.
- [x] The record is written in the row transaction. A failed Take-down (ticket 03) writes no record.
- [x] Owner's own delete writes no Staff record.

## Seams
`packages/api-contract` `/v1` over HTTP (existing); the Sheet with a behaviour test against a fake API.

## Notes
- The reason field's label and placement are not in the design lock; flag it, do not invent a list of reasons (the reason list comes with Milestone 3).

## State 2026-12-02

Built. The reason is required (1 to 500 characters after trimming); a missing one is 400 with "Give a reason for the take-down, up to 500 characters." The action is `user_jersey.taken_down`, with the owner as target, before `{ userJerseyId, club, season, type }`, after null, and the reason.

`deleteUserJersey`, shared with the owner's own delete, takes an optional `alongside` that runs in the transaction that deletes the rows. Take-down records through it; the owner's delete passes nothing. So a failed photo delete or row delete writes no record, and a record that cannot be written leaves the jersey and its photo bytes as they were.

In Admin the Take-down Sheet has a required Reason field; Take down stays off while it is empty or only spaces. A refusal keeps the Sheet open with the message inside it and the reason kept. `ConfirmSheet` gained `confirmDisabled`. The textarea style in a Sheet and the field's place are not in the design lock.

The owner's mail keeps its `[MANGLER: årsag]` fallback in the template; with a required reason it is no longer reached from Take-down.

Tests in `admin-take-down-mail.test.ts` and `take-down-reason.test.tsx`; the five Take-downs in `admin-collection.test.ts` now send a reason. Checked in a browser against the real API: the reason reached the record.
