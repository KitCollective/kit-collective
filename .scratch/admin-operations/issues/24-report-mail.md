# 24 · Staff is mailed when a report is filed

Status: merged on development 2026-12-04
Blocked by: 21 (links to the drill from 23)
write-scope: apps/api/src/moderation/**, apps/api/src/notify/**, apps/api/tests/**, .scratch/admin-operations/**
Stories: 48

## What to build
When a report is filed, one mail goes to every Staff account with the reason, the time and a link to the report in Admin. Nothing else about the reporter or the reported Collector is in the mail.

## Acceptance criteria
- [x] Filing a report (peer or Conversation) mails each Staff account once, through the recording mailer in tests.
- [x] The mail names no e-mail address, handle or message text; it has the reason, the time and the Admin link.
- [x] A failing mailer does not fail the report: the report is stored and the Collector gets their normal answer.
- [x] A Collector who files the same report twice in a minute causes one mail, not two.

## Seams
HTTP against a real Postgres with the recording mailer adapter.

## Notes
- The recipient list is the Staff accounts, not a new setting. Milestone 8 can move it to Settings.
- The mail is to Staff, so it is in English like Admin; it is not a Collector template.
- The Admin link needs the Admin address in the API's config; if none exists, add one required variable beside the other mail links.

## State 2026-12-02

Built in the API only. Filing a report (from a profile or a Conversation) mails every Staff account (`role = admin`) once: "New report in KitCollective", in English, with when (UTC), the reason or "No reason given.", and a link to the report drill (ticket 23). It names no Collector: no handle and no e-mail address. The reason is the Collector's own text, escaped in the HTML part.

`StaffAlertService` in the notify module sends it. It is a provider of its own because `NotifyService` already reads moderation for Collector mails, so moderation calling it would be a cycle. It uses the same `MAILER` and `composeMail` with a new `report-filed` mail kind (classified `always`: no Collector switch applies) and never throws, so a failing mailer or Staff lookup leaves the report and its answer as they were.

Two reports from the same Collector about the same Collector within a minute mail once: the second checks for the first before it mails. Two that arrive at the same instant can both mail.

The Admin link uses `ADMIN_BASE_URL`, or else `BETTER_AUTH_URL`, the origin the Admin verify and reset mails already use. No new required variable; set `ADMIN_BASE_URL` where Admin answers on another host. If neither is set, the report is filed and no mail goes out (logged by kind only).

Tests in `report-staff-mail.test.ts`, with a mailer that records and can fail.
