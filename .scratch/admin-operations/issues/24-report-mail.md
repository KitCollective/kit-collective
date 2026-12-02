# 24 · Staff is mailed when a report is filed

Status: draft
Blocked by: 21
write-scope: apps/api/src/moderation/**, apps/api/src/notify/**, apps/api/tests/**, .scratch/admin-operations/**
Stories: 48

## What to build
When a report is filed, one mail goes to every Staff account with the reason, the time and a link to the report in Admin. Nothing else about the reporter or the reported Collector is in the mail.

## Acceptance criteria
- [ ] Filing a report (peer or Conversation) mails each Staff account once, through the recording mailer in tests.
- [ ] The mail names no e-mail address, handle or message text; it has the reason, the time and the Admin link.
- [ ] A failing mailer does not fail the report: the report is stored and the Collector gets their normal answer.
- [ ] A Collector who files the same report twice in a minute causes one mail, not two.

## Seams
HTTP against a real Postgres with the recording mailer adapter.

## Notes
- The recipient list is the Staff accounts, not a new setting. Milestone 8 can move it to Settings.
- The mail is to Staff, so it is in English like Admin; it is not a Collector template.
- The Admin link needs the Admin address in the API's config; if none exists, add one required variable beside the other mail links.
