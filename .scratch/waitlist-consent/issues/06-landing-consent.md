# 06 · Both forms ask with the approved text

Status: draft
Milestone: 0.2 The landing page asks for consent
Blocked by: 03, 05
write-scope: apps/web/src/**, .scratch/waitlist-consent/**
Stories: spec § Web

## What to build
`WaitlistForm.astro` shows consent text A under the button and sends `textVersion`. The old promises are removed and the success message changes.

## Acceptance criteria
- [ ] Before anything changes, screenshots of today's hero and closing forms are saved in the effort folder as proof of what old signups saw.
- [ ] Both forms show the exact text of `newsletter-da-1`, readable before submit, and status messages do not replace it.
- [ ] Neither old promise is anywhere on the page.
- [ ] The success message is the approved one.
- [ ] A screenshot of both new forms is stored with the text version.
- [ ] The hero layout follows the design pass, phone and desktop.
- [ ] Nicklas approves going live, after the lawyer has read the text.
- [ ] Follows `.scratch/waitlist-consent/spec.md` and `copy.md`; anything they do not cover is flagged on this ticket, not invented.

## Seams
The built page in a browser against a local API: submit, confirm, withdraw.

## Notes
- The API (01 to 03) must be in production, able to send mail, before this ships.
