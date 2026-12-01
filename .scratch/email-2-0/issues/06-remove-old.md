# 06 · Remove the old template, boards and lockup

Status: ready
Blocked by: 02, 03, 04
write-scope: apps/api/src/notify/template/**, apps/api/src/notify/assets.ts, apps/api/src/notify/kinds/legacy.ts, apps/api/assets/email/**

## What to build
When every kind renders through the 2.0 renderer, delete what only the 2026-10-10 design used.

- The old renderer, the old body parts (code block, small jersey, fact rows, message block, text, note) and the old `tokens.ts` (the grey field, the `#000000` dark canvas, the mono stack, the board sizes).
- `Board`, `BOARD_ALT`, `asset.board`, `asset.edge` and `RETIRED_FILES` in `assets.ts`.
- The files: `board-{1,2,3}-{light,dark}.v1.png`, `board-{1,2,3}-{light,dark}-phone.v1.png`, `edge-{light,dark}-{600,375}.v1.png`, `lockup-{light,dark}.v1.png` (the KC lockup). Sixteen board and edge files, two lockups.
- `apps/api/assets/email/README.md` rewritten for what is left: the two v2 lockups and the headline images.
- The deprecated `verify` and `reset` mails (`kinds/legacy.ts`) do not use the template; leave them unless the admin app no longer signs in through the API.

## Acceptance criteria
- [ ] No file under `apps/api/src/notify` names a board, an edge, the mono stack or an identity colour.
- [ ] The asset controller answers 404 for every removed name and still serves the lockups and headline images as public, immutable PNG.
- [ ] One renderer and one definition type remain.
- [ ] Every mail kind still renders, and the tests of tickets 01 to 04 pass unchanged.

## How it is checked
- `tests/notify.test.ts` → "Email asset controller" updated for the removed names; a search of `apps/api` for the removed names comes back empty.
- The whole API suite: `pnpm --filter @kit/api test`.
- Images blocked, dark mode, 375, a long club name, a long handle and a five-digit amount are covered by the tickets that moved each mail; this ticket changes no rendering, so it re-runs their tests and takes no new pictures.

## Before deleting, confirm
- `assets.ts` keeps the v1 lockups "because mails already sent point at it", and the images are cached as immutable. Real sending is not wired (the SES adapter throws), so no collector should hold a mail that points at a board, an edge or a v1 lockup. Confirm that no lane (staging, production) has ever sent one. If one has, the files stay served and only the code that writes them into new mails is removed.
