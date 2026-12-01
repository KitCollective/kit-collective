# 19 · Push delivery and "sorting is done"

Status: landed on development
Milestone: 4 · Søg, bud og indbakke
Blocked by: 16
write-scope: apps/api/src/notify/**, packages/db/**, packages/api-contract/src/**, apps/mobile/src/**, apps/mobile/app.config.*, apps/mobile/package.json

## What to build
Device registration and a push sender (none found in the code). Milestone 4 (decided by Nicklas, 2026-11-29), so the bulk flow does not wait for push. Needs Apple and Google push keys.

## Acceptance criteria
- [ ] A device registers and unregisters on log out.
- [ ] Sorting done sends one push when the app is closed.
- [ ] A Collector who has push off gets none.

## State 2026-11-30

**Built**: `PUT`/`DELETE /v1/notify/push-devices`, a push sender (recording by default, Expo with `PUSH_ADAPTER=expo`), and one "Bunkerne er klar" push per capture session when no app has read the finished grouping within 10 s. The app registers while signed in, drops the device on log out, shows "Du kan lukke appen. Vi giver besked, når bunkerne er klar." once Vision has the photos, and otherwise offers "Giv mig besked, når bunkerne er klar". A closed app fetches the run it started instead of asking Vision again; the session is parked so Samling shows the way back. Migration `0063_push_delivery`.

**Proven in tests only** (the boxes stay unticked until a push has reached a phone): registration and removal, one push per session, none when the result was read, none with push off.

**Decided by Nicklas, 2026-11-30**: the system prompt may also come from the "Giv mig besked" button on the sorting screen, never by itself (`CONTEXT.md`, Sorting-done offer; the first-wish prompt stays). Push text "Bunkerne er klar" / "Dine fotos er sorteret. Se dem igennem." A yes turns the profile's push switch on.

**Still needed for real delivery**: an Apple push key in EAS; a Firebase project for Android (`GOOGLE_SERVICES_JSON` at build time, FCM v1 key in EAS); `PUSH_ADAPTER=expo` in the lanes that should send.

**Gaps**: Expo delivery receipts are not read (only ticket errors remove a token). The 10 s wait is a timer in the API process, so a restart inside it drops that notice. "Sortér selv i stedet" does not cancel the server's notice (an open app shows nothing).

**Outside the write-scope**: `app/_layout.tsx`, `app/(capture)/overview.tsx`, `app.json`, `.env.example`, `apps/api/src/vision/vision.service.ts`, lockfile.

**Not seen**: no native build (`expo-notifications` needs one; 11 GB free), so no simulator, device, system prompt, delivered push, tap or killed-app run. The web export fails to bundle on `expo-sqlite`'s `wa-sqlite.wasm`; not checked on the base commit.

**Later the same day**: every push now goes through one gate and is mapped in `docs/push-notifications.md`, which also covers the push half of tickets 26 and 29. Real delivery waits until the app is otherwise ready (Nicklas). Words for the other kinds are proposed and cannot leave through a real sender.
