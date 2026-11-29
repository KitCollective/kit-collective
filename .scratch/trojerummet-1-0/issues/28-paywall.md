# 28 · KitCollective+ sheet and purchase

Status: ready
Milestone: 5 · Ønsker og Plus
Blocked by: 27
write-scope: apps/mobile/src/premium/**, apps/mobile/src/ui/**

## Boards (Paper page 20)
- 12 KitCollective+
- KitCollective+ · Køb-ark · Årlig valgt
- KitCollective+ · Køb · I gang (forslag)
- KitCollective+ · Køb · Fejlet (forslag)

## What to build
`PaywallSheet` with trial, plans, progress and failure. Prices are 349 kr. a year and 39 kr. a month (decided by Nicklas, 2026-11-29): set them in the stores' products, and the app shows what the store returns, never a literal. The trial length stays what the offer returns today. Add the automatic renewal text the stores require.

## Acceptance criteria
- [ ] One button buys.
- [ ] Progress blocks a second purchase.
- [ ] Price loading and store unavailable have a state (not drawn).
- [ ] Renewal terms and restore are on the sheet.
