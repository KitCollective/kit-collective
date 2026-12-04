# 05 · The app sends screens and the add-a-jersey steps, only after a yes

Status: draft
Milestone: 2. Product events, with consent
Blocked by: 04
write-scope: apps/mobile/src/**, apps/mobile/app/**, apps/mobile/app.config.js, apps/mobile/package.json, apps/mobile/tests/**, pnpm-lock.yaml, packages/domain/src/**, .scratch/product-monitoring/**
Stories: 16, 18, 19, 20, 21, 26, 28, 42

## What to build
The existing analysis loader becomes the gate around PostHog's React Native SDK: it loads after a yes, opts out on a no, starts on a later yes, resets on sign-out and identifies with the internal id. Screens are sent from the router; the five steps of adding a jersey, camera or gallery, photo count, bulk size, drafts left and save or upload failures are sent from the add flow, all from the catalogue.

## Acceptance criteria
- [ ] Nothing is sent and the SDK is not created before the Analyse consent is yes.
- [ ] A no, or a change to no, opts out at once; a later yes starts sending from then.
- [ ] Sign-out resets the identity, so the next account is not the previous one.
- [ ] A screen view is sent for each route, with no parameter values that are personal (handles, messages).
- [ ] Each add-a-jersey step and its failures send their catalogue events with the closed properties only.
- [ ] Autocapture, session replay and heatmaps are off.
- [ ] Staff and Test Collector accounts send nothing.
- [ ] Follows `.scratch/product-monitoring/spec.md`, ADR-0078; anything they do not cover is flagged on this ticket, not invented.

## Seams
The analysis gate with a fake PostHog client (prior art: the tests around `analysis-loader` and the first-session consent).
