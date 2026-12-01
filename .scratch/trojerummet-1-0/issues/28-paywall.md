# 28 · KitCollective+ sheet and purchase

Status: landed on development, not seen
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
- [x] One button buys.
- [x] Progress blocks a second purchase.
- [x] Price loading and store unavailable have a state (not drawn).
- [x] Renewal terms and restore are on the sheet.

## State 2026-11-30

Ticked on tests only (view model, activity guard, source wiring). **No screen was seen while building**: no simulator, no native build, no device flow, and no purchase of any kind was made.

Not seen: the trial sheet, buy with each plan, loading, store unavailable, web, in progress, failed, restore, cancel in the store's sheet, drag to dismiss over the scrolling content, the close button's place beside the title, small screens, dark, large text, VoiceOver, Android.

## For a person

- Set 349 kr. a year and 39 kr. a month on `com.kitcollective.premium.year` and `.month` in App Store Connect and Play Console. Nothing was configured, and the app only shows what the store returns.
- Approve the renewal text (not drawn): "Fornyes automatisk for <price> om året, indtil du opsiger. Betales med din Apple-konto, når du bekræfter. Opsig senest 24 timer før perioden udløber under Abonnementer i App Store." (Play has its own ending.)
- Vilkår and Privatliv still open nothing: no URL is decided. Both stores require working links before review.

## Where the build differs from the boards, and choices to confirm

- No jersey photo at the top of the sheet: the app has no photo to show there that comes from the API.
- "I gang (forslag)": closing the sheet stays possible while a purchase runs (the board greys the close button; the shared `Sheet` cannot refuse a drag). A second purchase is blocked either way. The button shows a spinner without "Bekræfter købet" beside it, though it is its spoken name.
- "Fejlet (forslag)": built as drawn. A closed store sheet is not a failure and says nothing. A failed restore and a failed trial show their own line above the button.
- Not drawn: loading (two bars, button off), store unavailable ("Butikken svarer ikke lige nu.", Prøv igen), web (the existing line, no buy button), trial without a price.
- The monthly price and "Spar n %" are computed from the store's numbers; without numbers the store's own strings show and no saving is claimed.
- Benefit lines use page 20's wording, replacing "Besked ved match".

## Outside the write-scope

`src/auth/AuthProvider.tsx` (it owns the paywall's state), and `tests/paywall-sheet.test.ts` and `tests/plus-view-model.test.ts`, whose assertions described the old sheet and copy.

## Seen on the simulator 2026-11-30

Reported by the coordinating session, with a store that never gives a price:

- Ønsker without Plus kept a grey skeleton bar under its button. Fixed: the bar shows only until the store answers or fails, then the line is empty. The fix itself has not been seen.
- The paywall says "Prisen kan ikke hentes lige nu" while "Start gratis prøve" stays enabled. Unchanged, for the user to decide: the trial takes no payment, so it was built not to wait for the store.

The user applied the paywall ratchet patch on 2026-11-30; the re-export at the old paywall path is gone.

## Gaps

- Shared `Sheet`: no close button or print title, no scroll handoff to the drag, no way to hold it open.
- Shared `Button`: loading hides the label.
- Not changed, found while reading: the Android purchase request sends no subscription offer token, which Play Billing needs.

## Sales page for the unused trial 2026-11-30

Chosen by Nicklas: proposal A with the movement of proposal B (Paper page 20), on a drawn rail with no photo.

- The trial shows a rail where a drawn jersey lands once, the headline, one sentence, the price line and "Prøv gratis i N dage". The three-line timeline, including the day-2 reminder line, and the benefit list are gone from the trial. The buy body is unchanged.
- Seen on the simulator (light, iOS 27, no store price) with the `wishlist-paywall` flow, including the recording of the landing.
- Not seen: with a price, dark, small screens, large text, reduce motion, VoiceOver, Android.
- A photo later needs an exception to the rule that jersey photos come from the API.
