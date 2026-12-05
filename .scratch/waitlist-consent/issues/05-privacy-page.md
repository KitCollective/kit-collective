# 05 · The privacy page exists

Status: draft
Milestone: 0.2 The landing page asks for consent
Blocked by: none to draft; publishing needs the company facts from Nicklas
write-scope: apps/web/src/**, .scratch/waitlist-consent/**
Stories: spec § Web

## What to build
`/privatliv` in Danish from the approved outline, with the `#nyhedsbrev` list, and links to it from the closing section and footer.

## Acceptance criteria
- [ ] Every outline point is written; every fact marked [verify] is checked against the real setup or flagged here.
- [ ] No placeholder is published: legal name, CVR, address and contact address are real.
- [ ] `/privatliv#nyhedsbrev` lands on the approved list.
- [ ] No Privatliv link is `href="#"`.
- [ ] Nicklas approves the final Danish text.
- [ ] Follows `.scratch/waitlist-consent/spec.md` and `copy.md`; anything they do not cover is flagged on this ticket, not invented.

## Seams
The built page checked in a browser, phone and desktop.

## Notes
- Covers website, waitlist and newsletter. App sections and `legal-links.ts` are not part of this.
