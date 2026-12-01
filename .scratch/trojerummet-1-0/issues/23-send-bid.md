# 23 · Send a bid

Status: landed on development
Milestone: 4 · Søg, bud og indbakke
Blocked by: 22
write-scope: apps/mobile/app/(tabs)/search/send-bid/**, apps/mobile/src/search/**, apps/mobile/src/ui/**

## Boards (Paper page 20)
- 08 Send bud (renamed "Forældet · 08 Send bud" on 2026-12-01; ticket 40 builds its replacement)
- Søg · Send bud · Uden beløb
- Søg · Send bud · Fejlede
- Søg · Fremmed trøje · Bud sendt

## What to build
`AmountField` large, send, and the sent confirmation.

## Acceptance criteria
- [x] Sending without an amount is not possible.
- [x] A failed send keeps the amount and can be retried.

## Built

- Jersey summary row, the shared `AmountField`, the notice line and one button carrying the amount, above the number pad.
- A failed send says why above the button, keeps the amount, and the same button retries.
- The sent confirmation is the toast on the jersey, with the pending bid row in the dock.

## Open

- `AmountField` takes no input accessory, so "Færdig" moved from above the number pad to a header button shown while the pad is open. The board draws neither.
- `AmountField` shows the number at 52 (`numberXl`); the thumb in the summary is 48 wide (board 56).
- Condition shows today's word until ticket 13.
- An upper limit on the amount is not specified.

## Not seen

- No screen was opened in a simulator or on a device: keyboard avoidance, autofocus of the amount, the number pad on iOS and Android, dark mode and VoiceOver are unseen.
- No device flow was run, including KIT-270, KIT-413 and `regression/search-bid.yaml`.
- A real failed send against the API.
