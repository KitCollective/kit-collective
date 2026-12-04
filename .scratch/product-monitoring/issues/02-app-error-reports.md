# 02 · The app reports its crashes to Sentry, with readable stacks

Status: draft
Milestone: 1. Errors are reported
Blocked by: none
write-scope: apps/mobile/src/**, apps/mobile/app/**, apps/mobile/app.config.js, apps/mobile/app.json, apps/mobile/eas.json, apps/mobile/package.json, apps/mobile/tests/**, pnpm-lock.yaml, .scratch/product-monitoring/**
Stories: 2, 3, 4, 5, 6, 7, 9, 12

## What to build
Sentry's React Native SDK in the app, initialised before the first screen, with the same scrubbing rules as the API, the release and dist from EAS, source maps uploaded by EAS, the environment per lane, and the app start time and slow screens measured. A Collector's experience does not change.

## Acceptance criteria
- [ ] A crash or unhandled error in the app reaches Sentry with the stack, release, dist, environment and current screen.
- [ ] No report carries an e-mail, handle, IP, message text, photo URL or a breadcrumb with them; the user is the internal id only and is cleared on sign-out.
- [ ] EAS uploads the source maps for each build, so a report shows our source.
- [ ] App start time and slow screens are measured on 10% of sessions.
- [ ] With no DSN or no network the app behaves exactly as before.
- [ ] Session replay is off.
- [ ] Follows `.scratch/product-monitoring/spec.md`, ADR-0078; anything they do not cover is flagged on this ticket, not invented.

## Seams
The scrubbing and the user id as unit tests around the app's Sentry setup with a fake transport (prior art: the mobile unit tests); a forced error on a staging build for the demo.

## Notes
- Expo 58 and React Native 0.88; follow the vendor Expo skills for the config plugin and EAS.
