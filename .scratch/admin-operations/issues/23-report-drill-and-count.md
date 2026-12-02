# 23 · A report drill, and the open count in the shell

Status: draft
Blocked by: 21
write-scope: packages/api-contract/src/admin/**, apps/api/src/moderation/**, apps/api/src/admin/**, apps/api/tests/**, apps/admin/src/**, .scratch/admin-operations/**
Stories: 35, 36

## What to build
`GET /v1/admin/reports/:id` and a report drill in Admin: the report, the reported Collector's public profile facts, their non-private UserJerseys, and earlier reports about them. The open count shows in the shell.

## Acceptance criteria
- [ ] The drill shows reason, reporter, time and status, and the Close action from 21.
- [ ] The reported Collector's facts are the public ones a Collector sees on a Peer profile (handle, avatar, city when shown), not e-mail or phone.
- [ ] Their UserJerseys are the ones another Collector could see; Private ones are not listed.
- [ ] Earlier reports about the same Collector are listed newest first with status, each linking to its drill.
- [ ] The open count shows on the User Data entry and the Reports chip, and updates after a close without a reload. Zero shows nothing.
- [ ] 404 for an unknown report; 401 and 403 as every admin route.

## Seams
HTTP against a real Postgres; Admin behaviour tests against a fake API.

## Notes
- The count is a read of `total` with `status=open, limit=1`, not a new route, unless that proves too slow.
- Where the count sits is a design-system gap; flag it.
