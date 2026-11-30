# Trøjerummet 1.0

2026-11-28. Local only. Visual and component rules: `docs/design-system.md`, Revision 2026-11-28: Trøjerummet. Screens: Paper "KitCollective App", page `20 Trøjerummet 2.0`.

## Problem Statement

The app works, but it looks like a transport or marketplace app and says little about football shirts. Adding many jerseys, the most important job, takes a visit to every jersey. Styling is spread across components, so a change of look means editing many files. Several settings store a choice that nothing acts on, and a Collector who trades has no way to see whether the other side is who they say.

## Solution

Trøjerummet: a light, neutral app where the jerseys, crests and condensed print carry the identity. One theme feeds a small set of components, and screens only compose them. Bulk add asks only what the photos cannot show, and asks it once. Motion is quiet in daily use and lively in six moments. Settings do what they say. Name and phone verification for trading come later (see Later).

## User Stories

Look and system
1. As a Collector, I want a calm neutral interface, so that my jerseys stand out.
2. As a Collector, I want club and league logos where I filter and read, so that I find things at a glance.
3. As a Collector, I want one clear main action per screen, so that I know what to do.
4. As a Collector, I want light, dark and system appearance to cover every screen, so that nothing flashes white at night.
5. As a Collector with large text, I want screens to grow without clipping, so that I can read them.
6. As a Collector with reduced motion, I want fades only, so that the app does not move on me.
7. As Nicklas, I want a colour, size or motion value changed in one place to change the whole app, so that the look can evolve.
8. As an implementing agent, I want components with fixed variants, so that I cannot invent styling.
9. As Nicklas, I want CI to refuse raw styling outside the theme, so that the system does not erode.

Collection
10. As a Collector, I want my count beside the title, so that I see it without a dashboard.
11. As a Collector, I want to filter by tapping a crest, so that filtering is one tap.
12. As a Collector, I want to switch between a grid and a rail, so that I can browse like a wardrobe.
13. As a Collector, I want the rail grouped by team, decade or league, so that I see the shape of my collection.
14. As a Collector, I want to pull one jersey forward on the rail, so that I can look before opening it.
15. As a Collector, I want an empty collection to invite me to start, so that I know the first step.
16. As a Collector, I want loading, filtered-empty, offline and error states, so that I am never looking at nothing.
17. As a Collector, I want size, condition and league on my jersey without boxes, so that I read them quickly.
18. As a Collector, I want back and detail photos below the facts, so that I can show the print and badges.
19. As a Collector, I want to mark a jersey signed and add a close-up and my story, so that its history is kept.

Add jerseys
20. As a Collector, I want to pick all of today's photos at once, so that I do not add one at a time.
21. As a Collector, I want to see piles form as photos are recognised, so that I trust the sorting.
22. As a Collector, I want to answer the condition question while sorting, so that waiting is useful.
23. As a Collector, I want to close the app while sorting and be told when it is done, so that I am not stuck.
24. As a Collector, I want to set size and condition once for all, so that ten jerseys are not thirty taps.
25. As a Collector, I want only uncertain jerseys to ask me, so that I answer little.
26. As a Collector, I want the best season guesses as buttons, so that I answer with one tap.
27. As a Collector, I want to move a photo by tapping it and then its pile, so that I fix mistakes without dragging.
28. As a Collector, I want the saved jerseys to hang up on the rail, so that finishing feels good.
29. As a Collector, I want to undo that save, so that a mistake is cheap.
30. As a Collector, I want failed uploads retried without losing the rest, so that a bad connection costs nothing.
31. As a Collector, I want condition from 1 to 10, so that I can describe a jersey precisely.
32. As a Collector, I want to drag along the scale and feel each step, so that setting it is quick.

Search, bid, inbox
33. As a Collector, I want to browse by league logo and by my teams, so that search starts from what I love.
34. As a Collector, I want another jersey's facts and owner clearly, so that I can decide on a bid.
35. As a Collector, I want to see my pending bid in place of the bid button, so that I do not bid twice.
36. As a Collector, I want to type an amount large and send it, so that bidding is fast and clear.
37. As a Collector, I want bids waiting for me first in my inbox, so that I act on them.
38. As a Collector, I want a bid card with the jersey's print, so that I know which one it is.
39. As a Collector, I want accept and decline to show their result immediately, so that I know it happened.
40. As a Collector, I want failed sends to be visible and retryable, so that nothing is lost silently.

Wishlist and Plus
41. As a Collector, I want a found wish to appear large with one action, so that I do not miss it.
42. As a Collector, I want wishes still being searched as simple rows, so that they stay quiet.
43. As a Collector without Plus, I want the wishlist to explain itself, so that I can try it.
44. As a Collector, I want the trial and plans in one sheet with one button, so that buying is simple.
45. As a Collector, I want purchase progress and failure shown, so that I do not pay twice.

Profile, privacy, trust (stories 54–57 are deferred with Trust)
46. As a Collector, I want settings as one list with current values, so that I do not hunt.
47. As a Collector, I want Push and Mail switches per topic, so that I choose what reaches me and how.
48. As a Collector, I want account mails and Plus notices always sent, so that I never miss a charge or a code.
49. As a Collector, I want to be told when the system has push turned off, so that switches are not silently useless.
50. As a Collector, I want privacy choices that actually change what the app does, so that I can trust them.
51. As a Collector, I want turning off "remember what I have seen" to delete the list, so that off means off.
52. As a Collector, I want news mail only if I opt in, so that I am not marketed to.
53. As a Collector, I want Danish or English, so that I use the app in my language.
54. As a Collector, I want my full name and phone kept private, so that only KitCollective sees them.
55. As a Collector, I want to verify my phone with a code, so that others can trust me.
56. As a Collector, I want to be asked for name and phone at my first bid or accept, not at sign-up, so that browsing is free.
57. As a Collector, I want to see "Telefon bekræftet" on another profile, so that I can judge who I deal with.
58. As a Collector, I want to log out here or on all devices, so that a lost phone is not a lost account.
59. As a Collector, I want to see and lift blocks, so that I can undo a mistake.
60. As a Collector, I want a list of my jerseys to download, so that I have it for insurance.
61. As a Collector, I want help, terms and the privacy policy in the app, so that I know where to turn.
62. As a Collector, I want my consent choices equally easy to accept or refuse, so that the choice is real.

Motion
63. As a Collector, I want every tap to respond at once, so that the app feels physical.
64. As a Collector, I want sheets that follow my finger, so that closing them feels natural.
65. As a Collector, I want a small celebration when a wish is found or a bid accepted, so that it matters.

First session
66. As a new Collector, I want a welcome that shows jerseys on the rail and one way to start, so that I understand the app at once.
67. As a new Collector, I want to try recognition and sign in with a code, so that I see the value before I commit.

## Implementation Decisions

### Theme and components
- Until a surface is migrated, the existing theme keeps serving it; the new theme sits beside it and the old one is deleted in milestone 7.
- The mobile theme becomes one typed `Theme` object (colour, type, space, size, radius, elevation, motion, haptic) with light and dark, resolved by one provider. The current colour-only hook is replaced by it.
- Every component has a pure style recipe taking the theme, variant and state. Components expose variants and content, not style props.
- Screens use layout primitives with token names and no style sheets.
- The existing token check is extended to numeric style values and font families, with a shrinking baseline for the files that have them today (about 28).
- Code and identifier names are English; the English-naming rename should land first or each slice names new code in English only.
- IBM Plex Mono is removed from mobile; Saira 600/800 and Archivo 800 are added.
- Reanimated and Gesture Handler (present) carry motion; `expo-haptics` is added. Motion values come only from theme tokens.

### Condition
- Condition changes from `new | used | worn` to a whole number 1–10, in domain, contract, database and Vision handling.
- Existing values migrate as new → 10, used → 7, worn → 4 (decided by Nicklas, 2026-11-28).

### Bulk add
- Size and condition may be applied to a set of unsaved jerseys in one action; they remain the Collector's answer, never inferred.
- An answer given during sorting is kept and shown preselected afterwards.
- A saved batch can be undone as one.
- "Sorting is done" notification needs push delivery (below).

### Collection and jersey
- Rail grouping derives decade from season and league from the team season; no new data.
- The story text uses the existing jersey notes. New optional data: a signed flag and detail photo roles (signature, neck label, badge); check the existing photo roles before slicing.

### Notifications and mail
- Preferences become: push bids, push messages, push wish matches, push favourite opened (new); mail bids, mail messages (split from one field), mail wish matches, mail news (opt-in).
- Account mails, jersey taken down, trial ending and Plus expired are always sent (the last two move off the wish-match preference).
- Today only account mails are composed and no push sender was found: sending bid, message and wish mail and any push is part of the work that makes the switches true.

### Privacy
- "Suggestions from my collection" controls ordering and suggestions in Søg and personalised news.
- "Remember what I have seen" controls storing recently viewed; turning it off deletes it.
- The favourite-notification flag moves into notification preferences.

### Trust (deferred: not in 1.0 until the SMS provider and retention are decided)
- Full name and phone are collected; phone is verified by SMS code. This reverses the Profile 1.0 decision to drop phone.
- Bidding and accepting require both. Browsing and adding do not.
- Peer responses expose only a `phoneVerified` boolean. Name and number never leave the owner; sharing with a trading partner needs its own consent and is out of scope.
- Needs: an SMS provider, rate limits on codes, a privacy text naming both fields and their purpose, and a retention and deletion rule.

### Settings
- Removed: login history row (static), mobile cookie page (becomes "Data og samtykke"), Facebook row, password.
- Log out offers "this device" or "all devices" (the existing revoke-all).
- Added: help and contact, about (terms, privacy policy, version), jersey export, "new jerseys are private" (new account field).
- Language: Danish and English through app localisation; all copy moves to locale files.

### Logos
- Club and league logos are shown to Collectors (decided by Nicklas, 2026-11-28). Catalog marks are `admin_only` with rights `unresolved` today, so the work includes recording that decision on the marks and serving them on collector surfaces. Components fall back to text when a mark is missing.

## Testing Decisions

Good tests assert what a Collector or client can observe.

Seams (proposed, to confirm):
- **API HTTP contract** (existing): condition range and migration; notification and privacy preferences actually gating sends and stored views; batch apply and undo; export.
- **Pure view-models and style recipes** (existing pattern): each recipe in both themes and all states; settings rows; bulk overview state; rail grouping; motion values with reduce motion.
- **Device flows** (existing Maestro): one per milestone, with screenshots.
- **CI ratchet** (existing script, extended): raw styling outside the theme fails.

No pixel tests, no assertions on component trees.

## Tab bar

The native tab bar stays as locked. The floating pill drawn in the mockups is not built.

## Out of Scope

- Payments, shipping and the Deal card.
- Full name and phone collection, SMS verification and the trade gate (see Later).
- Name verification (MitID) and sharing contact details between traders.
- `web`, `admin` and `email` restyling; new logo or app icon; public sharing.
- Server-sent themes.
- New Vision capabilities (including signature detection).

## Tracking

Tickets are files under `issues/`.

Local only (Nicklas, 2026-11-28): no Linear project, milestones or Holdout Scenarios for now. This file in the repo is the source for the effort.

Milestones, in order. Each includes its own motion, states and dark check:
1. **Trøjerummet · Fundament** — theme, fonts, primitives, ratchet; tab bar and one screen (Samling grid) run on them.
2. **Trøjerummet · Samling og trøje** — crest filter, rail, jersey pages, collection states.
3. **Trøjerummet · Start og tilføj mange** — welcome and first session, camera and single add, the bulk flow, condition 1–10, hung-up moment, upload failures.
4. **Trøjerummet · Søg, bud og indbakke** — search, foreign jersey, send bid, inbox, bid mails.
5. **Trøjerummet · Ønsker og Plus** — wishlist states, paywall, match moment, wish mail and push.
6. **Trøjerummet · Profil og privatliv** — settings, notifications, privacy, export, help.
7. **Trøjerummet · Engelsk og mørk** — locale files complete, English, dark checked on every screen.

Later, not scheduled: **Trøjerummet · Tillid** — full name, phone verification, trade gate, "Telefon bekræftet". Waits for an SMS provider, a retention and deletion rule and a privacy text. Until then no name or phone field is added or required.

## Further Notes

Decided by Nicklas, 2026-11-29 (closes open points 1–3 below): collection shortcuts are removed; the new welcome replaces the locked first-session welcome; push is built in milestone 4; Plus costs 349 kr. a year and 39 kr. a month. The trial length is unchanged.

Decided by Nicklas, 2026-11-28: the condition mapping; logos are shown; no server-sent themes in 1.0; SMS provider and retention wait.

Still open before tickets are written:
1. Whether push delivery is built in milestone 3 (sorting done) or 4.
2. Welcome screen: the new one differs from the locked first-session (examples, "Brug mit eget foto").
3. Prices and trial length in mockups are examples.
4. The proposed test seams.
5. States not drawn are listed in the design system revision, "deferred and open".
