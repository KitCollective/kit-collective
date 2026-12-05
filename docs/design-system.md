# Design system

AI-ready visual and interaction lock for in-scope surfaces.
Agents apply this file. Flag missing context; do not invent values, tokens, variants, or rules.

**Surfaces in scope**: `mobile` (deep), `web` (thin, share/OG), `admin` (operator dashboard), `email` (transactional mail, Revision 2026-12-01, which supersedes Revision 2026-10-10; see Patterns → Transactional e-mail). `api` is out of this lock.
**Modes**: Lock 2026-08-22. Gap 2026-08-23 (`admin`). Gap 2026-12-04 (`admin` Admin 2.0: shell, Find, data table, sheet, toast, login; see the revision near the top). Gap 2026-12-04 (`admin` flags: a country is shown with its 4:3 flag from `flag-icons` beside its name; see Admin 2.0 · 5, Flag). Gap 2026-08-23 (`mobile` collection chrome + brand type). Gap 2026-08-23 (`mobile` Tilføj trøje Confirm — one screen, not Stamdata/Detaljer tabs). Gap 2026-08-24 (brand kit SVG files + admin header/login/favicon placement). Gap 2026-08-28 (`mobile` Indbakke — slot 4 envelope, Beskeder | Aktivitet, thread, send-bud). Gap 2026-08-28 (`mobile` own Profil — identity, favorites, settings under Profil, Switch, Avatar, log-out Sheet). Gap 2026-09-04 (`mobile` collection empty: title + shirt diagram + hug `Tilføj trøje`; tab bar Lunar capsule — compact height `space.inset.lg × 2 + space.inset.md`, center plus CTA is a solid oval and the active well is a contained wider-than-tall glass background that follows a swipe, magnifies only while dragged, then hops to the nearest place, `radius.pill`, `space.inset.md` sides, `space.inset.lg` bottom). Gap 2026-09-04 (`mobile` well travel hard-clamped to the first and last place — no overshoot; capture Chooser is a Sheet `form` from the plus with single-choice icon + title + helper rows, nothing preselected, and a Næste / Annuller dock — one face shared with the post-Save re-entry, not a full-screen place). Gap 2026-09-05 (`mobile` bottom navigation switched to Expo Router `NativeTabs` — native system Liquid Glass; five labelled tabs in order Samling · Indbakke · Søg **center** · Ønsker · Profil; capture moved to the Samling header action, no center-plus tab; Ønsker is now its own tab; the native bar stays on detail drills (native default, no hide-on-drill) and the capture flow moved to a `(capture)` modal group over the tabs — **supersedes** the 2026-09-04 Lunar capsule + well + center-plus entries). Gap 2026-09-05 (`mobile` Tilføj trøje Chooser — the single-choice + Næste / Annuller dock is replaced by **direct-action rows**: each row commits its source on tap with a trailing `chevron`, no commit button and no “vælg en mulighed” caption; the row **Upload filer** is renamed **Upload billeder** and the caption is trimmed; the top-left Luk chrome button is dropped in favour of a footer `tertiary` **Annuller**; the system picker launches only after the Sheet's Modal has fully dismissed — **supersedes** the 2026-09-04 single-choice / Næste Chooser entry). Gap 2026-09-05 (`mobile` Confirm redesign — Photo lightbox + fade Button dock + one-layer club/season pickers). Gap 2026-09-05 (`mobile` photo roles — four universal Confirm slots Forside / Bagside / Venstre / Højre plus many optional Andet photos with a free Beskrivelse, max 10 photos per jersey; repeat camera is shoot-first with a filmstrip, no role overlay; gallery branch ≤10 → one jersey, >10 → bulk; **supersedes** “roles stay three” and the same-day deferred photo-role row). Gap 2026-09-05 (`mobile` Confirm Data/Detaljer drills — **supersedes** the same-day Identitet/Tilstand cards: the Confirm hub keeps photos, Vision, and **Gem**; two Chooser-style rows (**Data**, **Detaljer**) lead with a 44px progress donut (`fill.primary` on `fill.secondary` track) and a trailing chevron; **Data** is a stack page for club, season, kit type, optional player/batch/notes; **Detaljer** is a stack page for size and condition; each drill has chevron-back left of the title and **Gem** in a fade dock; not tabs and not a numbered stepper). Gap 2026-09-06 (`mobile` Confirm hub chrome — pinned **Bekræft** title with inverted fade/blur; jersey index squares with a leading circular add; framed photo viewer with on-image role captions; unbound strip below the viewer, no **Flere trøjer i denne upload**). Gap 2026-09-06 (`mobile` Confirm photos — recategorise is tap + lightbox only; long-press drag is out — **supersedes** the same-day drag-swap lock). Gap 2026-09-06 (`mobile` Confirm Data/Detaljer hub cards — each section is its own bordered box; the 44px donut shows `n/n` in `type.monoSm` and strokes `warning` while incomplete then `fill.primary` when complete; the caption swaps to a one-line filled overview; optional **Noter** moves onto the **Detaljer** drill — **supersedes** the same-day hub Noter field and the hairline-grouped pair of rows). Gap 2026-09-06 (`mobile` Confirm Data/Detaljer facts — **supersedes** the same-day bordered boxes and one-line ` · ` caption: no outer card; a wrapping row of compact `radius.pill` capsules (`captionSm`) shows each field; filled = `fill.secondary` + `content.primary`; empty = dashed `border.subtle` + placeholder (`Klub` / `Sæson` / `Type` / `Spiller` / `Størrelse` / `Stand`); Spiller is optional preview, not a Save-required hub field). Gap 2026-09-06 (`mobile` Confirm Detaljer drill — size and condition sit unframed on canvas, no `surface` group or hairline; **Noter** uses the same `type.label` heading as Størrelse / Stand, with muted **Valgfrit** (`caption` / `content.muted`) beside the title, not as helper under the box). Gap 2026-09-06 (`mobile` Confirm hub Data/Detaljer boxed again — **supersedes** the same-day facts gap for **row chrome** only: hub **Data** and **Detaljer** are each their own `surface` bordered box (`border.subtle`, `radius.md`); fact capsules stay inside; Detaljer drill size/condition stay unframed). Gap 2026-09-06 (`mobile` Confirm hub Data/Detaljer last in the column — **supersedes** the same-day boxed-again **placement** only: the two cards sit just above fade **Gem**, equal height, side-by-side (`flexDirection: row`, `alignItems: stretch`); a flex spacer holds them down when the photo belts are short; they remain the last scrolled block when the belts grow). Gap 2026-09-06 (`mobile` Confirm hub Data/Detaljer stacked full width — **supersedes** the same-day side-by-side **layout** only: the two cards are full-width and **stacked** in a column just above fade **Gem**, sharing one `minHeight` (measured to the taller **Data** card) so they read as an equal pair; the shorter **Detaljer** card centres its content in that height; each card is one vertically-centred row of donut + title/capsules column + trailing chevron, so both donuts and both chevrons align as a pair; the flex spacer and bottom-anchoring are unchanged. Also: **no** Save-block helper string over the hub **Gem** (the donuts + dashed capsules carry the missing-field signal; enablement unchanged); and the sandbox strip tucks under the photo viewer at `space.gapMd` instead of the column's `space.gapLg`). Gap 2026-09-06 (`mobile` Confirm hub exit — the pinned **Bekræft** header gains a top-left circular **Luk** (X) chrome button (`withAlpha(content.primary, 0.06)` disc, `radius.pill`, hit 44) beside the title; tapping it `router.replace`s to `/(tabs)/collection`, dismissing the `(capture)` modal to Samling, and the local draft persists — no discard prompt). Gap 2026-09-06 (`mobile` Confirm **AI Vision Analyzer banner** — a persistent status strip in the Vision slot under the sandbox, above the flex spacer and the Data/Detaljer cards, with four states `inactive` / `out-of-quota` / `analyzing` / `success`: a static AI icon (`sparkles`) leads the `type.body` text; `analyzing` adds a trailing `ActivityIndicator` and a light-blue skeleton tint composed from the `info` token via `withAlpha` (no invented hex); `success` uses the Banner `success` tone (green) — sanctioned here because Banner already locks `tone: success`, and it is **not** the donut, which stays "never `success` green". **Flagged gaps** (do not silently resolve): the Banner primitive locks a plain `fill.secondary` background with no leading icon, no trailing accessory, and no neutral tone — this banner needs a leading-icon + trailing-accessory + `info`-tint variant, and a neutral `inactive` (`border.subtle`) state; and the Danish-first copy `AI Vision analyserer …` is provisional pending a locked product string. The banner never gates **Gem** — Save never waits on Vision). Gap 2026-09-06 (`mobile` **Toast** — a new animated bottom-anchored feedback primitive, one global `ToastHost` mounted at the app root above the tabs and the `(capture)` modal group. It floats above the current screen's bottom chrome (native tab bar or a Button dock) using safe-area insets plus a reserved dock-clearance height, slides up + fades in with Reanimated (opacity-only under reduced motion), auto-dismisses per toast, stacks newest-at-bottom with a cap of 3, and swipe-dismisses. Tone maps to the locked `danger` / `warning` / `info` / `success` tokens (accent border + leading Ionicon, never color alone); chrome is composed from `surface.raised` + `radius.md` + the `elevation.overlay` whisper shadow. The **save-failure** path (`Kunne ikke gemme trøjen` + **Prøv igen**) now fires a `danger` toast instead of the inline `danger` Banner on Confirm and first-session details. **Flagged gaps** (do not silently resolve): (1) the Banner primitive is locked as persistent/until-dismissed and its **Unsupported** line forbids "a toast on top of **Gemt**" — that bars a *success* toast over the saved state; this gap adds an explicit allowance for an **error** toast for *save failure*, which is a different surface and not the success-over-Gemt case; and (2) there is no discrete dock-height token, so the toast reuses `BUTTON_DOCK_FADE_SCROLL_PADDING` (+ safe-area bottom) as the Confirm dock clearance and `tabBarContentInset` for the native tab bar — flag if the lock wants a named dock-height token). Gap 2026-09-06 (`mobile` **Toast → standard library** — **supersedes** the same-day bespoke Toast host: the hand-rolled Reanimated-in-`Modal` `ToastHost` would not render at runtime in Expo Go, so it is replaced by **`react-native-toast-message@2.5.0`** (pure-JS, no native module / config plugin / rebuild — safe in Expo Go and dev clients). A small custom `error` config renderer keeps the app danger chrome (`fill.secondary` bg, 1px `danger` border, `alert-circle`, **Prøv igen**). Two hosts mount at the app root and inside the `(capture)` fullScreenModal group (library ref-priority stack routes to the topmost), bottom-anchored via `useSafeAreaInsets` + dock clearance. **Accepted deviations** from the bespoke lock (chose reliability over pixel-match): single visible toast (no 3-deep stack), library-default swipe + spring/fade motion instead of the tuned slide-up. Save stays fire-and-forget). Gap 2026-09-06 (`mobile` **Capture loading transition + single Confirm exit** — two fixes to the capture flow's navigation seams. (1) The Upload billeder branch no longer opens the system picker inline over a blank Samling: it pushes a `(capture)/loading` route (fade, same as the camera screen) that shows a canvas + centred `ActivityIndicator` + one Danish caption (`Åbner dine billeder …`, then `Forbereder trøjen …`), launches the picker only after the native-stack **`transitionEnd`** enter event fires (the canonical "this screen is fully presented and top-most" signal; reduced motion enters with `animation: "none"` and uses a double-`requestAnimationFrame` paint tick instead, plus a last-resort timeout backstop) — **not** inline on mount and **not** on an `InteractionManager` tick, which clears before the native modal presentation finishes so the picker opened while Samling was still the top view controller. That keeps the "picker only after the Chooser Sheet's Modal dismissed" invariant *and* makes the loading screen the visible top surface before the OS picker presents on top of it — and then **replaces itself** with Confirm on a pick (single same-stack transition) or **dismisses** the modal on cancel. It is not the branded splash plate and not the Vision analysing screen, and Save never waits on it. (2) Confirm's **Luk** and the redirect-away effect now share one guarded `router.dismissTo("/(tabs)/collection")` (idempotent via an `exitedRef`), **superseding** the same-day Luk `router.replace` — a `replace` from inside the fullScreenModal stacked a fresh tabs screen on top of the closing modal, so exit double-hopped; `dismissTo` pops the modal to Samling in one transition. The drills' redirect-away uses the same `dismissTo`. **Flagged gap** (do not silently resolve): the loading captions `Åbner dine billeder …` / `Forbereder trøjen …` are provisional pending a locked product string). Gap 2026-09-13 (`mobile` Confirm + Søg NationalTeam sibling — catalog picker and Confirm Data treat Club and NationalTeam as siblings, not a Club kind. Overlay title/placeholder is **Vælg klub eller landshold** / **Søg klub eller landshold**; hub capsule placeholder stays **Klub** (side name, including Danmark, sits in that slot). Save-required side is Club xor NationalTeam. Søg typeahead and catalog drill include NationalTeam as its own landing (identity + UserJersey grid), sibling of Club. **Flagged**: Confirm hi-fi still shows club-only picker chrome; do not invent a second Data row or a Landshold chip group. Samling tile `heading-sm` stays the side label.) Light is the default canvas. Dark is a full token mode on `mobile` and `web` that follows the system appearance. `admin` is **light only** this gap — do not invent a dark admin canvas.
**Owner**: Nicklas
**Latest revision**: 2026-12-04, Admin 2.0 (`admin`: left rail, Find, the new data table, sheet, toast and login, decided by Nicklas; see Revision 2026-12-04 below). Before that: 2026-12-03, Samling 2.1 (`mobile` collection: calmer header with a tool row, side chips with counts, tile status pills, a filter sheet, and a side page with owned and missing seasons, decided by Nicklas; see Trøjerummet 5). The same day: Ét flow (`mobile` add flow: one stage in five beats with a choreographer, the header row with back and one progress bar, and the motion and haptic rules from the animation skills, decided by Nicklas; see Trøjerummet 6). Before that: 2026-12-02, Fra bunke til trøjer (`mobile` sorting screen: the deck that becomes jerseys, decided by Nicklas; see Trøjerummet 6), and the same day Bulk add while Vision works (`mobile` motion on "Gør fotos klar" and the sorting screen, decided by Nicklas; see Trøjerummet 6). Before that: 2026-12-01, Transactional e-mail 2.0 (`email`), and 2026-12-01, Trøjerummet (`mobile`): own Profil front, the three-step Jersey visibility on own jersey, and the Club page under Søg, then Send bud (adjust chips, Bid note) and Indbakke (one row per jersey under Venter på dit svar), decided by Nicklas; see Trøjerummet 5 → Changes 2026-12-01 and its second set. The same day Nicklas settled most of their open points and five points of Transactional e-mail (sender, mail 10, 11, 12, the legal sender line); each is marked "decided 2026-12-01" where it sits. Before that: 2026-11-30, Logo: brand kit v2.0 "Skjoldet" replaces brand kit v1.0 (the KC plate) on every surface, decided by Nicklas; see Foundations → Logo. Before that: 2026-11-28, Trøjerummet (`mobile`), below.

**Taste (locked)**: Vinted for layout and scanability (grid, short captions, search, chips, tab bar) — not for marketplace mechanics. Uber Base for grayscale structure, components, and quiet motion — not for copying UberMove or importing Base Web. One cyan→violet identity wash as garnish, Premier League Fantasy–adjacent, never as chrome that competes with a jersey photo.

**Taste (`admin`, locked this gap; superseded page by page by Revision 2026-12-04, Admin 2.0)**: Same Base grayscale family, operator density. Uber Base dashboard (top search, Filters, hairline table) is the north star — not Vinted’s collection grid, not Catalog peek, not Base Web as a dependency, not a “+ New” create affordance in this increment. Place switching is the waffle: two tiles, icon above title (**Master Data** | **User Data**), not underline tabs. Photos are evidence (32px square thumb in Kit and UserJersey rows, full image on drill), not the layout. Chrome in English (ADR-0019).

**Anti-references**: Shirt Squad field wizards; Vinted buy/sell/price/boost/teal CTA; newbie primary/secondary palettes; emoji as icons; archive `KitPhoto` JPEGs as club marks; Fantasy-style gradient fills behind product photos; 4:5 tile grid as the admin home.

## Revision 2026-12-04: Admin 2.0 (admin)

Status: `locked` (decided by Nicklas, 2026-12-04, from the proposal in `.scratch/admin-operations/design-direction.md`). Scope: `admin` only. `mobile`, `web` and `email` are unchanged.

**Rollout**: a page follows this revision from the moment Milestone 9 of `.scratch/admin-operations/spec.md` moves it into the new shell. A page still in the old shell keeps the older `admin` rules below (Gap 2026-08-23) until it moves; do not mix the two on one page. When Milestone 9 is done the old shell is deleted, and the superseded rules listed here no longer apply anywhere.

**Supersedes for `admin`** (each older line stays in the file, marked): the waffle place switcher with two tiles; "left sidebar" as unsupported; the wordmark in the `admin` header; zebra rows; 48 px rows with a 32 px square thumb; "no extra 14px admin-only family"; pure black as `admin` ink; native `<select>`; chip groups as a view switch; the `admin` Sheet variants (confirm dialog and Filters) and the Data table section (Components → Data table) as written for Gap 2026-08-23.

**Visual source**: the Admin 2.0 prototype described in `.scratch/admin-operations/design-direction.md` (example data; kept private and not committed, because the origin of its photos is not recorded). Where the prototype and this text disagree, this text wins.

### Admin 2.0 · 1: taste

**Feel**: a white sheet where the collector's photo, the person's face and the number do the talking, and the chrome stays out of the way.

**North stars**: Uber Base for the material (white canvas, ink, pill chips, one grey fill, rounded photo blocks, plain headings, air). Stripe's customer page for record pages (a main column of hairline sections and a right rail of label-over-value details). Squarespace's product table for lists (real photos, generous rows, no zebra, quiet status pills).

**Anti-references**: the existing list (top of this file), plus a dashboard of small tiles and mini-charts, mono microcopy, dot chains, and boxing everything in cards.

**Modes**: light only. Do not invent a dark `admin` canvas.

### Admin 2.0 · 2: principles

1. **Evidence before chrome.** A jersey row shows the collector's photo, a person an avatar, a team its mark. Nothing decorative competes with them. *Follow*: a report row leads with the reported photo. *Violate*: an icon or a coloured block where the photo would go.
2. **One place, one click.** Every place is named in the left rail; no menu hides a place. *Follow*: Ingest is a rail item. *Violate*: a place reached only from a dropdown.
3. **Colour means state.** Ink, white and one grey carry everything. `danger`, `warning` and `success` appear only on a status or a destructive action, always with a word. *Follow*: a "Suspended" pill in `danger`. *Violate*: a coloured section header.
4. **Lines, not boxes.** Sections are separated by a hairline and space. A bordered, rounded box is only for a thing that is one object: a photo, the attention list, an approval. *Follow*: a record page's sections divided by `border.subtle`. *Violate*: every section in its own card.
5. **Every action explains itself and leaves a trace.** A mutation opens a sheet that says what happens and to whom, asks for a reason, and ends in a toast that links to the audit log. *Violate*: a one-click destructive button.
6. **Reversible first.** Where two actions exist, the reversible one is the plain button and the permanent one is red. *Follow*: Hide as secondary, Take down in red, last.
7. **Motion is feedback.** Only presses, sheets, popovers and the toast move. *Violate*: animating on hover other than colour.

When principles collide: 1 wins over 4 (a photo may sit in a rounded block), and 5 wins over speed (no action skips its sheet to save a click).

### Admin 2.0 · 3: foundations and tokens

**Ink**: `content.primary` and `fill.primary` on `admin` are `#1B1C1F` (the brand ink), not pure black. `content.inverse` on `fill.primary` stays white.

**Type**: one new role, `type.body-dense`: IBM Plex Sans 14 px / 400 / line height 20 px / tracking 0. It is `admin` only and is the body text of every `admin` page, table cell and rail item. `type.body` (16 px) is unchanged on every surface and is not used for `admin` body text in the new shell. Headings keep `title`, `section` and `heading-sm`; table headers use `label` 13 px / 500; group labels in the rail use `caption`; numbers, ids and dates use `mono`.

**Motion**: no new tokens. Presses and popovers (menu, select, tooltip) use `motion.fast` (200 ms); sheets and the toast use `motion.base` (300 ms). A pressed button scales to 0.97. The command palette and anything driven by the keyboard does not animate. Nothing animates on hover except colour. Reduced motion keeps opacity only.

**Colour for status**: the existing `danger`, `warning` and `success` tokens. A tinted background is the tone at alpha 0.12; no new hex values.

### Admin 2.0 · 4: the shell

**Regions**: left rail, top bar, page.

**Left rail**: 232 px, on `canvas`, a hairline (`border.subtle`) toward the page.
- Top: the lockup (`kitcollective-lockup-black.svg`, brand kit v2.0 "Skjoldet"). The wordmark in a header is gone.
- Groups, in this order: **Overview** (no group label), **Moderation**, **Collectors**, **Catalog**, **System**. Group labels in `type.caption`, `content.secondary`; items in `type.body-dense`.
- The rail lists only places that exist. A place joins its group when the milestone that builds it lands. No disabled items for places that do not exist yet.
- Active item: `fill.secondary` background, ink text, and `aria-current="page"`.
- The count of open reports sits beside Reports in `type.mono`. It is the only number in the rail.
- Bottom: the signed-in Staff member (initials circle from the e-mail, then the e-mail) opening the account menu (Sign out).
- Below 900 px viewport width the rail becomes a drawer behind a menu icon button in the top bar.

**Top bar**: only Find, on the left: a field showing "Find" and `⌘K` that opens the command palette. No Pin, Notifications or Help buttons; no waffle. The Assistant button arrives with Milestone 11.

**Page**: inset `space.inset.lg`. A list page is a `title`, an optional view switch, and the data table. A record page is a header (identity, state, actions on the right), a main column and a right rail of label-over-value details.

**Conversations**: a list or page about a Conversation shows no message text. Only a reported Conversation offers "Open messages", which opens a sheet asking for a reason and writes the read to the audit log (ADR-0075).

**Host**: `apps/admin` (Vite + React). Tokens are CSS custom properties in `apps/admin/src/styles/admin.css`; the shell and the components above live in `apps/admin/src/components`. A token or component this revision names that has no host yet is built once there, not per page; a page that needs one that is not named here: flag.

### Admin 2.0 · 5: components

Each component has one job. A need none of these covers: **flag**.

**Find (command palette)**
- Centred, 640 px wide, over a scrim; no animation.
- Results grouped by kind in this order: Places, Collectors, Jerseys, Reports, Teams, Kits, Players. At most five per group. Each result uses the identity cell of its kind.
- `↑ ↓` move, `↵` opens, `esc` closes. With no match it says the term that found nothing.
- Searches only places and records that exist in the product at the time.

**Data table**
- *Purpose*: scan, search, filter and sort rows; open one.
- *Above the table*: the view switch (Segmented control) when the list has named views.
- *Toolbar*: search field (leading icon, `/` hint, clear once there is text, matches highlighted in the rows, `esc` clears), Filter button, one filter token per active filter, Clear all when there are two or more; on the right, Columns and row density (icon buttons).
- *Filters*: per column, multi-select, with the row count beside each value. Values in one filter are OR; filters are AND. Search, filters and the view switch combine. The counts come from the API; a list whose endpoint gives no counts shows the values without them and the gap is flagged on its ticket.
- *Header*: 40 px, `label` 13 px / 500, `content.secondary`, sticky. A sortable header is a button; a click cycles ascending, descending, unsorted. The sorted column is in ink with its arrow; other sortable columns show a faint arrow on hover.
- *Row*: 56 px (46 px compact), `border.subtle` divider, no zebra. Hover `fill.secondary` on pointer devices only. Focus: a 2 px ink outline inside the row. The whole row opens its page; `↵` or Space does the same; `↑ ↓` move between rows. A trailing menu holds the row's actions; one visible small button only when one safe action dominates (Pause, Resolve, Map).
- *Columns*: any can be hidden except the identity column. Hiding the sorted column clears the sort.
- *Footer*: "1–25 of 140 · filtered from 312" on the left in `mono`, Previous and Next on the right. 25 rows per page by default; the server pages. Any change to search, filter or sort returns to page one.
- *States*: loading keeps the header and shows the rows at reduced opacity (no shimmer); empty says what is absent and what makes a row appear; no match says the term and offers Clear search; error is one line in the body with Retry.
- *Unsupported*: bulk select, inline editing, column reordering or resizing, saved custom views, zebra.

**Cell types**

| Type | Rule |
| --- | --- |
| Identity, person | 32 px round avatar (photo, else initials on a tint derived from the handle; Staff in ink), handle over e-mail |
| Identity, jersey | 36 × 48 photo (3:4, `radius.sm`), club over `season · type` in `mono`. An empty `fill.secondary` slot when there is no photo |
| Identity, team | 32 px square mark (the stored crest when there is one, else initials), name over country |
| Status | Status pill |
| Number | Right-aligned, `mono`, tabular |
| Date and id | `mono`, the ISO date or the id as written |
| Ratio | A 6 px bar and the figure in `mono` |

**Flag** (Gap 2026-12-04, decided by Nicklas): a country is shown with its flag wherever Admin names it.
- *Where*: before the country's name in the country filter's values and tokens, on the country line of a team's identity cell, in country columns and details, and in Find results that carry a country. A national team with no stored mark uses its flag as the mark in the identity cell.
- *Shape*: always 4:3, never square. 16 × 12 px beside text (`type.body-dense`); 32 × 24 px as a mark in the 32 px identity slot. Radius 2 px and a 1 px `border.subtle` edge, so a mostly white flag holds its shape on white.
- *Name*: never a flag alone. The country's name is always beside it; the flag is decorative (`aria-hidden`) and the accessible name is the country's.
- *Unknown*: no country, or a code with no flag, shows no flag and no placeholder; the text does not shift to make room.
- *Source*: the `flag-icons` package (MIT), its SVG files bundled with Admin and loaded per country on demand; no CDN. The code is the country's `iso3166` in lower case (`dk`, `gb-sct`). The licence is listed in Admin's third-party notices.
- *Scope*: `admin` only; `mobile` and `web` are unchanged.
- *Unsupported*: a flag without its name, a square flag, a flag as decoration on anything that is not a country, a flag colour used as a tint elsewhere.

**Status pill**: neutral by default (`fill.secondary`, `content.secondary`). `danger`, `warning` or `success` only when the state needs attention or confirms success: the tone at alpha 0.12 as background, the tone as text. Always a word; never a dot or colour alone.

**Buttons**
- *Primary*: ink fill, at most one per region. In a sheet it shows `⌘↵`.
- *Secondary*: white, hairline border. A destructive action uses `danger` text. A `danger` fill only on the confirm button of a destructive sheet.
- *Ghost*: no border until hover; low-weight actions beside content (Dismiss, Clear all).
- *Loading*: the label is replaced by a spinner at the same width, and a second press is refused.
- *Icon button*: 32 × 32 in tables and the top bar, an accessible name always, a tooltip after 450 ms that repeats only that name.

**Menu**: three or more actions on one thing, or actions too dangerous to sit in the open. Opens from its trigger's corner. Arrow keys move; `esc` closes and returns focus to the trigger. Destructive items last, below a divider, in `danger`. An item Staff may not use stays visible, disabled, with the reason as its hint.

**Select**: one choice from a closed list in a form. The same popover as Menu, as wide as the field, with radio marks. Replaces every native `<select>` in `admin`.

**Segmented control**: switches between two to four views of the same list (Open, Resolved; Unmapped, Mapped, Dropped; 7, 30, 90 days). A count in each segment. The thumb slides (`motion.fast`). Not for filters that combine; chips are only filter tokens.

**Sheet (admin)**: from the right, 440 px, over a scrim, focus trapped.
- Title as a question ("Hide this jersey?").
- One paragraph of consequence: what happens and to whom.
- Now → after when a value changes.
- The field, then the reason with **quick reasons**: three common reasons as one-tap chips above the text area; the text stays editable.
- The confirm button named after the action (`danger` fill only when destructive), Cancel beside it.
- An error shows above the fields and the sheet stays open.
- A record page is never a sheet; it is a full page.

**Toast**: confirms a finished action. One at a time, bottom centre, five seconds, rises in with `motion.base`, links to the audit record.

**Login and reset**: a 400 px card on `fill.secondary`: the lockup, "Sign in to Admin", e-mail, password with "Forgot it?", Sign in, then Google and Facebook. One message above the fields for an error. An account without Staff access is told "This account has no Staff access". Reset is the same card with one field, and its answer is the same whether or not the address exists.

**Keyboard**: `⌘K` Find, `/` search this table, `↑ ↓` between rows, `↵` open, `esc` close or clear, `?` lists these. No other shortcuts.

### Admin 2.0 · 6: deferred

Not locked by this revision; flag rather than invent:
- Overview signal tiles and the chart (Milestone 5).
- Switch rows, the Settings page and webhook deliveries (Milestone 8).
- Record-page photo cards in 3:4 and the Staff action timeline (Milestone 9 pages that need them are flagged on their tickets; lock them in a Gap before building).
- Catalog pages: team, Kit, competition, Player, brand and sponsor (Milestone 10).
- The Assistant panel and approval card (Milestone 11).

Flag missing context; do not invent values, tokens, variants, or rules.

## Revision 2026-11-28: Trøjerummet (mobile)

Status: `locked` (decided by Nicklas). Scope: `mobile`. `web`, `admin` and `email` are unchanged. *(Since Revision 2026-12-01 `email` uses these colour values too; see Patterns → Transactional e-mail.)*

**Precedence**: where this revision and any text below disagree about `mobile`, this revision wins.

**Rollout**: a surface follows this revision from the Trøjerummet milestone that migrates it (see `.scratch/trojerummet-1-0/spec.md`). Work outside those milestones keeps following the sections below, and does not introduce the new tokens or components on its own.

**Visual source**: Paper "KitCollective App", page `20 Trøjerummet 2.0` (https://app.paper.design/file/01M4ESV07HFJDE1GD6X648H1WP/p-M-0). Where a drawing and this text disagree, this text wins.

**Taste**: light and neutral; the jersey, the crest and condensed print carry the identity. Replaces the Uber Base reference on `mobile`.

Flag missing context; do not invent values, tokens, variants, or rules.

### Trøjerummet 1: principles

1. **The jersey is the colour.** The interface is neutral; colour comes from photos, crests and league logos. *Violate:* a tinted card behind a tile.
2. **One dark action.** At most one filled primary action per screen. Selection is never a black fill. *Violate:* black selected chips next to a black Save.
3. **Real objects, not dashboards.** Counts, filters and progress are shown with jerseys, crests and type. *Violate:* a mini bar chart, a stat card.
4. **Say it once.** No helper text that repeats the title or explains an obvious control.
5. **Alive in a few moments.** Everyday motion is barely visible; delight is spent on seven named moments (§6).

### Trøjerummet 2: architecture

```
primitives  →  semantic tokens  →  component recipes  →  components  →  screens
(values)       (meaning)           (pure functions)      (variants)     (composition)
```

Rules:
- **Primitives** live only in the theme module. Nothing else may name a raw value.
- **Theme** is one typed, serialisable object: `color, type, space, size, radius, elevation, motion, haptic`. One provider resolves it from appearance (system/light/dark) and reduce-motion. Changing a token changes every component.
- **Recipes** are pure functions `(theme, variant, state) → style`, one per component, testable without rendering. This extends the existing `number-emblem-style` pattern.
- **Components** accept `variant`, `size`, `state` and content. They do not accept raw colours, numbers or a free `style` prop. The only external layout hook is spacing by token name.
- **Screens** compose components and the layout primitives `Screen`, `Stack`, `Inline`, `Inset`. A screen has no style sheet of its own.
- **Copy** comes from locale files, never from component defaults. This holds for all of `mobile`, migrated or not: every string a collector reads or hears lives in `apps/mobile/src/locales/` and is read through `copy` (ADR-0072 (proposed), `apps/mobile/src/locales/README.md`). CI refuses a new literal elsewhere; what is not yet moved is listed in `scripts/mobile-copy-baseline.json`, which may only shrink.
- **Data-driven visuals** (crests, league logos, jersey photos) come from the API, never from bundled assets. Showing club and league logos to Collectors is decided (Nicklas, 2026-11-28).
  - **Exception (2026-11-30, decided by Nicklas):** the example jerseys on the welcome rail and on the try-it result are bundled (`apps/mobile/assets/first-session/`). They are AI-generated and show no real club. The try-it result names a made-up club, "Eksempel FC", shows no crest and says "Eksempel, ikke gemt". Every other jersey photo comes from the API.
- **Ratchet:** CI fails on a raw colour, a numeric style value or a `fontFamily` outside the theme module. Existing offenders are listed in a baseline that may only shrink.

### Trøjerummet 3: tokens

#### Trøjerummet colour (semantic)
| Token | Light | Dark | Use |
| --- | --- | --- | --- |
| `canvas` | `#FFFFFF` | `#121315` | screen |
| `surface` | `#FFFFFF` | `#1C1D20` | sheets, tab bar |
| `fillSecondary` | `#F4F4F2` | `#1C1D20` | quiet controls, tracks |
| `fillTertiary` *(new)* | `#E9E9E5` | `#37393E` | pressed, avatar, off switch, selected cell in dark |
| `borderSubtle` | `#E2E2DE` | `#2B2D31` | hairlines |
| `rail` *(new)* | `#C9CAC5` | `#37393E` | the clothes rail |
| `contentPrimary` | `#1B1C1F` | `#F2F2EF` | text, icons |
| `contentSecondary` | `#62646A` | `#9A9CA2` | secondary text, placeholders |
| `contentDisabled` *(new)* | `#A9AAA6` | `#5C5E63` | disabled only, never readable text |
| `contentInverse` | `#FFFFFF` | `#121315` | on `fillPrimary` |
| `fillPrimary` | `#1B1C1F` | `#F2F2EF` | the one primary action, on switch, focus mark |
| `attention` *(new)* | `#EBD96A` | `#EBD96A` | "waiting for you" only |
| `onAttention` *(new)* | `#1B1C1F` | `#1B1C1F` | text on `attention`, in both modes |
| `danger` | `#A8362A` | `#E0705F` | destructive, errors |
| `success` | `#2E6B46` | `#6FBF8C` | confirmed, verified |
| `scrim` | `rgba(27,28,31,.45)` | `rgba(0,0,0,.6)` | behind sheets |

Checked contrast: secondary text 5.9:1 on white, 6.8:1 on dark canvas; ink on `attention` 11.9:1; danger and success above 5.8:1 in both modes. Colour is never the only signal.
Removed: `identityWash*` on mobile (and, since Revision 2026-12-01, on `email`), `warning` (replaced by `attention`), `info` (flag before reuse).

#### Trøjerummet type
| Role | Face | Size / line | Use |
| --- | --- | --- | --- |
| `screenTitle` | Saira Extra Condensed 800, uppercase | 48/48 | tab titles |
| `screenTitleSm` *(2026-12-03)* | same, uppercase | 44/44 | page titles on the add flow's stage (all five beats of "Ét flow"); since 2026-12-03 the progress bar sits on the row above the title, beside the back button |
| `heroTitle` | same | 68/64 | welcome, hung-up |
| `numberXl` | same | 52/52 | fact values, amounts |
| `season` | same | 44/44 | beside a club name |
| `seasonMd` *(2026-12-01)* | same | 28/30 | the mid-size print: season rows, the season on an `offer` card and on the Send bud summary, the wish tile title, the jersey count on Profil, amounts on Indbakke rows |
| `seasonSm` | same | 22/22 | tiles and rows |
| `title` | Archivo 800 | 26/30 | club, sheet title |
| `heading` | Archivo 700 | 17/22 | section |
| `headingSm` | Archivo 600 | 14/18 | tile club |
| `body` | IBM Plex Sans 400 | 16/24 | |
| `label` | IBM Plex Sans 600 | 16/20 | buttons, row titles |
| `caption` | IBM Plex Sans 400 | 13/19 | |

IBM Plex Mono is retired on mobile. Saira may set words (titles, player names), not only digits. New font weights to load: Saira 800 and 600, Archivo 800.

#### Trøjerummet space, size, radius, elevation
- `space`: 2, 4, 8, 12, 16, 24, 32, 48.
- `size`: hit target 44; button 52; row 56 (setting row with two lines 72); tile 4:5; crest 16/20/28/40/52; avatar 32/48/64; clothes rail 3 (also the underline of a tab or an amount); switch 52×32 with a 28 thumb; sheet grabber 36×5.
- `radius`: `xs` 4, `sm` 8, `md` 12, `lg` 14 (buttons, tiles, fields), `xl` 24 (sheet top), `pill` 999.
- `elevation`: `none`; `selected` (segment thumb); `overlay` (sheet); `float` (tab bar). No other shadows.

#### Trøjerummet motion and haptics (tokens)
| Token | Value |
| --- | --- |
| `easing.out` | bezier(.23,1,.32,1) |
| `easing.inOut` | bezier(.77,0,.175,1) |
| `easing.sheet` | bezier(.32,.72,0,1) |
| `duration.press` | 120 |
| `duration.quick` | 180 |
| `duration.base` | 220 |
| `duration.slow` | 600 (rare moments only) |
| `spring.sheet` | duration 300, damping 0.8 |
| `spring.settle` | duration 400, damping 1 |
| `spring.release` | duration 400, damping 0.8, with velocity |
| `pressScale` | 0.97 |
| `pulse` | skeleton opacity 1 to 0.5, 900 ms, alternating; still with reduce motion |
| `haptic.step / commit / landing / success / error` | selection / light / medium / success / error |

`haptic` needs `expo-haptics` (new dependency; this replaces the 2026-10-09 deferral).

### Trøjerummet 4: components

Every component: variants and states listed here; hit target ≥ 44; an accessible name that includes its value and state; press feedback from `pressScale`; reduce-motion keeps opacity only.

#### Trøjerummet primitives
| Component | Variants | States / notes |
| --- | --- | --- |
| `Text` | the type roles | colour by semantic name only; scales with Dynamic Type |
| `Stack`, `Inline`, `Inset`, `Screen`, `Divider` | spacing by token | no other layout styling on screens |
| `Pressable` | — | press scale, haptic by token |
| `Button` | primary, secondary, destructive, text; size default, `compact` *(2026-12-01)* or `small` *(2026-12-03)* | disabled, loading; one primary per screen. `compact` is a `secondary` pill 40 high with a 44 hit target, for one quiet action beside an identity (Profil: **Rediger**). `small` is a pill `size.buttonSmall` (32) high with `headingSm` label and `space.md` sides, still a 44 hit target; it is the one action inside a bar (`AttentionBar`), so the bar keeps air around it |
| `IconButton` | plain, soft *(2026-12-02)*, filled, onPhoto | `soft` is round on `fillSecondary`: every close and back button |
| `Icon` | one set | no text glyphs as icons |
| `Switch` | — | on = `fillPrimary` |
| `SegmentedControl` | text, number | selected = raised cell, never black. Cells share the width; a cell may take more when its label is longer *(2026-12-01)* |
| `TextTabs` | text, `season` *(2026-12-01)* | 3px underline slides. `season` sets the labels in `seasonMd` and scrolls sideways; no item is muted |
| `TextField`, `AmountField`, `CodeField` | | error text below; keyboard type set |
| `ListRow` | link, value, switch, status, destructive | hairline; no cards |
| `ScreenHeader` | tab (screenTitle + count + action), drill (back + title) | |
| `Sheet` | form, confirm, door | grabber, drag to dismiss |
| `Toast`, `Banner` | neutral, error; offline | |
| `AttentionBar` *(2026-12-02)* | — | `attention` fill, alert icon, one message, one `small` primary button *(was `compact` until 2026-12-03: it filled the bar)*. Only when something on the screen waits for the user; absent otherwise |
| `Skeleton` | shaped like content | opacity pulse |
| `Avatar` | 32, 48, 64 | initial fallback |
| `Crest` | club, league, nationalTeam; sizes | text fallback; light plate in dark mode when the mark needs it |
| `JerseyPhoto` | tile, hero, thumb, strip | 4:5; skeleton; never a price on a photo |
| `StatusPill` | attention | only "waiting for you" |
| `ProgressBar` | determinate | |

#### Trøjerummet domain components
| Component | Contents and rules |
| --- | --- |
| `JerseyTile` | photo; crest, club, season; one second line (player). One badge top-left on the photo: `StatusPill`, else a small lock disc when the jersey is private (decided 2026-11-28). Size and condition are not on tiles. Variant `offer` *(2026-12-01, another Collector's jersey on a Søg catalog page)*: photo with the mark **Åben for bud** top-left, as the tile's one badge (`StatusPill`), when the jersey is open for bids; no photo count (decided 2026-12-01); season in `seasonMd` with the size trailing ("str. M"); type and player; Handle and city (city per Vis by). No crest or club line where the page already names the club. Condition is still not on a tile |
| `JerseyRail` ("Stativ") | heading, rail line, slices; one slice expanded; group by team, decade or league. `strip` *(2026-12-01)*: rail line and up to five slices edge to edge, no heading, none expanded, no grouping (Profil) |
| `CrestFilterBar` | "Alle" + crests; underline slides; the crest is the filter |
| `CrestRow` *(2026-12-01)* | up to five `Crest` 40 spread over the width, then "+n" for the rest in `label`, `contentSecondary`. Shows what is collected; it is not a filter and has no selected state |
| `VisibilityControl` *(2026-12-01)* | a `SegmentedControl` (text) with three cells, **Privat**, **Synlig**, **Åben for bud**, and one `caption` line under it for the chosen step. Exactly one is chosen. Accessible name: "Synlighed" plus the chosen step |
| `SeasonTabs` *(2026-12-01)* | `TextTabs` `season`: **Alle** first, then seasons, newest first. Only seasons from which at least one Collector has a non-private jersey are listed; there is no muted or disabled season (decided 2026-12-01) |
| `WishTile` *(2026-12-01)* | a grid cell the size of a `JerseyTile`: the neutral wish jersey (one grey outline of a jersey on a hanger, drawn once; no club colours, no crest, no player, no number; decided 2026-12-01), a title in `seasonMd`, uppercase and one `caption` line. Grey is the Ønsker idea: a wish is grey until it is found |
| `JerseyHeader` | crest, club, type and player, season |
| `FactsRow` | up to four free columns: large value, caption. No box |
| `ConditionScale` | Five stars with halves, 1–10 stored; tap or drag; number and one word under the stars; "stand 8" in lists *(until 2026-12-03 a 1–10 number row with "1 er slidt, 10 er som ny"; superseded by Revision 2026-12-03 · Opstramning)* |
| `SizeSegment` | XS–XXL as choice chips in the Type look (ink outline when chosen, `fill.secondary` otherwise), `minHeight` and `minWidth` 44; the row wraps at large text and no size breaks inside its word; the one size picker (Ønsker adds "Alle" first) *(until 2026-12-04 a `SegmentedControl` `number` `grow`; superseded by Nicklas on 2026-12-04, see Revision 2026-12-03 · Opstramning part 3)* |
| `PhotoStrip` | edge-to-edge photos (back, details, signature) |
| `OwnerRow`, `ThreadRow`, `ChatBubble`, `BidCard`, `MessageComposer` | as in the current lock, restyled. `ThreadRow` `jerseyBids` *(2026-12-01)*: one row for all incoming pending bids on one jersey. `ThreadRow` `bid` *(2026-12-01)*: one waiting bid on the screen a `jerseyBids` row opens. See Changes 2026-12-01, second set |
| `WishMatch`, `WishRow` | match is a large photo; searching is a hairline row |
| `PileRow`, `PhotoPickerGrid`, `BulkGrid`, `ApplyToAllDock`, `SeasonChoice`, `MoveTarget` | bulk add |
| `HungUpScene` | rail plus up to eight jerseys |
| `EmptyState` | left-aligned heading, one line, action, and a real object (rail, hangers, jerseys). Never centred illustration |
| `NotificationRow` | topic with Push and Mail switches |
| `PaywallSheet` | |
| `VerifiedBadge`, `TradeGateSheet` | deferred with Trust; do not build |
| `TabBar` | stays `NativeTabs` as in the current lock (system Liquid Glass; Material on Android). Only the tint comes from tokens. **The floating pill in the mockups is not to be built** |

### Trøjerummet 5: patterns

#### Revision 2026-12-02 · Tappable things look like buttons

Decided by Nicklas 2026-12-02 after testing on a phone: loose text did not read as something to press. Board: "Forslag · Fælles · Knapper i stedet for løs tekst".

1. **An action in a screen's top row is a pill with an icon**: `Button` `compact` with `icon` (Kamera, Fortryd, Flyt fotos) or a trailing chevron when it moves on (Spring over). Never a bare text button.
2. **Close and back are the same round button on every screen**: `IconButton` `soft`. `DrillHeader` uses it.
3. **A further choice under a row of options is a pill**: `Button` `compact` (Anden sæson, Ved ikke, Vælg alle, Ret on the bid note, Flyt hertil).
4. **A message that needs an answer is an `AttentionBar`**, not a line of text with a link: "1 trøje mangler sæson" with **Tjek**. The message names what is missing when every waiting jersey misses the same thing.

Stays text: the third choice under two full-width buttons (Se samlingen, Annuller) and `ListRow` with a chevron. `Button` `compact` is secondary. The action inside an `AttentionBar` is `Button` `small`, primary.

Copy: **Ret bunker** on the overview is now **Flyt fotos** (the screen it opens keeps its title); **Tjek nu** is **Tjek**.

Open: the camera's "Vælg fra galleri" still is plain text on the dark camera chrome, and screens outside the add flow are not yet swept for rule 1 and 3.

*Vælg fotos (decided 2026-12-04, Nicklas).* On Vælg fotos the camera is an icon-only `IconButton` `soft` (camera, spoken "Kamera") at the right of the top row, so the row reads close · title · camera and the long title keeps one line; a round soft button still reads as a button. The photo count above the grid ("7 fotos") is dropped, since the dock already says **Sortér *n* fotos**; **Vælg alle / Fravælg alle** stays a `Button` `compact` pill, and its row wraps at large text. *(Until 2026-12-04 rule 1 named Kamera here as a `Button` `compact` with an icon, and the grid had a count left of the pill; superseded on this screen only.)*

Screens follow page 20, row by row: start and add, collection, search and bid, inbox, wishlist and Plus, profile, system. Behaviour not named below stays as the current lock describes it.

Changes from the current lock:
- **Collection shortcuts** are removed; the crest filter bar is the only quick filter (2026-11-29).
- **Welcome** follows page 20 and replaces the first-session welcome (2026-11-29). **Flow** (2026-11-30, decided by Nicklas): "Kom i gang" starts with the Collector's own photo and its analysis, with the Kom i gang sheet after; a jersey on the rail opens the try-it result; "Jeg har allerede en konto" opens the sheet. The jersey wall and "Brug mit eget foto" are gone.
- **Collection**: title with raised count; crest filter bar replaces shortcut chips and the facts block; Gitter/Stativ switch. *(Superseded 2026-12-03 by "Samling 2.1" below.)*
- **Own jersey**: photo, `JerseyHeader`, `VisibilityControl`, bid row, `FactsRow`, `PhotoStrip`. No player block, no label box. *(Until 2026-12-01 this line ended "`PhotoStrip`, switches" and had no `VisibilityControl`; superseded by Nicklas, see Changes 2026-12-01.)*
- **Bulk add**: select all → piles form while a condition question is offered → overview with "Samme for alle" → check only the uncertain → fix piles by tap-then-tap → hung up, with undo.
- **Search**: league logos without boxes; team crests with names; underline tabs.
- **Send bud** and **Indbakke**: see Changes 2026-12-01, second set.
- **Wishlist**: a found wish is a large photo with the action; others are rows.
- **Profile and settings**: flat list with current values; "Notifikationer" (Push and Mail columns), "Privatlivsvalg", "Data og samtykke", help and about.
- **Trade gate** and "Dine oplysninger": deferred until an SMS provider and a retention rule exist.

#### Changes 2026-12-01 (decided by Nicklas)

Three boards on page 20 replace earlier ones: **Profil · Samlingen er identiteten** replaces 11 Profil, **Egen trøje · Synlighed i tre trin** replaces 03 Egen trøje, and **Søg · Klub · Sæsoner og ønske** replaces Søg · Klub · Arsenal. The earlier boards stay on the page with "Forældet" before their name. Where this text and the boards disagree, this text wins. Dark mode, large text, loading, empty and error states are not drawn for any of the three; the tokens and the system boards are the rule, and each ticket lists what it could not see.

**Own Profil front** (the collection is the identity)
1. `ScreenHeader` tab: **Profil**, with one `IconButton` filled: settings (the same glyph and target as before). The board also draws a share button: it is **deferred, not dropped** (decided 2026-12-01) and returns when a public profile page exists.
2. Identity: `Avatar`, Handle in `label` 18, one `caption`-sized line in `contentSecondary` with the city per Vis by and nothing else ("samler siden *år*" on the board is dropped, decided 2026-12-01; no stored fact says when a Collector began collecting), and trailing a `Button` `compact` **Rediger** (opens Rediger profil). The two wide buttons are gone.
3. `JerseyRail` `strip`: the rail line edge to edge and under it the Collector's five newest jerseys as slices (first photo, hanging from the rail, bottom corners `sm`, `space` 2 between). Fewer than five jerseys: the slices keep their width and start at the left. A tap on a slice opens that jersey, as a tile in Samling does (decided 2026-12-01).
4. Under the rail, one line: the jersey count in `seasonMd` with "trøjer på stativet" in `body`, and trailing the text action **Se som andre** with a chevron.
5. `heading` "*n* klubber og landshold" (the Sides collected), then `CrestRow`, the sides with the most jerseys first. A tap on a crest opens Samling filtered to that side, through the crest filter Samling already has (decided 2026-12-01).
6. `ListRow` value: **Favoritter** (count), **KitCollective+** (status). Nothing else.

Rules: no stat card, no chart and no number without its object (principle 3); the counts sit on the rail and over the crests. A private jersey may be on the owner's own rail and in the owner's own count; **Se som andre** shows neither.

**Own jersey: Jersey visibility**
- `VisibilityControl` sits directly under `JerseyHeader`, above the bid row. The two `Switch` rows **Åben for bud** and **Privat** at the bottom are gone, and with them the helper "Slået fra, fordi trøjen er privat".
- A tap chooses and saves; there is no Save. The control shows the new step at once and goes back with an error `Toast` when the save fails.
- The line under it, one per step. Drawn: **Åben for bud**: "Andre kan finde trøjen under Søg og sende dig et bud." Not drawn (proposed, flag before shipping): **Privat**: "Kun du kan se trøjen." **Synlig**: "Andre kan se trøjen, men ikke byde på den."
- The lock disc on a `JerseyTile` still means private. The bid row shows only while the jersey has unanswered bids, whatever the step.
- "Egen trøje · Åben for bud · slået til" (the toast) and "17 Mørk · Egen trøje" were drawn with the switches; read them with the control in their place.

**Søg: Club page**
1. Drill `ScreenHeader` (back), then `Crest` 52, the club in `title` and one `caption` line that counts every non-private jersey and then those open for bids: "4 trøjer, 1 åben for bud" (as the board draws it since 2026-12-01).
2. `SeasonTabs` with a hairline under the row. It lists only the seasons from which at least one Collector has a non-private jersey; no season is muted or disabled (decided 2026-12-01). The chosen season is `contentPrimary` with the 3px underline, the others `contentSecondary`. **Alle** is chosen on entry. Choosing a season filters the grid in place; it does not open a new page.
   - **A season label never breaks** (Nicklas, 2026-12-01; an early draft set "11/1" over "2" and "ALL" over "E"). Each label is one unbroken line at its full width: it does not wrap, does not break inside the label, does not shrink and is not truncated (in React Native: `numberOfLines` 1 and no flex shrink on the item).
   - The row is one line and scrolls sideways when the seasons do not fit. The last label in view may be cut by the screen edge; that shows there is more.
   - At the largest Dynamic Type size the row is still one line: it grows taller, it does not wrap to a second line.
   - No such rule is written for `CrestFilterBar` or for the season on a `JerseyTile`. The tile's code already holds its season to one line, but that line may truncate, which a season label here may not. This rule covers `SeasonTabs` only.
3. Grid, two columns: one `JerseyTile` `offer` per jersey, never one per photo. It lists every non-private jersey, as `CONTEXT.md` says, with those open for bids first; a jersey open for bids carries the mark **Åben for bud**, top-left on the photo where `JerseyTile` puts its one badge; the photo count is left out (decided 2026-12-01).
4. `WishTile` as the last cell: the neutral wish jersey, **Ønsk en trøje**, "Få besked, når den findes". It opens Nyt ønske with the club filled in; without Plus it opens the paywall first, as **Ønsk denne** does.

Rules: the wish tile never shows a named player, club colours or a real jersey photo. The **neutral wish jersey** is one grey outline of a jersey on a hanger, drawn once (the node "Neutral ønske-trøje" on the board "Søg · Klub · Sæsoner og ønske"; decided 2026-12-01). It still has to be exported from Paper as an asset before ticket 39 or mail 11 can use it; no other jersey may stand in for it. A jersey that is open for bids is told apart by the mark's words, not by colour alone.

**Where the Club page pattern applies**
- **National team page** ("Søg · Landshold · Danmark"): follows the same pattern as the club page: count line, season row (the years), one card per jersey with the open-for-bids ones first, and the wish tile for that national team (decided 2026-12-01). The board is not redrawn; read it with the club page's parts.
- **Player page** ("Søg · Spiller · Lionel Messi"): one card per jersey, the photo count, the size and the collector line fit; the card keeps its crest and club line because the page spans clubs. It gets no season row and no wish tile (decided 2026-12-01): a player's seasons span several sides, and a Wishlist row has no player facet.
- **Kit page**: unchanged; it keeps **Ønsk denne**.

Decided 2026-12-01 (Nicklas), after this set was written, and moved out of the list below: no share button on Profil in the first version; "samler siden" dropped; what the rail and the crests open; the club page lists every non-private jersey; which seasons are in the row, and no muted season (which closes the contrast question about `#A9AAAE`); the national team and player pages; the neutral wish jersey.

**Open, to be decided before the tickets start** (do not resolve silently)
- *"+n" on the crest row*: what a tap on it opens is not decided (Samling without a filter would fit).
- *Avatar on Profil* is drawn at 56; the sizes are 32, 48 and 64. It stays 64 until a size is added.
- *The mark Åben for bud on a card* is decided (top-left, as the tile's one badge; no photo count). The board still draws it as a white pill bottom-right; the board loses.
- *The count line* with no jersey open for bids, and with one jersey in all, is not drawn.
- *Order inside the two groups* (open for bids, then the rest) is not decided; newest first is today's order.
- *The neutral wish jersey's values*: drawn as a 2.5 stroke in `#B9BAB5` on a `fillSecondary` ground with radius `lg`. The stroke colour is not a token and no dark version is drawn; until Nicklas says otherwise the stroke uses `rail` (`#C9CAC5` / `#37393E`), the nearest token, which also gives the dark version. (An earlier line here said the ground and the radius were off the scales; that was wrong.)
- *Crest size on the club page*: the board now draws 56; this text says 52.
- *Mid-size condensed print* is decided (2026-12-01): one role, `seasonMd` 28/30, wherever the boards drew 26, 28 or 30. It is in the type table and in the mobile theme.
- *Saira 700* is drawn for the seasons that are not chosen; the loaded weights are 800 and 600. They use 600.
- *Unanswered bids* when a jersey goes from Åben for bud to Synlig or Privat: `CONTEXT.md` does not say what happens to them.

#### Changes 2026-12-01, second set (decided by Nicklas)

Two more boards on page 20 replace earlier ones: **Søg · Send bud · Justér og besked** replaces 08 Send bud, and **Indbakke · Venter · Én række pr. trøje** replaces 09 Indbakke. The earlier boards stay on the page with "Forældet" before their name. Each is drawn in one state; dark mode, large text, loading, empty and error states are not drawn.

**Send bud: adjust and note**
1. Drill `ScreenHeader`, the jersey summary, **Dit bud** and `AmountField` as before; the number pad is open from the start.
2. Under the amount, three `Button` `compact` in one centred row: **− 50**, **+ 50**, **+ 100**. A tap changes the typed amount by that many kroner; typing on the pad still works and the two can be mixed. An empty amount counts as 0.
3. Under them one `ListRow` 56 high with hairlines above and below: a message icon, the Bid note on one line, and trailing the text action **Ret**. The note is optional and is sent with the bid. It is part of the bid, not a message of its own (decided by Nicklas 2026-12-01; `CONTEXT.md` → Bid), so in the conversation the `BidCard` shows it and no `ChatBubble` is added. The note is at most 280 characters. **Ret** opens a `Sheet` with one text field and the normal text keyboard; the number pad returns when the sheet closes. A note that is empty or only spaces is stored as nothing (all decided 2026-12-01). How the note looks on the `BidCard` is not drawn.
4. The dock is unchanged: the notice line, then the one `primary` Button that carries the amount.

Rules: the chips adjust, they never set an amount on their own, so the earlier ban on preset amount chips stands. The chips are not a second primary action. No other Collector's amount is shown here, as before.

**Indbakke: one row per jersey under Venter på dit svar**
1. `ScreenHeader` tab **Indbakke**, then `heading` **Venter på dit svar** (only when a bid waits).
2. One `ThreadRow` `jerseyBids` per jersey with at least one incoming pending bid, 96 high, hairline under: the jersey thumb (`JerseyPhoto` thumb, 4:5), a `label` line "club season, type" ("Arsenal 11/12, hjemme"), a `caption` line in `contentSecondary` ("2 bud, højest fra sofie.b", or "1 bud fra jonas1988"), and trailing the highest amount with "kr" in `seasonMd` on a 3px `attention` underline.
3. `heading` **Samtaler** and the `ThreadRow` `person` rows are unchanged.

**Indbakke: the bids on one jersey** (decided 2026-12-01; board "Indbakke · Bud på én trøje", approved that day without the bidder's city and without a profile photo)
1. A `jerseyBids` row opens this screen for its jersey. Drill `ScreenHeader` (back) with the title **Bud**.
2. The jersey summary, as on Send bud: thumb, club, one line of facts and the season in condensed print, with a hairline under. The board adds the line **Din trøje**.
3. `heading` "*n* bud venter på dit svar".
4. One `ThreadRow` `bid` per waiting bid, 76 high, hairline under, the highest amount first: a 48 circle with the Handle's first letter (no profile photo), the Handle in `label`, one line in `contentSecondary` with the time of the bid and nothing else (the board's city is left out), and trailing the amount with "kr" in `seasonMd` on the 3px `attention` underline.
5. A tap on a row opens the conversation with that Collector. Accepting and declining happen there, as today.

Rules: this list has no accept and no decline control. Every amount here waits for an answer, so every amount carries the underline.

Until a board says otherwise (decided 2026-12-01): jerseys under Venter på dit svar are ordered by their newest bid, newest first; a jersey with one bid opens this screen like any other; of two equal highest bids the earlier one is named on the grouped row and comes first here; when the highest bid is declined the next highest takes its place, and when a bid is accepted the others are declined and the row goes; a grouped row has no unread mark.

Rules: `attention` still means "waiting for you" and nothing else. The row shows one amount, the highest; the other amounts are behind the row. A jersey that was deleted keeps its bids waiting; its row uses the bid's stored snapshot.

Decided 2026-12-01 (Nicklas), after this set was written: the Bid note lives on the bid itself, not as a message of its own. It was the first item in the list below and has been moved out of it. Also decided that day: a grouped row opens a screen with the bids on that jersey (above).

**Open, to be decided before tickets 40 and 41 start** (do not resolve silently)
- *The note row* when empty, and the sheet **Ret** opens, are not drawn; the sheet follows `Sheet` `form`.
- *The Bid note elsewhere*: the `BidCard` shows it, but that look is not drawn; whether the grouped Indbakke row, push and mail show or quote it is not decided.
- *The steps* 50, 50 and 100 are a proposal. Not decided: what **− 50** does at 50 or less (the lowest bid the API takes is 1 kr), and whether there is a highest amount (none exists today).
- *The amount size*: the board draws 88/88; `AmountField` uses `numberXl` 52/52 and the nearest larger role is `heroTitle` 68/64. Unchanged from the gap in ticket 23.
- *The bids on one jersey*, not drawn: the screen after the last bid is answered, a deleted jersey, loading and error. The board draws "stand 8" in the summary, which Send bud's summary does not show; it is approved as drawn.
- *The time on a grouped row and the count beside the heading*, which the build keeps from the older lock, are not on the board. Keep or drop is not decided; they stay as built.

**Revision 2026-12-03 · Samling 2.1** (approved by Nicklas)

Boards on page 20:
- "Forslag · Samling 2.1 · roligere top, filtre og klubsæsoner": A, B and C.
- "Efter ophængning · tre destinationer", phone 1: Samling after a hang-up.

This revision **supersedes** the "Collection" line in Changes above (title with raised count, crest filter bar, Gitter/Stativ switch in the header).

*A · Samling*
- **Header:** "Samling" in `screenTitle` with the capture button (`add`) on the right. The raised count goes.
- **Summary line:** under the header, one `caption` line in `content.secondary` with the collection facts as text: "N trøjer · N hold · ældste fra YYYY". No stat cards, no charts.
- **Tool row:** one row of `fill.secondary` pills, 40pt high:
  - a search field "Søg i samlingen", which searches only the Collector's own jerseys. Søg stays its own place for everything else;
  - a sort pill ("Nyeste ▾": Nyeste, Ældste sæson, Hold A–Å);
  - a filter `IconButton`;
  - a view `IconButton` that switches Gitter ⇄ Stativ.
  - An active filter shows as a removable chip at the end of the row.
- **Side chips** replace the crest filter bar and its "+n":
  - "Alle N" (selected, `fill.primary`), then one chip per Side with crest, name and count, sides with the most jerseys first. The row scrolls horizontally.
  - A tap on a side chip opens that side's page (C), not a filtered grid.
- **Tiles** keep the 4:5 photo and the caption (side name in `heading-sm`, season in `seasonSm`, player in `caption`). A tile shows at most one status pill top-left, in this priority:
  - "Ny": `fill.primary`; it lasts until the next visit to Samling, after a hang-up.
  - "N bud": the bid colour, as today.
  - "Mangler sæson" or "Mangler hold": `warning`. The season slot then shows "–" in `content.muted`.
- **After a hang-up:** the new jerseys come first, marked "Ny". One line under the side chips reads "N mangler · gør dem færdige ›" while the session has unfinished jerseys, and leads to the check flow. No toast.

*B · Filtre*
- **The sheet:** the filter `IconButton` opens a `Sheet` "Filtrér", with "Nulstil" on the right. It has three groups of `filter` chips:
  - **Årti**: 90'erne, 00'erne, 10'erne, 20'erne.
  - **Type**: Hjemme, Ude, Tredje, Målmand.
  - **Vis kun**: Åben for bud, Med spillertryk, Signeret, Mangler data.
- **Primary button:** "Vis N trøjer", with N live before the tap.
- **Exception to the lock:** this sheet is the one sanctioned place for kit-type chips on Samling. It **supersedes** "Kit-type chips (Hjemme/Ude/Tredje) on Samling" under Chip → Unsupported, for this sheet only, never as a row on the screen.

*C · Klubside (Side page)*
- **Header:** opened from a side chip. One row holds the back button, the crest and the side name (`screenTitleSm`).
- **Progress:** under the header, "N/M" in `seasonMd` (owned in `content.primary`, total in `content.muted`), the span in `caption` ("hjemmetrøjer fra 2002 til 2014"), and a progress bar.
- **Seasons:** a three-column grid of the side's seasons in order.
  - An owned season shows the jersey photo and the season in `seasonSm`, and opens the jersey.
  - A missing season shows an empty `fill.secondary` tile with a hanger outline, the season in `content.muted`, and "+ Ønsk". A tap creates a Wish for that side and season.
- **Data:** it needs the side's season master data (Track B). Until that exists for a side, the page shows only the owned jerseys, without N/M or missing seasons.

*Unchanged:* Stativ keeps its rail and grouping; only its switch moves into the tool row. Empty Samling stays as locked.

*Open:*
- Three-column density for large collections is not drawn.
- How "Ny" behaves across many imports in a row is not decided. Proposal: the latest hang-up only.

**Revision 2026-12-03 · Opstramning** (approved by Nicklas; board "Forslag · Opstramning · topbarer, faner, stand og mærker (udkast)", sections 1, 3 and 4, Paper page 20; section 2, the tab bar, is locked under Tab bar → Revision 2026-12-03). It wins over the older lines it names.

*1 · One rule for the top row.* The round button and the title share one row; there is never an empty row above a title.
- **Root place** (the five tabs): no back or close. Title (`screenTitle`) and at most one action on the same row (`ScreenHeader` `tab`).
- **Sub-page** (one step down inside a tab): back chevron left, then the side's `Crest` 40 when there is one, then the title, on one row (`DrillHeader`). This replaces the catalog drills (club, national team, kit, player), the peer profile and Vælg sæson, which put back on its own row above a `PageIdentity` block. The 52 crest under a separate back row goes; Samling 2.1's side page already follows this row.
- **Presented over the tabs** (capture screens, sheets, a full-screen modal such as the foreign jersey): close (X) left, title, and at most one compact action right, on one row. Capture screens that stack X above `screenTitle` (overview, check, piles, pick photos, offline, upload failed, camera denied) move to this row.
- **Exception**: the Ét flow stage keeps back + progress on one row and the title under it. That row is not empty, so it stands.
- **One button**: every back and close is `IconButton` `soft`. The plain variant (conversation, se-som-andre, code screen), `onPhoto` back on a full-screen modal, `arrow-back`, and hand-built `Pressable` buttons go. The code screen's back moves from the bottom to the top row.
- Revision 2026-12-02 rule 2 stays; this adds where the button sits.

*3 · Condition with stars, one size picker.*
- **`ConditionScale`** becomes five stars with halves: 1–10 stays the stored value (½ star = 1). Each star is 44pt, so it is tapped or dragged; a drag fills across the stars. Under the stars: the number in `seasonSm` style ("9/10") and one word: 1–2 Slidt, 3–4 Brugt, 5–6 God, 7–8 Meget god, 9 Næsten som ny, 10 Som ny. The word says it is the jersey's condition, not a review. Unset shows five outline stars and "Vælg stand".
- **Motion**: each half step is a `selection` haptic; the star under the finger scales to 1.1 and settles (`spring.snappy`, no overshoot); number and word cross-fade. Reduced motion: no scale, fade only. Screen reader: adjustable, value "9 af 10, næsten som ny".
- This replaces the 1–10 number row, the "1 er slidt, 10 er som ny" hint, the Trøjerummet 6 row "thumb follows the finger; number grows 1.15", and the accessibility-floor note on 35pt cells. Lists still read "stand 9".
- **`SizeSegment`** is the one size picker: `SegmentedControl` `number` `grow`, XS–XXL. Chips for size (first-session details, the own-jersey edit sheet) and the wishlist's own radio group move to it; Ønsker adds "Alle" as the first segment.
  - *Changed 2026-12-04 (Nicklas):* `SizeSegment` is choice chips in the Type look, not a `SegmentedControl`. Seven equal segment cells broke "Alle" and "XXL" inside the word already at normal text and stood apart from the Type choices on Ønsker. The chips share one line at normal text and wrap at large text.

*4 · Even crests, short copy.*
- **Crests**: the transparent margin of every mark is trimmed when the mark is stored, so marks fill the `Crest` box alike. Sizes stay 20, 28, 40, 52; `crest.xs` 16 is unused and may go. Every `Crest` that has a side passes its mark: capture and wishlist crests that today show only a letter are a bug, not a style.
- **Copy as buttons** on root places:
  - The profile prompt banner becomes one chip, "Udfyld profil ›", with a quiet close.
  - The offline banner becomes a small pill, "Offline", with an `attention` dot (the token that replaced `warning`); its message moves to the pill's accessibility hint.
  - "Bud kan lande i Indbakke i baggrunden" is removed.
  - Ønsker without Plus: one heading ("Få besked, når den dukker op") and the button; the explaining sentence goes.
  - Empty states: one line and one button.

*Open:* the code-side crest trim (at ingest or in a one-off script over existing marks) is for the spec to decide.

### Trøjerummet 6: motion

Gate: tab switches and keyboard do not animate; screen transitions are the platform's; lists do not animate in; only `transform` and `opacity` (a childless absolute element may animate width).

| Moment | Behaviour | Haptic |
| --- | --- | --- |
| Sorting | photo travels to its pile; crest fades in 80 ms later | none |
| Hung up | up to 8 jerseys drop 24pt and swing ±3°, 45 ms apart, under 700 ms | landing, then success |
| Rail | tapped jersey comes forward, neighbours give way | commit |
| Condition | fill follows the finger across the stars; star under the finger scales to 1.1; number and word cross-fade *(until 2026-12-03 "thumb follows the finger; number grows 1.15")* | selection per half step |
| Found wish | grey to colour 600 ms; underline draws. Once per match | success |
| Bid accepted | buttons crossfade to status; system line rises 8pt | success |
| Paywall (2026-11-30) | the trial sheet opens on the rail; a drawn jersey drops 24pt onto it and swings ±3° once, under 700 ms. No bundled photo | none |

**Revision 2026-12-02 · Bulk add while Vision works** (approved by Nicklas; boards "Forslag · Bulk 1½ · Gør fotos klar" and "Forslag · Bulk 2 v2 · Hold og sæson findes undervejs" on page 20, with their motion notes). This is the one exception to "lists do not animate in", and only on these two screens:

| Moment | Behaviour | Reduce motion |
| --- | --- | --- |
| Gør fotos klar | each photo made ready is laid on top of a deck of the newest three, from up to 8° tilt and slightly above to its resting tilt, 200 ms, `easing.out`. The bar and "X af N" count photos ready | the deck stands still and straight; only the number changes |
| New pile on the sorting screen | the row's text rises 12pt and fades in, 180 ms, only when a new pile forms; the photo still travels to its pile (Sorting above) | the row appears without movement |
| Side lands on a pile | the dashed crest slot of "Læser trøjen" gives way to the crest, which fades in, and the grey title gives way to the side name in `content.primary`, fading in, 160 ms (`motion.land`). Opacity only, no colour animation | switches without animation |
| Season lands | "Finder sæson" (`caption`, `content.secondary`) gives way to the season in `seasonSm`, fading in, 160 ms. The year does not count up | switches without animation |

The sorting title stands still while Vision sorts; "N trøjer fundet" under the progress bar counts the piles. Not built from the board: the small photo that flies off toward Vision on "Gør fotos klar" (flag before adding). *(The title and the line under the bar are superseded by "Fra bunke til trøjer" below.)*

**Revision 2026-12-02 · Fra bunke til trøjer** (approved by Nicklas; storyboard "Storyboard · Bulk · 1 Bunken" to "4 Landingen" on page 20 and the prototype `fra-bunke-til-troejer.html`). The sorting screen shows the wait as a deck that becomes jerseys. It follows Vision's real answers (grouping chunks, identity reads) and holds them back only for the first jersey's moment. Jerseys found but not landed stay in the deck, also after sorting has ended.

| Beat | Behaviour | Reduce motion |
| --- | --- | --- |
| 1 Bunken | every photo not on a row yet lies in one deck (only the top six are drawn, each a little askew). The top photo riffles out and back (150 ms each way, then a pause) while Vision reads | the deck stands still |
| 2 Samlingen | when a jersey is found, its photos leave the deck and stack (380 ms); the deck steps back, smaller, above the list | no movement; the row appears |
| 3 Forvandlingen | the first jersey of a run only, and only once Vision has read it (revised 2026-12-03): the first jersey read gets the moment, and after 8 s without a read the run goes on without it. The stack straightens (170 ms), turns away in depth to edge-on (150 ms, a quarter turn with perspective, not a squeeze) and the card turns in from the other side (220 ms), showing what the read delivered. The card holds about 1 s, and no row lands behind it meanwhile | not shown |
| 4 Landingen | the card flies to the top of the list, shrinks and fades (360 ms), and the row's photos grow in where it landed (revised 2026-12-03: they no longer rise from below). New rows land at the top, and the rows under them glide down (`motion.duration.base`) instead of jumping | the row appears at the top |
| 5 Resten i fart | later jerseys fly from the deck straight to the top row (280 ms), one after another. Six may wait their turn (revised 2026-12-03 from three: about two seconds of rows); older ones land at once once the first jersey's moment is over | rows appear at once |

Header: the title is "Finder dine trøjer" until the first jersey has landed, then "N trøjer fundet"; under the bar "Bladrer i N fotos", then "N fotos tilbage", then "Alle N fotos er sorteret", with "X af N" photos on the right. A row only shows what Vision (or the Collector) has delivered: after the read, a jersey without a side is "Ukendt trøje" with the `StatusPill` "Vælg hold", and one without a season shows "Vælg sæson". Tokens: `motion.pileToJersey`. Only `transform` and `opacity` move, on the UI thread (Reanimated). Not built from the prototype: the "Se overblikket" button rising at the end; the condition question stays the way on.

**Revision 2026-12-03 · Ét flow, one stage, five beats** (approved by Nicklas)

Sources:
- Storyboard "Storyboard · Ét flow · v2 · med reaktioner" on page 20.
- Prototype https://claude.ai/artifact/BZA3hSn673ANmtTVhY1Qyj, version 7.
- Research, market comparison and the review against the animation skills `animate-expo`, `expo-animation` and `improve-animations`: `.scratch/Research/bulk-flow-motion.md`.

This revision **supersedes** "Bulk add while Vision works" and "Fra bunke til trøjer" above. The deck, the landing queue and the tokens stay; the per-screen choreography is replaced.

*One stage.*
- "Gør fotos klar" and the sorting screen become one screen. The photos the Collector picked are the same elements from the pile to the collection; no beat restarts or swaps screens.
- Single and bulk adding share the stage. With one photo, beat 3 is skipped.

*Header.*
- One row holds the round back button (left) and one progress bar for the whole flow, which never resets (Duolingo pattern; no empty row above the title). The bar's fill:

  | Beat | Fill |
  | --- | --- |
  | Getting ready | 0–40 % |
  | Sorting | 40–55 % |
  | Reading | 55–95 % |
  | Done | 100 % |

- Under that row, the title (`screenTitleSm`) and one counter line.
- While Vision works, back means "Fortsæt i baggrunden": the work continues and nothing is lost. On the finished screen the back button fades away.

*After beat 5.*
- **Nothing reaches the collection before "Hæng N trøjer op".** Until then every jersey is a draft in the capture session, which survives closing the app.
- **The finished screen's buttons:**
  - Primary "Se trøjerne" goes to Samling with the new jerseys first.
  - Secondary "N mangler · gør dem færdige" appears only when there are unfinished jerseys. It opens them one at a time in the existing check flow, then returns.
  - A quiet third line "N fotos uden trøje" appears only when there are loose photos, and goes to `unassigned`.
- **Unfinished jerseys and loose photos stay in the session.** Leaving parks it as today (`overviewLeaveAction`), shown on Samling as a "Fortsæt" row with count and age.
- **A save that fails** counts as not hung. The finished screen shows "N kom ikke op · Prøv igen" as a row instead of stopping the moment. Offline stops the batch and keeps the rest as drafts (`hangUpJerseys`).

| Beat | Title | Behaviour | Reduce motion |
| --- | --- | --- | --- |
| 1 Valgt | "N fotos valgt" | The picked photos lift a little (`easing.out`, 200 ms), then fly one by one in a gentle arc onto one pile (`easing.inOut`, ≤ 350 ms each, ~180 ms apart). Each settles from 1.02 (180 ms). Counter "X af N i bunken" | the photos fade into the pile |
| 2 Gør klar | "Gør N fotos klar" | The pile breathes (scale 1 → 1.015, 2 s loop). The top photo gets a tick (0.9 → 1, 200 ms, `easing.out`) and goes to the back. "X af N" counts photos ready | the pile stands still; only the number changes |
| 3 Finder og sorterer | "Finder dine trøjer" | While grouping runs, the same pile keeps breathing, and a sheet rises to use the wait. It asks condition (`ConditionScale`), then size for most of the jerseys (both shared, `applySharedCondition` / `applySharedSize`), with "Spring over" and "Sortér selv i stedet". Kit type is not asked: Vision suggests it per jersey. After 5 s one line appears: "Vi kigger på kraver og sponsorer…". When the groups arrive, the loop finishes its cycle, then each photo flies to its stack (≤ 350 ms, `easing.inOut`). A stack is named once one of its jerseys is read | stacks appear; names switch without movement |
| 4 Læser | "Læser dine trøjer" | Stacks become rows in place, without reordering. A row resolves where it stands: the crest fades in from 0.9 (200 ms, no overshoot), and the text and counter update. A doubtful row (season or kit type) shows 2–3 suggestions inline (none preselected); the list makes room with a layout transition, not a height animation. Under the jersey rows: "N fotos uden trøje" (to the existing sorting place, `unassigned`) and a failed-upload row with "Prøv igen", as on today's overview. Bottom: primary "Hæng N trøjer op" (N = the jerseys that can be saved, `canSave`) and quiet "Fortsæt i baggrunden" | rows switch without movement |
| 5 Hængt op | "N trøjer hængt op" | The hang-up itself, started by the Collector's tap on "Hæng N trøjer op". Rows let go (text fades out from the bottom up). The jerseys being saved gather in an arc into one stack while the saves run one at a time (`hangUpJerseys`); unfinished jerseys and loose photos fade away and stay as drafts. The stack fans out only once the saves have answered (the only spring with overshoot: dampingRatio 0.8), and the big number counts up to the jerseys actually saved (~0.7 s). Then the best find ("Ældste trøje …") and the buttons appear. "Se trøjerne" can be tapped as soon as the fan starts; a tap jumps to the end state. This replaces the separate "Hængt op" screen and its drop-and-swing (Trøjerummet 6, "Hung up") for this flow | fades and the counter only |

*Choreographer* (the backend fills a queue; the screen empties it at its own pace):
1. The backend starts on "Sortér" and never waits for the screen. Beat 1 needs no data.
2. Every number on screen is metered: one step per ~0.5 s, never jumping or going backwards. The floor shrinks with volume, so the screen never holds back what Vision has found (about 8 s at most for "Gør klar").
3. Answers land one at a time (~0.3 s for stack names, ~0.45 s for rows). Beyond `LANDING_BACKLOG` (6), the backlog lands at once.
4. A beat ends only when three things hold: its backend step is done, its minimum time on screen has passed, and its loop has finished the current cycle.
5. A second grouping wave (more than 20 photos) only adds stacks and rows; it never re-sorts.
6. A failure or timeout lands as an "Ukendt trøje" row through the same queue, never as a toast. Its "Vælg hold" opens the club picker (`ClubPickerOverlay`, seeded with what Vision read) over the stage; after a pick the row asks its season itself. Not Bekræft, and not its jersey index *(decided by Nicklas 2026-12-04)*.

*Motion rules* (the animation skills, binding on this flow):
- Easing, durations and springs come only from `theme.motion`: `easing.out` for enter and exit, `easing.inOut` for movement across the screen, and no ease-in anywhere. One move is ≤ 350 ms (≤ 700 ms in beat 5). Calm comes from rests and staggers between moves, not from slow moves.
- No overshoot outside the beat 5 fan, and nothing scales up from less than 0.9.
- Only `transform` and `opacity` animate. Cards have one fixed size and use `scale`, not `width`/`height`. Rows move with `translateY` or a layout transition.
- Every move runs on the UI thread (Reanimated `withTiming`/`withSequence`); the JS thread only feeds the queue. The breathing loop is a Reanimated CSS animation stopped at a cycle boundary.
- Title changes crossfade over 200 ms, with a 2px blur on the outgoing text.

*Haptics* (only what the Collector causes, plus success):

| Moment | Haptic |
| --- | --- |
| Tap on "Sortér" | `impactAsync(Light)`, same frame as the lift |
| Choosing a season suggestion | `selectionAsync()` |
| The saves have answered and the big number lands | `notificationAsync(Success)`; `notificationAsync(Error)` instead when none got up |
| Rows, stacks, the gather | none |

*Verify.* Feel is judged in a release or TestFlight build on the slowest phone we support, with 7, 30 and 100 photos, not in Expo Go. Check that `CADisableMinimumFrameDurationOnPhone` is set (120 fps).

*Open.*
- Decided 2026-12-03: sure jerseys are saved only by the Collector's tap on "Hæng N trøjer op". There is no automatic save.
- Not drawn yet: the Live Activity for "Fortsæt i baggrunden" (native build), and club set progress on the finished screen (needs season master data).

Everyday: press 0.97; segment and switch 180 ms; filter underline 220 ms; sheet spring; toast in 200 / out 150; skeleton pulse.
These replace the 2026-10-09 first-session brand moments where they overlap; the Vision scan moment stays.
Verify on a real device in a release build.

**Revision 2026-12-04 · Ét flow · upload først, løbende trøjer** (approved by Nicklas after testing 104 photos on his iPhone)

It changes the order of work behind the stage, how beats hand over, and leaving. The beats, motion rules and haptics of "Ét flow, one stage, five beats" stay unless named here.

*Why.* With 104 photos the app closed at the move from "Gør klar" to sorting (all thumbs went inline in one request), the Collector waited for every photo before anything was sorted, and could not leave while photos were being made ready.

*Order of work.*
1. **Upload first.** After "Sortér", each photo is made small on the phone and uploaded to the server in small batches. The stage's "Gør klar" counter counts photos uploaded. No request carries more than one batch of photo data.
2. **The server groups in batches.** Grouping starts as soon as the first batch of 20 is uploaded, not after the last. Each batch gets the stacks found so far as prior groups, so a back in a later batch can join its front from an earlier one. Batches never re-sort earlier stacks; a later batch may only add photos to a stack or start new ones.
3. **Reading follows grouping per stack.** A stack is read as soon as it is grouped, not after all grouping ends.

*Beats hand over early.*
- **Rule 4 of the choreographer changes for beats 2–4:** a beat ends when its minimum time on screen has passed, its loop has finished the cycle, **and either its backend step is done or the next beat has enough to show**: beat 3 starts when the first stacks exist; beat 4 starts when **3 jerseys are read** (or all are, if fewer). The rest land through the same queue as they come; rows never reorder. *(Until 2026-12-04 a beat waited for its whole backend step.)*
- The counter line says what is still arriving ("12 af 34 trøjer læst"); the progress bar keeps its beat ranges and fills with the work done, never backwards.
- "Hæng N trøjer op" counts only the ready jerseys; it can be tapped before the rest are read. Jerseys still being read stay as drafts.

*Leaving while it works ("Gå ud – vi giver besked").*
- Leaving is allowed **once every photo is uploaded**. Before that, back means "Luk", as today, and the stage says the upload must finish first.
- After upload, the back button reads "Gå ud – vi giver besked". **If push is not allowed**, a tap opens a sheet that asks for it first ("Slå beskeder til, så siger vi til, når dine trøjer er klar") with primary "Slå beskeder til" and quiet "Bliv her". Without push the Collector stays on the stage; there is no way out that loses the notice. *(Decided by Nicklas 2026-12-04: push is required before leaving.)*
- The server sends **one push when the jerseys are ready to approve** (all read, or all that will be read): "Dine trøjer er klar · Hæng dem op". It opens the stage at beat 4. No number (Nicklas, 2026-12-05): the server knows which stacks are read, not which jerseys can be saved, so only "Hæng N trøjer op" on the stage and Samling's "N klar til at hænge op" carry N. The existing "Bunkerne er klar" push for sorting is replaced by this one for this flow.
- On Samling the parked session shows as today ("Fortsæt"), with "N klar til at hænge op" when there are ready jerseys.

*Grouping quality.*
- Front and back of the same jersey must land in one stack. Vision compares colours and pattern, sponsor, collar, crest and kit maker, and treats a back with name and number as the back of a front with the same kit, not as a new jersey. Measured on a fixed test set of the Collector's own photos (`.scratch/vision-qa`); a change ships only if it does not lower the share of correct stacks.

*Calm header.* The rule "one row holds back and the progress bar, title under it" holds for every beat, including the first and second, where today the back button sits alone under the bar. Titles are short enough for one line at large text ("Gør fotos klar", "Finder trøjer", "Læser trøjer"); the number moves to the counter line. In the condition sheet, "Spring over" and "Sortér selv i stedet" are compact pills (Revision 2026-12-02).

*Open.*
- Whether the per-stack read is a separate call per stack or batched per grouping batch is for the spec.
- The Live Activity stays out of scope.

### Trøjerummet 7: accessibility floor
WCAG AA for text and essential controls; 44pt targets (`ConditionScale` stars are 44pt; drag and an adjustable accessibility role stay required); Dynamic Type without clipped heights; screen-reader name with value and state; reduce motion.

**Large text** *(decided 2026-12-02, Nicklas; ticket 35 saw six of nine screens broken at `accessibility-extra-large`)*
1. **Guaranteed range.** Every screen is fully usable, nothing lost and every control reachable, from the smallest size up to `accessibility-extra-large` (AX3). At AX4 and AX5 it stays readable and reachable by scrolling; it need not look finished.
2. **Height is a minimum, never a fixed value.** A container holding text takes its token height as `minHeight` and grows with its content. No fixed `height` on a row, header, chip, button or banner that contains text.
3. **Big roles are capped, the rest scale in full.** `display`, `title`, `season`, `seasonMd` and `numberXl` scale with Dynamic Type only up to a multiplier of about 1.3 (`maxFontSizeMultiplier`). `heading`, `headingSm`, `body`, `label` and `caption` scale in full.
4. **Titles wrap and are never dropped.** A screen title, sheet title, club name and any capped role may wrap onto a second line; it is clipped with an ellipsis only from the third line. `numberOfLines` is for secondary text (meta lines, snippets, captions), and only where the full text is one tap away.
5. **No mid-word breaks.** A word is never split across lines (the season-label rule, extended to club names, titles and labels). A word that is too wide at AX3 is a layout bug.
6. **Groups of controls wrap.** A row of chips, steps or buttons that no longer fits moves to a second line. The Send bud steps (**− 50**, **+ 50**, **+ 100**) stay visible and tappable at AX3. At normal sizes the lock's one row stands.
7. **Two-column grids become one column from AX1** (`accessibility-medium`) upward. A `JerseyTile` caption is never pushed under the tab bar: the list gets the bottom inset.
8. **Label and value rows stack.** In a list row with a label and a value (Settings "E-mail"), the label sits above the value when the value would make the label wrap. A label never breaks inside a word.
9. **Sheets.** Maximum height is the screen minus the safe areas, the content scrolls, and the primary action sits in a pinned dock under the scroll area and is never off screen. A button's height is `minHeight`; its label may wrap.
10. **Tab bar.** The native tab bar keeps its own size.
11. **Hit targets** stay at least 44 and grow with their content, never shrink.
12. **Proof.** A ticket that changes a screen lists what it saw at medium and at AX3, with screenshots. A Device flow sets the size with `content_size` and sets it back to `large` when it ends; a simulator left at AX3 makes every later check look broken. "Not seen at AX3" is stated, not implied.

### Trøjerummet 8: deferred and open
- `web` and `admin` keep their current rules. *(Until 2026-12-01 this line also said that e-mail keeps the old palette and the identity wash; superseded by Revision 2026-12-01, see Patterns → Transactional e-mail.)*
- Logo and app icon: brand kit v2.0 "Skjoldet" since 2026-11-30 (see Logo). *(Until 2026-11-30 this line said "Logo and app icon are unchanged"; superseded by Nicklas.)*
- Remote (server-sent) themes: the `Theme` object is serialisable so they can be added; not built.
- Dark mode is drawn for two screens only; the tokens above are the rule for the rest. Check each on device.
- Open since 2026-12-01: the list under Trøjerummet 5 → Changes 2026-12-01 → Open.
- Not drawn: low-confidence confirm, code errors, search loading and offline, seller declines, price skeleton, store unavailable, birthday/gender/about sheets, plan "none".

## Goals

Status: `locked`

**Problem**: Collectors have no serious place to register and scan a football-shirt collection. Operators have Catalog peek without photos, users, or navigation. Implementing agents have no visual lock, so they invent taste. Collectors fail as slow capture and noisy chrome; operators fail as a spreadsheet the agent styled.

**Audience**: Nordic collectors (Denmark first, then Sweden and Norway) on `mobile` and `web`. Staff access on `admin`. Implementing agents composing Expo, Astro, and Admin SPA screens.

**Outcomes**: Jersey #2 in under 45 seconds. The collection scans as a photo grid, not a spreadsheet. A public Astro link looks like the same product when pasted into a Facebook group. On `admin`, an operator can search and filter stamdata, see KitPhoto, and take down one UserJersey without invented chrome. Missing decisions are flagged, not filled with taste.

**Evidence**: Product PRD (`.scratch/Business/PRD.md`) UX principles; registration-speed research (`.scratch/Research/jersey-registration-speed.md`); lock interview (Vinted IA + Base grayscale + one wash); Gap 2026-08-23 (Uber Base dashboard refs + grill: Staff access, Take-down, ADR-0018, ADR-0019); Gap 2026-08-23 brand book v1.0 (`.scratch/collection-main-screen/claude-design/KitCollective-brand-book-v1.html`) for type families and scale; collection 3a artifact for Samling chrome (`.scratch/collection-main-screen/claude-design/KitCollective-samling-og-genveje-3a.html`); Gap 2026-08-23 Tilføj trøje hi-fi (`.scratch/jersey-upload/claude-design/`) for capture spine only — Confirm body is this file, not the Stamdata/Detaljer tabs in that artifact; Gap 2026-08-28 Indbakke hi-fi (`.scratch/inbox/claude-design/KitCollective-indbakke.html`, frames 4a–4i) for inbox chrome only — throwaway `apps/mobile/src/prototype-inbox/` is not the contract; Gap 2026-08-28 own Profil hi-fi (`.scratch/profile-settings/claude-design/KitCollective-profil.html`, frames 5a–5o) for own-collector Profil chrome only — throwaway `apps/mobile/src/prototype-profile/` is not the contract. Wireframe PNGs in that folder are IA only.

**Priorities**: On `mobile` / `web`: owned photo and capture speed over catalog completeness. On `admin`: scannable rows over photo-as-layout. All surfaces: grayscale chrome over a mascot brand hue. Data marks over decoration.

**Constraints**: No archive kit renders in Expo, Astro, or OG until rights are resolved. KitPhoto may render on `admin` only. No emoji as illustration. Clients do not import `apps/api` or `packages/db`. `mobile` / `web` copy is Danish-first; `admin` chrome is English; CatalogLabel follows the surface locale (`da` on Expo/Astro, `en` on admin), never the English seed string as the Danish name. Hit targets ≥ 44×44 on `mobile`. On `admin`: table row 48px; icon actions 32×32 with an accessible name; toolbar primary/destructive 44×44. WCAG AA for text and essential controls. `prefers-reduced-motion` has a still equivalent. `admin` is light only.

**Non-goals**: A component library for its own sake. Cloning Uber or Vinted branding. Importing Base Web. Price, buy/sell, or marketplace listing UI. Serving `KitPhoto` to collectors. A “+ New” catalog-create control in this admin increment. Inventing a second mark or a mascot. Danish chrome as the admin default.

Flag missing context; do not invent priorities.

## Principles

Status: `locked`

**Jersey first**: The collector’s photo is the interface; chrome is grayscale scaffolding.
- **When it collides**: On `mobile` and `web`, identity wash, badges, and metadata yield to the photo. On `admin`, this principle yields to **Rows first**.
- **Follow**: A collection card where the jersey fills the tile; club is `heading-sm`, season · type is `mono` under it.
- **Violate**: A Fantasy-style gradient fill behind the jersey photo.
- **Goal it serves**: Scanable collection; photo as product image.

**Fast capture**: One confirm screen beats a complete wizard.
- **When it collides**: Extra fields yield to time-to-Save. A cleaner-looking second tab yields if it hides a field Save requires.
- **Follow**: Confirm hub shows a pinned **Bekræft** header, jersey index with add after the last jersey, a horizontal photo strip, then two drill rows; club search, club-scoped season, and kit-type chips live on **Data**; size, condition, and optional **Noter** live on **Detaljer**. Optional player / notes sit off the required path and never block **Gem**. Save does not wait on Vision.
- **Violate**: Stamdata | Detaljer tabs on Confirm. A Shirt Squad–style twelve-step form before the row exists. Star ratings for condition. A “Brug” tap on every high-confidence Vision hit.
- **Goal it serves**: Jersey #2 in under 45 seconds.

**Structure without a mascot color**: Black, white, and gray carry hierarchy. One identity wash is garnish only.
- **When it collides**: “Make it more branded” yields to grayscale UI. Gradients never encode status or fill a primary CTA.
- **Follow**: Primary **Save** is black on light / white on dark.
- **Violate**: A cyan primary button, or three washes used as success / warning / info.
- **Goal it serves**: Quiet, Base-like structure; identity without a newbie palette.

**Marks from data**: Country / league / club / player use a licensed mark when one exists; otherwise a monogram. Never emoji.
- **When it collides**: An empty slot stays a monogram. Agents flag missing assets; they do not invent crests.
- **Follow**: A club row with a crest or the letters from `CatalogLabel` on a gray tile.
- **Violate**: ⚽, a made-up shield, or an archive kit JPEG used as a club logo.
- **Goal it serves**: Catalog truth in the UI; no decoration pretending to be stamdata.

**Rows first** (`admin` only): The table is the interface; photos are evidence.
- **When it collides**: Jersey first yields on `admin`. 4:5 collection layout does not come across. A missing thumb is an empty 32px slot, not an invented crest and not a stretched archive JPEG as a club mark.
- **Follow**: A Kit or UserJersey row with primary label, meta columns, and a 32px square thumb; full photo on drill.
- **Violate**: Admin home as a two-column 4:5 grid of archive `KitPhoto` tiles.
- **Goal it serves**: Operator can scan stamdata and collectors without invented dashboard chrome.

Flag missing context; do not invent new rules.

## Scope

Status: `locked`

**Included** (surface → depth):
- `mobile` (Expo, iOS/Android): collection grid, empty state, add / confirm / Save, gallery-first onboarding and camera-on-repeat, search as its own place (Søg tab, not in the collection header), genveje chips + Tilpas (Sheet manager, not a tab), Indbakke (Beskeder | Aktivitet, conversation, Detaljer, empty), Send bud from another collector’s UserJersey (under Søg), own Profil (identity card, unique username, About me, location country → city search / popular / free tag, favorites as other collectors’ UserJerseys, settings hub, cookies, log out), native tab bar (Samling · Indbakke · Søg · Ønsker · Profil) with capture as the Samling header action, not a tab. Capture Photo slots on Confirm: four universal roles (Forside / Bagside / Venstre / Højre) plus many optional Andet photos (free Beskrivelse), max 10 photos per UserJersey.
- `web` (Astro): public collection page, single UserJersey page, Open Graph image and title — same tokens so a shared link is recognisably KitCollective. Thin: no login mutations, no capture UI.
- `admin` (Vite + React SPA): email/password login (same Identity); waffle places **Master Data** | **User Data** (routes `/stamdata`, `/collectors`); search + Filters control; hairline data table with pagination; 32px square thumb on Kit and UserJersey rows; Mark/monogram on club, league, player, season, and user identity rows; row drill; Take-down confirm; promote/demote with last-admin and self-demote guards. English chrome. Light only. KitPhoto may render here.

**Excluded** (with reason):
- `api` and catalog peek (`GET /v1/catalog/peek`): unstyled Nest HTML, not product UI (ADR-0016). Peek is not retired by this gap.
- Marketplace listing chrome (price, buy, boost, ratings on cards): product is a catalog, not Vinted-the-marketplace. Bid amounts live in Indbakke / Send bud, never as overlay on a Samling tile. Own Profil does not host “my listings”, payments, postage, help, about, or legal as primary places.
- Collector **gender** as a profile field: nothing in the product uses it this gap. Birthday stays.
- Archive `KitPhoto` bytes on Expo, Astro, or OG: `admin_only` until rights are resolved.
- Emoji as icons or category marks.
- Importing Base Web. Cloning Michelangelo Studio as a full product (sidebar, “+ New”, metric table pills). Admin header cluster (search + pin + notifications + help + waffle + profile) is owner-directed from Michelangelo Studio this gap.
- Bulk row actions and a “+ New” catalog-create control.
- Zebra-striped tables. 4:5 collection grid as the admin home.

**Deferred** (with reason):
- `admin` dark mode: this gap is light only; flag, do not invent.
- Scoped staff roles UI (moderator who cannot see everything).
- Catalog writes (labels, Kit create/edit, `rights: public`).
- IAP paywall. **Ønsker is now its own native tab** (slot 4; Indbakke is slot 2). The Ønsker screen reuses List-row manage rows and the existing pickers — do not invent a new wishlist-row primitive. Do not add a sixth tab (Android caps at five).
- Other-collector Profil depth beyond the Detaljer stub (handle + jersey count + city). Own Profil is in scope this gap; do not copy own settings onto the other collector.
- Android-specific Message composer chrome (Material field / FAB send). One composer contract; OS keyboard is the platform exception.
- Expo Web as a first-class surface. Indbakke wide layout (4i) is the token/layout rule if a host is ≥1024 wide; it does not make Expo Web first-class.
- KC mark on **Profil** header (not locked; flag, do not invent).
- Identity wash variants 2 and 3: no named job yet.
- Player portraits, league badges, and club crests as shipped artwork: UI slot is locked; assets are not.

Flag missing context; do not expand scope.

## Architecture

Status: `locked`

**Layers**: foundations → tokens → components → patterns.

**Naming**: Purpose-encoded. Semantic tokens in UI (`color.content.primary`, `space.inset.md`). Primitives (`gray.0`, `gray.100`) only inside token files. Do not name tokens after hex or after Uber/Vinted.

**Source of truth** per decision type:
- What a thing *is* (Kit, UserJersey, CatalogLabel, Save): `CONTEXT.md`.
- Visual and interaction rules: this file.
- Machine-readable tokens for agents that look for Google Labs `DESIGN.md`: repo-root `DESIGN.md` (YAML front matter). Same values as this file; **this file wins** on conflict.
- Why a hard-to-reverse product trade-off exists: `docs/adr/`.
- Uber Base and Vinted: references for taste, not dependencies and not copy-paste APIs.

**Placement rule**: A new visual decision lands in the lowest layer that can express it. A one-off screen color is a missing token — flag it. A new button look is a missing component variant — flag it. Admin-only density and page regions live under Foundations → Layout / Spacing as surface-specific usage, not a second design system and not a new layer. Do not add a layer.

Flag missing context; do not invent layers.

## Ownership

Status: `locked`

**Visual direction**: Nicklas (including Admin SPA).
**Tokens / foundations**: Nicklas.
**Components**: Nicklas (new primitives and variants).
**Review / escalation**: Agents apply this file and flag gaps. Unresolved visual disagreement goes to Nicklas, not a new principle in a PR. Admin dark mode and “+ New” are out of this gap — flag them; do not invent. Admin Data table zebra follows Base Data Table (`fill.secondary` / `surface`).

Route requests. Do not assign authority.

## Foundations

### Color

> **Revision 2026-11-28 (Trøjerummet)** changes this on `mobile` only for surfaces its milestones have migrated; until then the text below applies. See the revision near the top of this file.

Status: `locked`

**Purpose**: Grayscale structure so jersey photos dominate. Status color is functional. Identity wash is garnish, not a brand primary.

**Roles**:
| Role | Meaning |
| --- | --- |
| `canvas` | App/page background |
| `surface` | Cards, fields, sheets |
| `surface.raised` | Overlay sheet sitting on a scrim |
| `content.primary` | Titles, primary labels, primary icon |
| `content.secondary` | Captions, helper text |
| `content.muted` | Placeholder, de-emphasized meta |
| `content.inverse` | Text on primary fill or on dark photo scrims |
| `border.subtle` | Card edge, input outline |
| `border.strong` | High-emphasis hairline (selected card, if a line is used) |
| `fill.primary` | Primary button fill (black on light, white on dark) |
| `fill.secondary` | Secondary / quiet fill |
| `danger` | Destructive or invalid. Never the only error signal |
| `warning` | Caution that is not data-loss |
| `success` | Completed, saved, matched |
| `info` | Neutral system notice (not the identity wash) |
| `identity.wash` | Single cyan→violet gradient garnish |
| `scrim` | Dim behind sheets |

**Usage**: Select semantic roles in UI. Primary actions use `fill.primary`, never `identity.wash`. Selected chips use `fill.primary` / inverse content or a strong border — not a wash. Vision suggestions use existing surface + content roles; do not invent a “AI purple”.

**Relationships**: Elevation uses `surface` / `surface.raised` plus scrim, not a random lighter hex. Focus uses the border/focus foundation, not the wash.

**Constraints**: Text and essential controls meet WCAG AA against their surface. Color is never the only error or selected signal. `identity.wash` is forbidden: behind a jersey photo, on body text, on a primary CTA, as success/warning/danger/info. Revision 2026-12-01: the identity colours are not used on `email` at all; the 2026-10-10 exception for the magnets of the tactical board is withdrawn with the board (Patterns → Transactional e-mail). Wash variants 2 and 3 are deferred. `admin` uses the **light** aliases only — do not apply dark semantic aliases on that surface. Own Profil dark (hi-fi 5o) uses **these** dark aliases — do not copy the artifact hex `#0B0B0B` / `#1C1C1C` / `#2E2E2E` as new tokens.

**Example** *(not a rule)*: Collection screen `canvas`; jersey tile `surface` with photo full-bleed inside the radius; caption `content.secondary`; **Save** `fill.primary`. Admin table: Base Data Table zebra (`fill.secondary` / `surface`); hover is one shade darker (`border.subtle` on a gray row, `fill.secondary` on a white row). Not `identity.wash`.

**Exceptions**: Photo pixels are not tokens. A user JPEG may be any color; chrome around it stays grayscale.

**Primitive values** (light):
| Primitive | Value |
| --- | --- |
| `black` | `#000000` |
| `gray.0` | `#FFFFFF` |
| `gray.50` | `#F4F4F4` |
| `gray.100` | `#E8E8E8` |
| `gray.400` | `#6B6B6B` |
| `gray.600` | `#5E5E5E` |
| `gray.900` | `#000000` |
| `danger.500` | `#B42318` |
| `warning.500` | `#F5A623` |
| `success.500` | `#0E8345` |
| `info.500` | `#276EF1` |
| `identity.wash.start` | `#00D4F5` |
| `identity.wash.end` | `#6B2FFF` |

**Semantic aliases (light)**: `canvas` → `gray.0`; `surface` → `gray.0`; `surface.raised` → `gray.0`; `content.primary` → `black`; `content.secondary` → `gray.600`; `content.muted` → `gray.400`; `content.inverse` → `gray.0`; `border.subtle` → `gray.100`; `border.strong` → `gray.900`; `fill.primary` → `black`; `fill.secondary` → `gray.50`; `scrim` → `black` at 40% opacity.

**Semantic aliases (dark)**: `canvas` → `gray.900`; `surface` → `#1A1A1A`; `surface.raised` → `#2A2A2A`; `content.primary` → `gray.0`; `content.secondary` → `#C2C2C2`; `content.muted` → `#8A8A8A`; `content.inverse` → `gray.900`; `border.subtle` → `#333333`; `border.strong` → `gray.0`; `fill.primary` → `gray.0`; `fill.secondary` → `#2A2A2A`; `scrim` → `gray.900` at 60% opacity. Status primitives stay the same hues; check AA on the dark surface and flag if a control fails.

`identity.wash`: linear gradient `start` → `end`, used at low opacity (about 12–24% fill) or as a thin (2px) rule / header strip. Never opaque full-bleed on a content card that holds a jersey photo.

Flag missing context; do not invent values, tokens, variants, or rules.

### Radius

> **Revision 2026-11-28 (Trøjerummet)** changes this on `mobile` only for surfaces its milestones have migrated; until then the text below applies. See the revision near the top of this file.

Status: `locked`

**Purpose**: Two families so surfaces feel like Base cards and actions feel tappable, without rounding the jersey into a pill.

**Scale**:
| Token | Value | Use |
| --- | --- | --- |
| `radius.xs` | 4px | Tiny nested tags only |
| `radius.sm` | 8px | Buttons; nested surfaces inside a card |
| `radius.md` | 12px | Default cards, photo tiles, banners |
| `radius.lg` | 16px | Sheets, dialogs, large containers |
| `radius.pill` | 999px | Chips, search field |

**Usage**: Photo tiles and collection cards use `radius.md`, not pill. Buttons use `radius.sm` (rectangular 8px), not pill. Chips and search use `radius.pill`. Nested child radius shrinks one step (card `md` → nested `sm`). Admin table thumbs use `radius.sm` (32×32), not `radius.md` and not pill.

**Relationships**: Layout clips the photo to the tile radius. Border follows the same radius.

**Constraints**: Do not use 0px on interactive elements. Do not put `radius.pill` on a jersey photo tile.

**Example** *(not a rule)*: A collection tile at `radius.md` containing a full-bleed photo; a dock **Save** button at `radius.sm`.

**Exceptions**: System sheets may use the platform’s own top-corner radius. Match `radius.lg` when we draw the sheet ourselves.

Flag missing context; do not invent values, tokens, variants, or rules.

### Motion

> **Revision 2026-11-28 (Trøjerummet)** changes this on `mobile` only for surfaces its milestones have migrated; until then the text below applies. See the revision near the top of this file.

Status: `locked` (Gap 2026-10-09: brand moments in the first session)

**Purpose**: Quiet confirmation that something happened. Never celebration, never decoration. The one exception is the three **brand moments** below.

**Scale** (Base-adjacent):
| Token | Duration | Use |
| --- | --- | --- |
| `motion.fast` | 200ms | Pressed/hover color, chip select |
| `motion.base` | 300ms | Sheet present, tab content fade |
| `motion.slow` | 400ms | Rare: large contextual reveal (empty → first tile) |
| Easing | `cubic-bezier(0.4, 0, 0.2, 1)` | Default in/out |

**Usage**: Animate opacity and transform only. Stack push/pop uses the platform push (`animation: default`) from `stackScreenMotion` so every **drill** feels the same; reduced-motion is a fade with no travel. Parent overview **index** screens use `animation: none` (`stackRouteMotion`) so a tab jump after a finger-swipe does not play a second sideshift behind the pager. Tap on the bottom nav has no extra animation (the OS owns the switch) *(superseded 2026-12-03: a tap moves the row like a swipe; see Tab bar → Revision 2026-12-03)*. On the five **parent overview** homes only, a horizontal pager follows the finger between places; those homes are prefetched so the destination is already painted. After the finger lifts, the row settles with `motion.base` (no bounce), then `router.navigate` hops the Liquid Glass pill. Native tab `contentStyle` is canvas so attach is not a white React Navigation flash. All five overview homes stay mounted in each pager (changing pager children snaps native to index 0). On blur, neighbour pages stay in the tree on the same render — a `useEffect` hold is one frame too late and paints the host page while NativeTabs still shows the outgoing tab. After `PLACE_PAGER_HOLD_AFTER_BLUR_MS` (450) the outgoing pager parks on its host page off-screen. InteractionManager is too early for that park. Indbakke’s Beskeder | Aktivitet consume that swipe until the inner edge, then the pager continues to Søg or Samling *(superseded: Indbakke is one list, no top tabs, so the swipe goes straight to Søg or Samling; see Inbox → Revision 2026-10-10)*. Other moments that earn motion: shutter feedback, sheet present/dismiss, Vision suggestion fade-in, Top tabs underline, and the collection empty shirt diagram. No bounce, no confetti. No auto-playing loops on load except a loading indicator and the collection empty diagram (transform only; reduced-motion = still).

**Relationships**: Reduced-motion still states use the same layouts at rest.

**Constraints**: `prefers-reduced-motion: reduce` → durations ~0 / no transform travel. Shutter may keep a one-frame highlight. Loading indicators may remain if they are the only progress signal.

**Example** *(not a rule)*: Capture full-screen modal covers the tabs in `motion.base`; Vision chips fade in with `motion.fast` when the suggestion arrives.

**Exceptions**: Platform keyboard and system share sheets use OS motion.

**Brand moments** (Gap 2026-10-09, decided by Nicklas): three places in the **first session** may move more than the scale allows, because that is where a new collector decides whether the product is alive. Everywhere else the rules above hold unchanged.

| Moment | Where | Motion | Timing |
| --- | --- | --- | --- |
| Jersey wall | Welcome (splash) | Three columns of jersey tiles drift vertically, neighbours in opposite directions, the wall tilted about 6°. Copy and actions rise in once. | Drift loops at 22–32s per column, linear. Rise 520ms, 90ms stagger. |
| Jersey to stage | Try-it demo: tray → stage | The chosen tile travels from the tray to the stage and grows; the other tiles sink and fade. One light haptic on landing. | About 420ms, spring with a small overshoot. |
| Vision at work | Try-it demo and the first-session Vision wait | A scan line passes over the photo, a ring pulses once on the crest when the club resolves, and club / season / type resolve one row at a time. | Scan 900ms per pass. Row reveal 260ms. |

The first jersey landing in **Samling** stays inside the scale: `motion.slow`, as already listed.

**Brand-moment constraints**:
- At most one brand moment on screen at a time, and never on a screen where the collector is typing.
- Motion never blocks input: every action is tappable while it plays.
- Still opacity and transform only. The travelling tile is a scaled transform, not an animated layout.
- `prefers-reduced-motion: reduce` → the wall is a still, the tile cross-fades into the stage, the scan line is omitted, and rows appear without travel.
- No new colors, no confetti, no sound. The jerseys are the only color.
- The stage is 4:5, the same crop as a jersey tile, so the photo is never letterboxed or cropped on the way in.
- A time shown to the collector (the demo's seconds counter) must be a measured value for real Vision, not a chosen one.

**Brand-moment gaps** (flag, do not invent): no tokens exist for the durations above (`theme.motion.duration` has only press / quick / base / slow). "One light haptic on landing" (Jersey to stage) is deferred: `expo-haptics` is not a dependency and stays out until Nicklas approves it. The shared Button has no on-dark variant, so the first-session screens use `OnDarkButton` (inverse semantic tokens, same layout) until a lock decision adds one. Whether the scan line also applies to the everyday **Tilføj trøje** Vision wait outside the first session is undecided. Source of the wall photos (showcase endpoint or KitCollective's own photos) is undecided. Reference: Paper page `02 First session & Auth`, Proposal B.

Flag missing context; do not invent values, tokens, variants, or rules.

### Layout

Status: `locked` (Gap 2026-08-23: collection home regions = 3a. Gap 2026-08-28: Indbakke regions = 4a–4i. Gap 2026-08-28: own Profil regions = 5a–5o). Chip row = genveje (Chip / Collection shortcuts). Brand-book Hjemme/Ude on Samling is **not** layout.

**Purpose**: A Vinted-like scan of owned jerseys on `mobile` / `web`. Add is capture, not a listing. Public web is the same product at read-only depth. `admin` is a Base dashboard: table, search, filters; photos are evidence, not the layout. Indbakke is collector-to-collector messages on `mobile`, not a marketplace inbox.

**Regions (mobile)**:
| Region | Meaning |
| --- | --- |
| Screen | Full viewport plus safe-area insets |
| Header | **Overview title is one recurring role** across the five parent places (Samling · Indbakke · Søg · Ønsker · Profil): title in `display` 28, via `ScreenHeader` (`CollectionHeader` matches it). Collection home: **Samling** (`display` 28) + count (`mono`) + capture Icon button (`add`, “Tilføj trøje”) top-right. No search, no profile, no wordmark, no KC mark. Indbakke list: **Indbakke** (`display` 28) only — no bell. Conversation: back + handle (`heading-sm`) + optional jersey context (`mono`) + overflow. Detaljer / Send bud / own-Profil drills: back + `title` 24 (drills stay `title`). Own Profil **home**: **Profil** (`display` 28) only — no KC mark, no bell |
| Body | Collection grid or confirm form. Chip row **under** the header when the collection is not empty (Collection shortcuts). Grid scrolls; last rows must clear the native tab bar. Indbakke: underline tabs then Thread row list, Activity cards, or Empty state `inbox`. Conversation: message column (dates, Bid cards, Chat bubbles) then Message composer. Detaljer and own Profil: grouped lists on `fill.secondary` canvas; groups on `surface`, `radius.md`, hairline `border.subtle` between rows |
| Footer actions | Primary/secondary buttons for the current task; pinned **Button dock** at the bottom on confirm and Cookie-indstillinger. Empty collection uses the Empty state hug action under the title — not a dock. Conversation uses Message composer, not Button dock. Send bud uses an in-body `primary` (not a dock). Own Profil home has no dock — last group clears the Tab bar |
| Tab bar | Floating bright-glass capsule `space.inset.md` from the sides and `space.inset.lg` from the bottom, `radius.pill`. Five icon-only slots (Tab bar). Content may show through behind it. Not a full-width labeled dock |

**Usage (mobile)**: Collection body is a **two-column** photo grid on phone. Jersey photos on tiles are cropped **4:5**. Caption under the photo: club (`heading-sm`) then season · type (`mono`). **Search is not in the collection header** — it is the Søg place (compass slot). Collection chips are **genveje**, not kit type (kit type stays on Confirm). **Tilføj trøje** (raised plus) opens the photo flow (gallery-first on first session, camera-first on repeat), not the overview, not “new shortcut”, and not a marketplace compose screen. “Same club” vs “New jersey” is a choice after Save, not inherited identity on **New**. Other collector screens (Søg, Indbakke, Profil, Detaljer, Send bud) use `title` 24 in the header unless a later lock says otherwise. Conversation header is the other collector’s handle, not `title`. Genveje manager is a **Sheet**, not a titled full-screen place.

**Indbakke (phone)**: Two underline tabs **Beskeder** | **Aktivitet** (Top tabs anatomy, Danish labels). One conversation model behind both — unread is shared. The native Tab bar **stays** on Samtale and Detaljer (native default — no hide-on-drill). Send bud is a Søg-stack screen: the Søg tab is the active place, not Indbakke.

**Own Profil (phone)**: Canvas `fill.secondary`. The native Tab bar stays on Profil home (Profil tab selected) **and on every drill off home** (native default — no hide-on-drill). Grouped lists match Detaljer: `surface` groups, `radius.md`, hairline rows. Identity card is a `surface` group, not a List row.

**Indbakke (wide, ≥1024)**: Same tokens. Left column ~360px = list + Beskeder | Aktivitet. Remaining width = conversation. Selected Thread row: `fill.secondary` plus a 2px `fill.primary` leading edge. Not a new desktop product. Expo Web remains deferred as a first-class surface — apply this only when a host actually presents Indbakke at that width.

**Usage (web)**:
| Surface | Rule |
| --- | --- |
| Single UserJersey | Centered column, max-width **640px** |
| Collection | Centered column, max-width **960px** |
| Collection columns | 2 below 768px; 3 from 768px; 4 from 1024px; never more than 4 |
| Open Graph | Canvas **1200×630**. User photo dominates. Club + season as text. Compact wordmark or KC mark allowed with the wash strip (Logo). `identity.wash` only as a thin top strip, never behind the jersey |

**Regions (admin)**:
| Region | Meaning |
| --- | --- |
| App header | Wordmark left (`kitcollective-wordmark-black.svg`, min 96px wide). Search field fills the remaining width between the wordmark and trailing actions (leading search icon, 48px tall pill — not a 28rem cap). Trailing Icon buttons 44×44: pin, notifications, help, waffle (places). Profile action: 32px circular monogram from the operator email + chevron; menu is email + Sign out — not the product shield. Pin / notifications / help are chrome-only this gap (empty menus; no pin API, no inbox, no help center). Header row 64px. No “+ New”. No Sign out as a text Button in the header. No lockup in the header (lockup is login). |
| Waffle places | Two tiles, icon above title: Master Data \| User Data. Routes stay `/stamdata` and `/collectors`. |
| Toolbar | Entity switcher in one underline tablist (Top tabs). Master Data: **Clubs** \| **Leagues** \| **Players**. The tab hairline spans the tab group only — not the full toolbar width. Filters is a rounded **Icon button** beside the tablist (opens a right **Sheet**; pressed when catalog filters are on). Search lives in the app header, not here. Pagination footer under the table: `caption` record count (page range) on the left, Previous / Next on the right. Club drill records use Chip pills, not this underline. |
| Body | Data table, full remaining width |
| Drill | Full page replacing the table, with back |
| Confirm | Sheet/dialog over the drill (Take-down, demote) |
| Login | Centered `surface` card, max-width **400px**. Lockup (`kitcollective-lockup-black.svg`, min 132px wide) above the Sign in heading. Not the wordmark (wordmark is app header). Not white variants (`admin` is light only). |

**Usage (admin)**: Desktop-first. Page inset `space.inset.lg` (24px). Content is **full width** of the viewport minus inset — not the Astro 960px column. Table row height **48px**. Hairline row dividers (`border.subtle`). Rows use Base Data Table zebra: odd rows `fill.secondary`, even rows `surface`. Hover is one shade darker (`border.subtle` on a gray row, `fill.secondary` on a white row). Selected/focus also use that darker fill plus `border.focus`. Kit and UserJersey rows include a **32×32** square thumb (`radius.sm`); missing photo = empty 32px slot, not a crest invented from `KitPhoto`. Club, season, and user identity rows use Mark/monogram, not a KitPhoto thumb. Click row → full-page drill with back. Take-down and demote confirm in a Sheet (`confirm`) over that page. Below **1024px**: table scrolls horizontally; do not invent a phone admin layout. No split-view detail pane. No bulk checkboxes.

**Relationships**: Grid gap is `space.gap.md`. Page inset is `space.inset.md` on `mobile` / `web` and `space.inset.lg` on `admin`. Cards use `radius.md` and `surface`. Type roles from Typography. Logo placement from Logo. Admin table cells use `type.body` for header and cells (header is the same size, bolder). Meta and season/ID cells stay `body` size in `mono` or `content.secondary`. The native tab bar is the OS system bar (the platform owns its material and elevation), not a layer on our Elevation scale.

**Constraints**: No price, buy, boost, or ratings on a collection card. Bid amounts belong on Activity card, Bid card, and Send bud only. The Samling capture button is capture, never “new shortcut”. Safe-area insets are required on `mobile`. Body must reserve space for the native tab bar + inset so tiles are not hidden (via `tabBarContentInset`) — do not invent a named pixel token for that reserve; flag if a host needs a named constant. Content must reflow; do not hard-code a pixel width for the **mobile** grid (columns are 2, tiles flex). Do not invent a fifth desktop column. Do not invent an admin split-view, “+ New”, or a 4:5 admin home. Brand-book mocks with a wordmark **collection** header or labeled flush tabs are **not** Samling layout. `admin` header uses wordmark-black (Logo).

**Example** *(not a rule)*: iPhone Samling: “Samling” + “8” + bell; two 4:5 tiles per row; glass pill overlapping the bottom of the grid. Astro collection at 800px viewport shows two columns inside 960px. Admin Stamdata at 1280px: full-width table of kits with 32px thumbs, Filters in the toolbar, click a row to a drill page.

**Exceptions**: Confirm/Save is a single column. Camera session is full-bleed preview with three slots overlaid, not a grid. Capture does not crop while shooting. OG letterboxes a 4:5 photo on 1200×630 — do not crop the jersey to 16:9. Admin login is a centered 400px card, not full-width. Public Astro has no tab bar. Own-Profil drills keep the native Tab bar (native default — home and drills both show it).

Flag missing context; do not invent values, tokens, variants, or rules.

### Typography

> **Revision 2026-11-28 (Trøjerummet)** changes this on `mobile` only for surfaces its milestones have migrated; until then the text below applies. See the revision near the top of this file.

Status: `locked` (Gap 2026-08-23: brand families). Do not take chips or labeled tabs from the brand book’s in-book app mocks.

**Purpose**: Product type, not system UI. Headings carry the KitCollective voice; body stays readable and secondary to the jersey photo. No UberMove.

**Families** (load as webfonts on `mobile`, `web`, and `admin`; system-ui is fallback only):
| Job | Family | Weights |
| --- | --- | --- |
| Headings and logo | **Archivo** | 400 (wordmark “Kit” only), 600 (UI headings), 700 (KC mark) |
| Body, labels, buttons | **IBM Plex Sans** | 400, 500 |
| Season, size, IDs, counts | **IBM Plex Mono** | 400, 500 |
| Hero numerals only (see **Numerals** below) | **Saira Extra Condensed** | 700 |

Do not mix a heading role onto Plex Sans. Do not set body copy in Archivo. Do not use Mono for paragraphs.

**Roles**:
| Role | Family | Size | Weight | Line-height | Tracking | Use |
| --- | --- | --- | --- | --- | --- | --- |
| `display` | Archivo | **32px** (default); **28px** on collection home “Samling” | 600 | 37px (32); 34px (28) | −3% | Rare large heading; collection home title |
| `title` | Archivo | 24px | 600 | 29px | −2% | Other screen titles (Søg, Indbakke, Detaljer, Send bud, Profil, Genveje, Ny genvej) |
| `section` | Archivo | 20px | 600 | 25px | −2% | Mid headings (picker title if not using `title`; empty-state title) |
| `heading-sm` | Archivo | 15px | 600 | 20px | −2% | Club name on a Jersey tile; collector handle on Thread row, conversation header, and Detaljer stub |
| `body` | IBM Plex Sans | 16px | 400 | 25px | 0 | Paragraphs, empty-state body, helper copy, Chat bubble text, thread snippet (one line, truncate) |
| `label` | IBM Plex Sans | 13px–16px | 500 | 18px (13) / 20px (16) | 0–0.01em | Buttons (16), chips (14), field labels (13) |
| `caption` | IBM Plex Sans | 12px–13px | 400 | 18px | 0 | Non-data meta (not admin table headers) |
| `mono` | IBM Plex Mono | 12px–14px | 400 | 18px (12) / 20px (14) | 0 | Season, kit type, size, collection count, IDs, relative time on Thread row and bubbles |
| `numeral` | Saira Extra Condensed | 32px (emblem `md`) / 38px (emblem `lg`) / 40px (collection facts) / 44px (season on own UserJersey detail) | 700 | equal to the size (never tighter — the face is tall and clips) | 0 | Digits, slash and en dash only. Never words |

**Numerals** (Revision 2026-10-10, decided by Nicklas; Paper page *04 Samling*, artboards *Samling / 01* and *Egen trøje / 01*, *03*). A fourth family, **Saira Extra Condensed 700**, exists for one job: numbers that are the subject of the screen, set like print on a shirt. It is the one deliberate step away from the Uber Base voice. It is used in exactly three places:

1. **Collection facts** on Samling (jersey count, club count, oldest season).
2. **Season** on own UserJersey detail, trailing the club name.
3. **Number emblem** (see Components → Number emblem).

Everywhere else numbers keep their existing role: `mono` for season · type on tiles and inline facts, counts beside headings, IDs and times. Do not set words, labels, prices, bid amounts, or body numbers in `numeral`. Do not use it on `admin` or `web`. One `numeral` block per screen region; an emblem list counts as one. If the webfont fails, fall back to Archivo 700 at the same size.

**Bid amount entry** (Revision 2026-10-10): the amount on Send bid is `mono` 56px / 500, line height 60px, tracking -0.03em, with **kr** in `mono` 20px `content.secondary`. The amount on a Bid card is `mono` 28px / 500. Those are the only `mono` sizes above 20px.

**One bold thing per block** (same revision). A data block has one emphasised line — the title, or the hero numeral. Facts under it are label-left / value-right List rows: label `body` in `content.secondary`, value `label` 16 (500) in `content.primary`, hairline between rows. Do not set several values in Archivo side by side; that is what made dense screens read as clumsy.

There is no extra 14px admin-only family. *(Superseded for `admin` by Revision 2026-12-04: `type.body-dense`.)* Admin uses the same roles; chrome in English.

**Usage**: One role per line of UI text. Collection tile is **two lines**: `heading-sm` club, then `mono` season · type. Do not join club and season into one `caption` string. Do not use `caption` as a button label. Do not use `display`/`title` inside a tile. On `admin`, table headers and cells share `body` size; headers use `label` weight (500). Season/ID/count cells use `mono` at that size. Bid **amount** on Activity card, Bid card, and Send bud field uses `mono` at **20px** / 24 line-height — not a new family, not Archivo, not a marketplace overlay on a tile.

**Relationships**: Title + supporting line stacks use `space.gap.sm`. Count beside “Samling” is `mono` 13px, muted. Label sits in buttons/chips with `space.inset` from Spacing. Wordmark and KC mark construction lives in the brand book; **where they appear** is Foundations → Logo.

**Constraints**: Body is at least 16px on `mobile` (`body`). Body and label follow Dynamic Type / font scaling; display/title/heading-sm may scale but must not blow the tab bar or two-column grid. Text is never the only state signal. WCAG AA against the surface. Brand book accent `#1F5EFF` is **not** a type color and is **not** this gap’s primary CTA — primary fill stays black.

**Example** *(not a rule)*: Collection home: Archivo `display` 28 “Samling” + Plex Mono “8”. Tile: Archivo `heading-sm` “F.C. København”; Mono “2023/24 · Hjemme”. Empty state title: `section`. Form helper: `body` or `caption`.

**Exceptions**: Legal / App Store fine print may use `caption`. System share sheets use OS type. If a webfont fails to load, fall back to system-ui with the same sizes — do not invent a fifth family (the fourth, Saira Extra Condensed, is the `numeral` role above and nothing else).

**Source**: Brand book v1.0 §06. In-book app mocks that still show kit-type chips or a wordmark collection header are **not** type or layout rules.

Flag missing context; do not invent values, tokens, variants, or rules.

### Logo

Status: `locked` (Revision 2026-11-30: brand kit v2.0, "Skjoldet", decided by Nicklas; placements from Gap 2026-08-24 carry over). **Supersedes** brand kit v1.0 (the "KC" plate, live Archivo text, `#0A0A0A`). Do not invent a stacked variant, a compact file, an outline variant, a second mark, or a mascot. Do not rename kit files. Do not redraw the shield or re-set the wordmark: copy the kit files.

**Purpose**: Recognise KitCollective on entry, share, and system chrome. Collection scanning stays jersey-first — the product name in the Samling header is the screen title, not the brand lockup. Catalog **Mark** (club/season crest or letter monogram) is stamdata, not this logo.

**Construction**: The shield ("Skjoldet") is three vertical stripes cut by a round collar at the top. The wordmark is "KitCollective" in Archivo 800, converted to outlines (no live text, no webfont needed). The lockup is the shield followed by the wordmark. The kit files are named `mark`; in prose call it the **shield**, so it is never confused with the catalog **Mark** component.

**Files** (kit names; black = ink `#1B1C1F` on light, white = `#FFFFFF` on dark):
| File | Role | Use |
| --- | --- | --- |
| `kitcollective-lockup-black.svg` | Lockup (shield + wordmark). Primary. | Login and welcome on a **light** canvas. Min 132px wide. |
| `kitcollective-lockup-white.svg` | Lockup on dark | Same jobs on a **dark** canvas (`mobile` / `web` only). Never on `admin`. |
| `kitcollective-wordmark-black.svg` | Wordmark (name only) | App header, navigation, narrow chrome on **light**. `admin` header. Min 96px wide. OG wash strip when a wordmark is needed — same file at chrome size; there is no separate compact file. |
| `kitcollective-wordmark-white.svg` | Wordmark on dark | Same jobs on **dark**. Never on `admin`. |
| `kitcollective-mark-black.svg` | The shield alone. Default mark where the name does not fit. | Splash screen (light), stamp on light. OG when a compact mark fits. |
| `kitcollective-mark-white.svg` | The shield on dark | Same on dark. Never on `admin`. |
| `kitcollective-favicon.svg` | Favicon (white shield on a rounded ink square) | Browser tab icon. `admin`: `/assets/kitcollective-favicon.svg`. |
| `kitcollective-appicon-ios-light.svg` | iOS app icon, light (ink shield on white) | iOS default appearance. |
| `kitcollective-appicon-ios-dark.svg` | iOS app icon, dark (white shield on ink) | iOS dark appearance. |
| `kitcollective-appicon-ios-tinted.svg` | iOS app icon, tinted (greyscale, `#E6E6E6` on `#000000`) | iOS tinted appearance; the system applies the tint. |
| `kitcollective-appicon-android-foreground.svg` | Android adaptive icon foreground (white shield, transparent, inside the safe zone) | Adaptive icon over background `#1B1C1F`. Also the monochrome (themed) layer. |
| `kitcollective-appicon-android-round.svg` | Android round (white shield on an ink circle) | Legacy round / Play icon. |

Expo cannot read SVG for icons and splash, so `apps/mobile/assets/brand/` also holds PNG renders of the same files with the same base name (`kitcollective-appicon-*.png` 1024×1024, the three iOS ones without an alpha channel; `kitcollective-mark-{black,white}.png` for the splash screen; `kitcollective-favicon.png`). A PNG is always rendered from its SVG, never drawn. E-mail uses PNG renders of the lockup (`apps/api/assets/email/lockup-{light,dark}.v2.png`) and, since Revision 2026-12-01, one pre-rendered image per headline and scheme in the same folder (Patterns → Transactional e-mail).

**Removed with v1.0**: `kitcollective-monogram-{black,white}.svg` (the filled KC plate; `kitcollective-mark-{black,white}.svg` takes its jobs) and `kitcollective-monogram-outline.svg` (no outline variant exists in v2.0; none of the three was referenced by code).

**Hosts**: `apps/admin/public/assets/` (admin). `apps/mobile/assets/brand/` (Expo). `apps/web/public/open/index.html` inlines the wordmark. The landing page (`apps/web/src/components/Shield.astro`) inlines the shield for the badge in its navigation, footer and push example. `apps/api/assets/email/` holds the mail lockups and the mail headline images. Do not invent another brand package.

**Usage**:
- `admin` header: **wordmark-black**. Not lockup. Not the string “KitCollective Admin”.
- `admin` login: **lockup-black** above Sign in. Not wordmark.
- `admin` favicon: **favicon**.
- `admin` operator profile: circular letters from the operator **email**, not the product shield.
- Club / season / user identity rows: catalog **Mark** / letter monogram from stamdata. Never the product logo. Never emoji. Never `KitPhoto` as a crest. Honour rows use the same Mark `md` slot (trophy or competition badge when stored).
- Collector Samling header: **Samling + count + capture (Tilføj trøje)** — no wordmark, no product shield, no lockup. Tab bar has no logo, except the Samling tab icon, which is the mark Skjoldet (Tab bar → Revision 2026-12-03). Jersey tiles have no logo.
- Welcome (first session) / mobile login (when wired): lockup; black on light canvas, white on dark. There are no onboarding slides (Gap 2026-10-09: first session 1.0).
- Native splash screen (`mobile`, before the app has loaded): the shield alone, centred; **mark-black** on `#FFFFFF` in light, **mark-white** on `#121315` in dark (the Trøjerummet `canvas` values). No wordmark, no motion.
- Share / Open Graph: jersey dominates; wordmark or shield in the wash strip only.
- Store / home-screen icons: appicon files. iOS gets light, dark and tinted; Android gets the adaptive foreground over `#1B1C1F`. A `store-square` file is **not** in the kit — flag; do not invent it.
- Transactional e-mail: the lockup PNG first in the Head, above the headline, per scheme: black on light, white on dark. Never the shield alone, never the retired KC lockup (`lockup-{light,dark}.v1.png`).
- Primary CTA fill is never a logo color. Brand-book in-book mocks with a wordmark **collection** header are **not** a Samling placement rule.

**Relationships**: The ink is the Trøjerummet `contentPrimary` / `fillPrimary` light value. Identity wash may sit as a thin OG top strip with the wordmark or shield; wash never behind the jersey photo. Catalog **Mark** is the Mark component, not Logo.

**Constraints**: Colour is `#1B1C1F` or `#FFFFFF` only — never grey, never `#0A0A0A`, never `#1F5EFF`, never wash. The one exception is the iOS tinted icon, which is greyscale because the system requires it. Clear-space: half the shield height on every side. Do not stretch, rotate, add shadow, or place the logo on a busy jersey photo without a dark layer. Contrast AA on canvas. `admin` is light only — **do not use white wordmark, white lockup, or white shield there**. Do not mix product logo and catalog Mark. The files are outlines, so they render the same as `<img>`, inline SVG, or PNG; a page may inline a file to recolour it with the page ink (`apps/web` does).

**Example** *(not a rule)*: Admin header: wordmark-black at 20px height. Admin login: lockup-black at ~220px wide above “Sign in”. Collection home: “Samling” `display` 28, no logo.

**Exceptions**: System share chrome uses OS type around our preview. Store icon may be the appicon / shield alone. The shield on collector **Profil** header is **deferred** — flag; do not invent.

**Open** (flag, do not resolve silently): no trademark / similarity check has been done on Skjoldet. App icon and splash screen are wired in the Expo config but not yet seen on a device. The video brief in `.scratch/video/splash-play-to-grid/brief.md` and the `.scratch` design artifacts still show v1.0; they are frozen history, not rules.

**Source**: Brand kit v2.0 "Skjoldet", chosen by Nicklas 2026-11-30 (twelve SVG files). Placement: Gap 2026-08-24. 3a artifact for “no logo on Samling header”.

Flag missing context; do not invent values, tokens, variants, or rules.

### Spacing

> **Revision 2026-11-28 (Trøjerummet)** changes this on `mobile` only for surfaces its milestones have migrated; until then the text below applies. See the revision near the top of this file.

Status: `locked`

**Purpose**: One rhythm for padding, gaps, and insets so screens do not invent local spacing.

**Scale**: `4 / 8 / 12 / 16 / 24 / 32 / 48`.

**Roles** (prefer these in UI; primitives only in token files):
| Token | Value | Use |
| --- | --- | --- |
| `space.inset.sm` | 8px | Compact padding (chips, caption inset, admin table cells) |
| `space.inset.md` | 16px | Default screen and card padding |
| `space.inset.lg` | 24px | Generous padding (empty state, confirm sections, **admin page inset**) |
| `space.gap.sm` | 8px | Tight stacks (title + caption) |
| `space.gap.md` | 12px | Collection grid gap; form groups |
| `space.gap.lg` | 16px | Between sections |

**Usage**: Padding and gap come from the scale. Do not mix ad-hoc pixels with tokens on the same screen. Two densities, **one scale**: `mobile` / `web` confirm uses the small end of the same scale; `admin` table cells use `space.inset.sm` / `space.gap.sm` and the page uses `space.inset.lg`. Do not add `space.compact.*` tokens.

**Relationships**: Layout gutters use `space.inset.md` and `space.gap.md` on `mobile` / `web`, and `space.inset.lg` on `admin` pages. Typography line-boxes sit inside spacing, not the other way around.

**Constraints**: Primary hit targets ≥ 44×44 on `mobile`. On `admin`: table row **48px**; toolbar primary/destructive **44×44**; icon actions **32×32** with an accessible name. Compact density is usage of this scale, not one-off tighter padding and not a second token set.

**Example** *(not a rule)*: Collection grid uses `space.inset.md` page padding and `space.gap.md` between tiles. Admin Stamdata uses `space.inset.lg` page padding and `space.inset.sm` inside table cells.

**Exceptions**: Platform sheets may use safe-area insets outside the scale.

Flag missing context; do not invent values, tokens, variants, or rules.

### Elevation

Status: `locked`

**Purpose**: Depth means “this is an overlay task”, not decoration. Cards stay flat so photos read as the surface.

**Levels**:
| Level | Token | Treatment |
| --- | --- | --- |
| Canvas | `elevation.canvas` | No shadow |
| Card | `elevation.card` | No shadow. Edge is `border.subtle` |
| Overlay | `elevation.overlay` | `scrim` + `surface.raised` sheet. Optional whisper shadow `0 4px 16px` at 12% black |

**Usage**: Collection tiles stay at card (flat). Confirm, club search, and permission pre-prompts use overlay. Admin Take-down / demote use overlay (dialog) over the drill page. The native tab bar is the OS system bar — the platform owns its material (Liquid Glass on iOS 26); it is not one of our elevation levels and needs no scrim or focus trap. Do not invent a fourth elevation level. Do not raise a tile or table row on press with a drop shadow.

**Relationships**: Overlay uses `color.scrim` and `color.surface.raised`. Motion `motion.base` for present/dismiss.

**Constraints**: Overlay must dim the canvas and trap focus until dismissed. Elevation is not a brand flourish.

**Example** *(not a rule)*: Club search is a sheet over the confirm screen; the grid behind is dimmed and inert.

**Exceptions**: Camera preview is full-screen, not an elevated card.

Flag missing context; do not invent values, tokens, variants, or rules.

### Border

Status: `locked`

**Purpose**: Hairlines separate flat surfaces. Focus is a ring, not a wash. Error is a line **and** text.

**Roles**:
| Token | Treatment | Use |
| --- | --- | --- |
| `border.subtle` | 1px `color.border.subtle` | Cards, text fields, photo tiles |
| `border.strong` | 1px `color.border.strong` | Selected card or selected chip when fill is not used |
| `border.focus` | 2px `color.fill.primary`, 2px offset | Keyboard / accessibility focus |
| `border.danger` | 1px `color.danger` | Invalid field; must pair with helper text |
| Divider | 1px `border.subtle` | Two list groups with no heading between them |

**Usage**: Prefer space over dividers inside a single form group. Do not use `identity.wash` as a focus or selected ring. `border.strong` aliases `gray.900` on light and `gray.0` on dark unless a dedicated primitive is added later — do not invent a new hex.

**Relationships**: Radius follows the control. Focus ring is drawn outside the pill/card radius.

**Constraints**: Focus is always visible for keyboard and accessibility focus. Color is never the only error signal. Dividers do not replace headings.

**Example** *(not a rule)*: Search field: `border.subtle` at rest, `border.focus` on focus, `border.danger` plus “Klub er påkrævet” when Save is blocked on club.

**Exceptions**: Hairline may be omitted on a photo tile if the photo’s edge reads against `canvas`; if contrast fails, keep `border.subtle`. Flag rather than inventing a thicker stroke.

Flag missing context; do not invent values, tokens, variants, or rules.

## Tokens

> **Revision 2026-11-28 (Trøjerummet)** changes this on `mobile` only for surfaces its milestones have migrated; until then the text below applies. See the revision near the top of this file.

Status: `locked` for foundations in this file. Component tokens are not used.

**Layers**: primitive → semantic. No component-token layer.

**Naming**: `color.{role}`, `type.{role}`, `space.inset|gap.{sm|md|lg}`, `radius.{step}`, `motion.{step}`, `elevation.{level}`. Purpose-encoded. Do not name after hex, Uber, or Vinted.

**Modes**: `light` (default), `dark` (system) on `mobile` and `web`. `admin` is **light only** — do not select dark aliases there.

**References**: Semantic color aliases primitives. `identity.wash` references `identity.wash.start` and `identity.wash.end`. Type roles alias the brand families in Typography (Archivo / IBM Plex Sans / IBM Plex Mono), not system UI as the primary family. UI must not reference primitives.

**Usage**: Select semantic tokens in UI; primitives only inside token files.

| Token | Role | References | Surfaces |
| --- | --- | --- | --- |
| `color.canvas` | Page background | gray.0 / gray.900 | mobile, web; admin light only (gray.0) |
| `color.surface` | Card / field | see Color | mobile, web, admin |
| `color.fill.primary` | Primary button | black / gray.0 | mobile, web, admin (light: black) |
| `color.fill.secondary` | Quiet fill / admin row hover | gray.50 / #2A2A2A | mobile, web, admin |
| `color.identity.wash` | Garnish gradient | start → end | mobile, web (empty, share header, thin rule, OG strip). Not a table treatment on admin |
| `type.display` / `type.title` / `type.section` / `type.heading-sm` | Heading roles | Archivo 600; see Typography | mobile, web, admin |
| `type.body` / `type.label` / `type.caption` | Body / label / meta | IBM Plex Sans; see Typography | mobile, web, admin |
| `type.mono` | Data (season, count, ID) | IBM Plex Mono; see Typography | mobile, web, admin |
| `space.inset.md` / `space.gap.md` | Default padding / grid gap | 16px / 12px | mobile, web |
| `space.inset.lg` / `space.inset.sm` | Admin page inset / table cell inset | 24px / 8px | admin |
| `radius.md` | Cards / photo tiles | 12px | mobile, web |
| `radius.sm` | Buttons, nested, admin thumbs | 8px | mobile, web, admin |
| `radius.pill` | Chips / search field | 999px | mobile, web, admin |
| `elevation.card` | Flat tile | border only | mobile, web |
| `elevation.overlay` | Sheet | scrim + raised surface | mobile, admin (confirm dialog) |
| `border.focus` | Focus ring | 2px fill.primary, 2px offset | mobile, web, admin |
| `motion.fast` / `motion.base` | Quiet UI | 200ms / 300ms | mobile, web, admin |

Flag missing context; do not invent tokens or values.

## Components

Status: `locked` for the inventory below (v1 + admin gap + inbox gap + Profil gap). A primitive not listed: **flag**. Do not invent components or variants.

**Inventory (v1)**: Button, Button dock, Icon button, Search field, Text field, Select field, Chip, Jersey tile, Mark, List row, Photo slot, Empty state, Sheet, Tab bar, Banner.

**Inventory (admin gap)**: Data table. Place switching is the waffle (two tiles), not Top tabs. Plus existing Button, Icon button, Search field, Text field, Chip, Mark, Empty state (`table`), Sheet, Banner.

**Inventory (inbox gap)**: Thread row, Activity card, Chat bubble, Bid card, Message composer. Empty state `inbox`. Top tabs underline reused for Beskeder | Aktivitet (Danish). Tab bar: envelope (Indbakke) tab + unread count badge.

**Inventory (Profil gap)**: Switch, Avatar. List row leading/trailing slots as locked below. Own Profil composition is Pattern **Own Profil**.

**Inventory (Confirm redesign gap)**: Photo lightbox. Plus the Button dock `fade` variant and the Data/Detaljer drill rows with a token-composed progress donut (Pattern **Confirm and Save**). The donut is not a new inventory primitive — 44px ring, `fill.secondary` track, `warning` stroke while incomplete, `fill.primary` when filled/required, `type.monoSm` `n/n` in the centre. Never `success` green.

**Inventory (photo-role gap)**: No new primitive. Photo slot `confirm-strip` carries the four universal roles plus Andet thumbs. Repeat-camera filmstrip is Capture-session composition (small 4:5 thumbs, no role), not a new component. `camera-overlay` Photo slot variant is **superseded** — do not put role slots on `CameraView`.

**Inventory (Toast gap 2026-09-06)**: Toast (Component **Toast**). Bottom-anchored feedback that floats above the dock / native tab bar; `danger` for save failures. Now the standard **`react-native-toast-message`** library (adopted 2026-09-06 for Expo Go runtime reliability) with a custom `error` renderer that keeps the app's danger/content/`fill.secondary` tokens — see Toast § **Deviation** for the accepted gaps versus the original bespoke lock.

**Deferred primitives**: Checkbox. (Paywall and Wish row are locked under Patterns → KitCollective+ paywall and Ønsker, Revision 2026-10-10.) Thread row / Detaljer still use a 44px circular **initial** on `fill.secondary` — that is not Avatar and not a new Mark `kind`. Admin Profile action stays a 32px operator monogram — not Avatar. Do not invent a Filter primitive (use Button + Chip in Sheet). Do not invent an admin checkbox column.

A primitive not listed: **flag**. Do not invent components or variants.

### Button

**Purpose**: Commit an action the user asked for.

**Anatomy**: Label (required). Leading icon (optional). No subtitle inside the button.

**Properties**: `variant`: `primary` | `secondary` | `tertiary` | `destructive`. `width`: `hug` (default) | `fill`. `size`: `md` (default) | `sm`. `disabled`, `loading`. `leading`: a node rendered before the label (the Kom i gang provider buttons use it for the Google / Facebook mark).

**Variants**: `primary` = the one action that moves the task forward (`fill.primary`, `content.inverse`, `radius.sm`). `secondary` = alternative on the same surface (`fill.secondary` or outline `border.subtle` on `surface`). `tertiary` = low-emphasis, often inline (no fill). `destructive` = data-loss (`danger` fill, `content.inverse`). One `primary` per visible region. Dock primaries use `width.fill` with min hit target ≥ 48×48 on `mobile`. Inline and banner actions stay `width.hug`.

**States**: Rest, pressed, focus, disabled, loading (label stays; ignore a second submit).

**Accessibility**: Visible label. Focus = `border.focus`. Disabled is not the only explanation — pair with helper text when Save is blocked. Hit target ≥ 44×44 on `mobile` and for admin toolbar primary/destructive. Contrast AA.

**Composition**: Footer actions (via **Button dock**), empty-state action (`collection` = hug under the title), inline in confirm. Bid card: `primary` Accepter + `secondary` Afvis side by side (one bud, not two primaries). Destructive confirms in a Sheet when the cost is high. Collector Log ud and Slet min konto use Sheet `confirm`, not a full-screen place. Camera chrome and banner inline actions stay `width.hug` — not docked, not side-by-side primaries on phone. Admin Filters is a Chip in the entity Chip group, not a `secondary` Button; drill footer: `destructive` Take-down (never equal to a `primary` on the same row).

**Unsupported**: Two primaries in one region. Primary + destructive as equal side-by-side choices. `identity.wash` as button fill. Teal or cyan CTA. “+ New” as the admin toolbar primary.

**Example** *(not a rule)*: Confirm footer dock: `primary` “Gem” (`width.fill`), or “Gem og næste” when more unsaved jerseys remain; `tertiary` “Annuller” stacked below when present. Admin drill: `destructive` “Take down” opens Sheet `confirm`.

**Code**: `apps/mobile` — `Button`, `ButtonDock` in `src/components/ui.tsx`.

Flag missing context; do not invent values, tokens, variants, or rules.

### Button dock

**Purpose**: Pin footer actions to the bottom of the screen with safe-area padding.

**Anatomy**: Top edge is either a hairline `border.subtle` (default) or a soft top **fade/blur** scrim when the dock floats over scrolling content (see Variants). Vertical stack (`space.gap.md`). One `primary` `width.fill` at top of stack. Optional `secondary` `width.fill` next (Cookie-indstillinger only). Tertiary paths below. Optional helper text above the primary when Save is blocked.

**Properties**: None beyond children.

**Variants**: `border` (default — static footers: Cookie-indstillinger). `fade` (Confirm — the dock floats over the scrolling form: a **short** (`space.inset.md`) continuous canvas gradient over light blur from the surface to transparent, **no** hard hairline and **no** stepped opacity bands). The Confirm hub title uses the same scrim inverted. Scroll padding clears the title block **and** the scrim so the jersey index is not under the fade. Reduced-motion keeps the scrim static; never an animated blur.

**States**: None.

**Accessibility**: Safe-area insets on `mobile`. Helper text explains blocks — disabled primary is not the only signal. The `primary` keeps WCAG AA contrast over content showing through the `fade`.

**Composition**: Confirm, Cookie-indstillinger. Not camera chrome, inline banner actions, or empty collection (that action sits under the Empty state title).

**Unsupported**: Side-by-side primaries on phone. Hugging centered pill as the only primary on these docked screens.

**Example** *(not a rule)*: Cookies: fill “Acceptér alle” + `secondary` “Kun nødvendige” + tertiary “Bekræft mine valg”.

**Code**: `apps/mobile` — `ButtonDock` in `src/components/ui.tsx`; fade/blur scrim in `src/components/fade-scrim.tsx`.

### Icon button

**Purpose**: Compact action when a visible text label would not fit.

**Anatomy**: Single icon. No caption inside the control.

**Properties**: `name` (accessible string, required). `icon`. `disabled`.

**Variants**: None. Emphasis comes from context, not a color variant. Do not add `primary` Icon button.

**States**: Rest, pressed, focus, disabled, busy. Busy (admin Fetch kits): the sync icon spins; reduced-motion = no spin, dim only.

**Accessibility**: Accessible name required (e.g. “Luk”, “Kamera”, admin “Back”, admin “Fetch kits”). Hit target ≥ 44×44 on `mobile`. On `admin`, icon actions may be **32×32** if the accessible name is present (visible tooltip or `aria-label`). Toolbar Filters and club drill Fetch kits are **44×44** pills. Icon is not the only meaning — name is.

**Composition**: Header trailing actions (collection home: capture “Tilføj trøje”; conversation: overflow “Detaljer”). Conversation back. Camera shutter chrome, admin header back, admin header cluster (pin, notifications, help, waffle). Message composer: attach image; send may sit on `fill.primary` with name “Send” — that is composer-only, not a general `primary` Icon button variant. Waffle is the admin place switcher this gap (two tiles: Master Data, User Data). Admin Master Data Filters and club drill **Fetch kits** sit as 44×44 `radius.pill` Icon buttons beside a labelled control. Fetch kits uses `fill.secondary` (same as Chip rest), not `surface` on `canvas`. Not a substitute for Tab bar Add. Not a substitute for the Profile action.

**Unsupported**: Icon-only control without a name. Emoji as the icon. 32×32 icon actions on `mobile`.

**Example** *(not a rule)*: Capture header “Luk” to abandon a draft (confirm in Sheet if photos exist).

**Code**: Unmapped. Flag.

Flag missing context; do not invent values, tokens, variants, or rules.

### Search field

**Purpose**: Filter a collection, find a catalog club, find a city on Min lokation, or filter an admin table by typed query.

**Anatomy**: Leading search icon (decorative). Field. Optional clear control (Icon button). Visible label or `accessibilityLabel` (required).

**Properties**: `value`, `placeholder` (not a label substitute), `onSubmit` / live filter. Collection search may filter as you type. Club search queries catalog IDs, never free-text club as truth. City search stores a tag (popular city or free tag), not a Places ID. Admin search matches CatalogLabel aliases in every locale; displayed labels stay `en` on this surface.

**Variants**: `collection` (Søg place — filter owned jerseys). `catalog` (club pick on confirm). `city` (Min lokation city search — query is a tag, not Places chrome). `admin` (app header). Same chrome; different data. Do not add a header-search variant on collection home. Revision 2026-10-10: `discover` on the Søg tab is `fill.secondary` with no border, 48 high, and in focus Back replaces the search icon (see Søg home and typeahead).

**States**: Rest, focus, disabled, empty. Error is rare; if the query cannot run, use Banner, not a red search field.

**Accessibility**: Label associated. Hit target ≥ 44 tall. Keyboard: search / default.

**Composition**: Søg place, Confirm/Data full-screen catalog picker (club / season / player), Min lokation city screen, or admin app header (leading icon, pill that fills the header center column). **Not** the collection home header. Uses `radius.pill`, `border.subtle`, `type.body`. Admin header search is not capped at the 28rem toolbar max. City focus uses `border.strong` (same as Send bud amount) — not wash.

**Unsupported**: Land → league → club hierarchy instead of search. Free-text club saved as catalog truth. Wash fill inside the field. Google Places / “use my location” chrome on Min lokation.

**Example** *(not a rule)*: Confirm overlay labelled “Vælg klub eller landshold”, placeholder “Søg klub eller landshold”. Admin header placeholder “Search”. Min lokation placeholder “Søg efter by”.

**Code**: Unmapped. Flag.

Flag missing context; do not invent values, tokens, variants, or rules.

### Text field

**Purpose**: Collect a short string we actually store (optional Noter on the Confirm **Detaljer** drill; unique username and About me on Rediger profil; email and password on Admin SPA login). Not for club, season, type, size, or condition.

**Anatomy**: Visible label (required). Field. Hint (optional). Error (optional; replaces hint when invalid). On Confirm **Detaljer**, **Noter** uses the same `type.label` heading as Størrelse / Stand; optional **Valgfrit** is `caption` / `content.muted` beside that heading — not a helper under the box. Username helpers on Rediger profil stay under the field.

**Properties**: `value`, `placeholder` (not a label substitute), `optional`, `error`, `disabled`, platform keyboard hint. `type`: text | email | password as the platform allows.

**Variants**: Single-line default. Multiline for notes and About me.

**States**: Rest, focus, disabled, error. Empty is a value, not a special chrome.

**Accessibility**: Label associated. Error = `border.danger` **plus** text, announced when it appears. Admin login labels in English.

**Composition**: Stacks on the Confirm **Data** drill with `space.gap.md`. Optional custom name on Ny genvej (Sheet). Rediger profil: username and About me (multiline for About me). Username helper — three caption states, never `success` green and never a green check:

| State | When | Caption role |
| --- | --- | --- |
| Yours | The value is this collector’s current username | `content.secondary` — *example*: “Dit brugernavn — unikt og følger dig rundt.” |
| Available | Typed value is free | Same role, short confirmation — *example*: “Ledigt.” |
| Taken | Typed value belongs to someone else | `danger` plus text — *example*: “er optaget.” Color is not the only signal. |

Admin login card: email then password, then `primary` Sign in. Does not sit inside a Button. Not for catalog identity (club/season) — that is Search field or Select field.

**Unsupported**: Placeholder-only labels. Using Text field for catalog identity (club/season). Validating empty fields on every keystroke before blur/Save. Encoding “available” with `success` fill, a teal check, or any green chrome.

**Example** *(not a rule)*: Label “Noter”, optional, body keyboard. Admin: “Email”, “Password”.

**Code**: Unmapped. Flag.

Flag missing context; do not invent values, tokens, variants, or rules.

### Select field

**Purpose**: Show a chosen catalog facet (or “unset”) and open a searchable picker. Not a free-text identity field.

**Anatomy**: Visible label (`type.label` 13). Tappable row, height **52px**. Value or placeholder (`type.body`). Trailing chevron. No inline dropdown menu.

**Properties**: `label` (required). `value` optional (CatalogLabel / id). `placeholder`. `facet`: `country` | `league` | `club` | `player`. `onPress` opens the facet picker. `disabled`.

**Variants**: None. Facet is data, not a visual variant.

**States**: Rest, pressed, focus, disabled, empty (placeholder). Empty is allowed until Gem — Gem stays disabled until at least one facet is set.

**Accessibility**: Label associated. Name = label + current value or “ikke valgt”. Hit target = full 52px row (≥ 44).

**Composition**: Ny genvej body inside the Genveje Sheet. Press → full-screen facet picker (Search field + List row + Mark). Not used for kit type / size / condition (those are Chip `single-select`). *(Size and condition: superseded 2026-12-03 by `SizeSegment` and the star `ConditionScale`, Revision 2026-12-03 · Opstramning.)*

**Unsupported**: Typing a club name as catalog truth. Native `<select>` / spinner as the product picker. Opening Genveje from the tab-bar plus.

**Example** *(not a rule)*: Label “Klub”, value “F.C. København”, chevron.

**Code**: Unmapped. Flag.

Flag missing context; do not invent values, tokens, variants, or rules.

### Chip

> **Revision 2026-11-28 (Trøjerummet)** changes this on `mobile` only for surfaces its milestones have migrated; until then the text below applies. See the revision near the top of this file.

**Purpose**: Pick one value from a small closed set (type, size, condition), toggle an admin filter, or select one collection **genvej**.

**Anatomy**: Label (`type.label`, 14px on collection chips). Optional leading Mark (not emoji). No photo inside a chip.

**Properties**: `label` (required). `selected`. `disabled`. `onPress`.

**Variants**:
| Variant | Need |
| --- | --- |
| `single-select` | Confirm: type / size / condition. One per group |
| `filter` | Admin Filters Sheet. More than one may be on |
| `shortcut` | Collection home genveje. **Exactly one** selected. First chip is **Alle** (locked, not deletable) |

**States**: Rest, pressed, selected, disabled, focus. Selected = `fill.primary` + `content.inverse`. Not the wash.

**Accessibility**: Role radio for `single-select` and `shortcut`; checkbox for `filter`. Name = label. Hit target ≥ 44 tall. Admin chip labels in English. **Tilpas** is not a Chip — it is `tertiary` text (“Tilpas”), named “Tilpas genveje”. Club drill Players | Jerseys | Honours is Chip **visual** with tab/tablist (panels switch), not radio.

**Composition**: Horizontal row with `space.gap.sm` (collection: scroll horizontally if needed). Confirm Chip groups. User Data toolbar still uses entity Chips (Users, Jerseys). Club drill records switcher uses Chip `single-select` pills (Players | Jerseys | Honours). Master Data uses Top tabs, not Chips; Filters is an Icon button that opens the right Filters Sheet (pressed when catalog filters are on, not for header search alone). Collection home: `shortcut` chips **under** the header, then Tilpas. Hide the **entire** chip row (Alle, genveje, Tilpas) when the collection is empty. Owner `mobile` collection only — not public Astro.

**Unsupported**: Chip as a primary CTA. Kit-type chips (Hjemme/Ude/Tredje) on Samling. Encoding type with wash variant 2/3. Emoji. Plus control to add a genvej (plus is capture). Auto-selecting a chip after Gem (Alle stays selected). Star ratings or a fifth “God” scale for condition — Confirm uses Ny / Brugt / Slidt. A “Mere” chip that dumps leftover kit types onto another tab — Keeper and Special stay in the type group.

**Example** *(not a rule)*: Confirm: “Ny” / “Brugt” / “Slidt”. Samling: “Alle” selected, then “Superliga”, “FCK”; trailing “Tilpas”. Admin Filters: “Has photo” as `filter`.

**Code**: Unmapped. Flag.

Flag missing context; do not invent values, tokens, variants, or rules.

### Jersey tile

> **Revision 2026-11-28 (Trøjerummet)** changes this on `mobile` only for surfaces its milestones have migrated; until then the text below applies. See the revision near the top of this file.

**Purpose**: Show one UserJersey in a collection as a photo-first card.

**Anatomy**: Photo (required to *display*; placeholder Mark/monogram only if the row has no photo yet — Save still requires at least one photo). Caption stack: club (`type.heading-sm`) then season · type (`type.mono`). No price. No buy. No ratings.

**Properties**: `photo` (user JPEG). `clubLabel`, `seasonLabel` from resolved `CatalogLabel`. `onPress` opens detail. Crop **4:5**.

**Variants**: `mobile-grid` and `web-grid` share anatomy; column count comes from Layout.

**States**: Rest, pressed, focus. No hover-elevation. Loading photo: flat `fill.secondary` placeholder, not a skeleton wash.

**Accessibility**: Name = club + season (and type if shown). Photo is informative; do not hide caption. Hit target = whole tile.

**Composition**: Collection grid, Astro collection, and own-Profil **Favoritter** (two-column, same 4:5 crop and caption). Not used as the capture preview. Favorites tiles do **not** show owner handle, heart overlay, or price — owner lives on the jersey detail.

**Unsupported**: Price, boost, marketplace footer. `identity.wash` behind the photo. Archive `KitPhoto`. Crop to 1:1 or 16:9 on the tile. Admin home or admin table rows (those use Data table thumbs).

**Example** *(not a rule)*: 4:5 FCK 2023/24 home photo; club “F.C. København”; mono “2023/24 · Hjemme”.

**Code**: Unmapped. Flag.

Flag missing context; do not invent values, tokens, variants, or rules.

### Number emblem

> **Revision 2026-11-28 (Trøjerummet)** changes this on `mobile` only for surfaces its milestones have migrated; until then the text below applies. See the revision near the top of this file.

Status: `locked` (Revision 2026-10-10, decided by Nicklas). Paper: *Egen trøje / 01* and *03*.

**Purpose**: Show a shirt number as an object, so a player reads as "the name on the back" and not as a text field.

**Anatomy**: A rounded square tile with the number centred in `numeral`. No name, no crest, no club colour, no outline of a shirt.

**Variants**:
| Variant | Size | Radius | Numeral | Use |
| --- | --- | --- | --- | --- |
| `md` | 44 × 44 | 10 | 32px | Rows in the player picker |
| `lg` | 52 × 52 | 10 | 38px | The player row on own UserJersey detail |

**States**: Selected / current = `fill.primary` with `content.inverse`. Rest = `fill.secondary` with `content.primary`. Add (free name and number, when supported) = dashed `border.subtle` with a plus icon, no fill.

**Composition**: Always leads a List row: emblem, then the player name (`label` 16; 600 when selected), optional `caption` under it, trailing Mark or chevron. One- and two-digit numbers share the tile; three digits are not supported.

**Unsupported**: The emblem on Jersey tiles or over photos. Club colours or gradients in the tile. A shirt silhouette. An emblem for anything that is not a shirt number (counts, sizes, seasons). Emblems on `admin`.

Flag missing context; do not invent patterns.

### Mark

**Purpose**: Identify a stamdata entity beside its label without using emoji or invented artwork.

**Anatomy**: Square or circular image slot. If no licensed asset: gray `fill.secondary` tile + one or two letters from `CatalogLabel` (`type.label` or `type.caption`).

**Properties**: `kind`: `country` | `league` | `club` | `player` | `honour`. `asset` optional. `label` required for fallback letters and accessible name.

**Variants**: None beyond `kind` (slot meaning). Sizes: `sm` 24px (chip), `md` 32px (list row), `lg` 72px (admin club/league identity strip only). Do not invent more sizes.

**States**: Rest only. Missing asset is fallback, not an error state.

**Accessibility**: Name = entity label. Fallback letters are visible text or a labelled graphic. Decorative only when the adjacent text already names the entity — then hide the mark from the accessibility tree and keep the name on the row.

**Composition**: Leading slot on List row; optional on Chip. Not a replacement for Jersey tile photo.

**Unsupported**: Emoji. Made-up crests. Archive kit JPEG as club logo. Player portrait when no approved asset.

**Example** *(not a rule)*: Club row with crest if licensed; otherwise “FC” on gray.

**Code**: Unmapped. Flag.

Flag missing context; do not invent values, tokens, variants, or rules.

### Avatar

**Purpose**: Show a collector’s identity photo: the signed-in collector on own Profil, and other collectors in Søg (typeahead, the **Samlere** shelf) and the Owner row of a foreign jersey.

**Anatomy**: Circle. Photo fills the circle (cover crop) when present. Fallback: one or two letters from the username on `fill.secondary` (`type.label` or `type.heading-sm` by size). No product shield. No club Mark.

**Properties**: `uri` optional. `initials` required for fallback and accessible name. `size`: `lg` | `md` | `sm`.

**Variants**: None beyond size.
| Size | Diameter | Where |
| --- | --- | --- |
| `lg` | 64px | Own Profil identity card (home) |
| `md` | 56px | Rediger profil “Skift foto” row |
| `sm` | 44px | A collector in a 44px leading slot: Søg typeahead hit, **Samlere** shelf row, Owner row on a foreign jersey. Fallback initials in `type.label`. Added 2026-10-17 by Nicklas (KIT-394). |

**States**: Rest, pressed (when the control changes the photo), focus. Missing photo is fallback, not an error.

**Accessibility**: Name = the collector’s username (or “Profilfoto” when the control is “Skift foto”). Hit target ≥ 44 — the `md`/`lg` circle is large enough; the whole “Skift foto” row is the control on edit. Color is not the only identity signal (initials remain).

**Composition**: Own Profil identity card and Rediger profil photo row. Photo pick uses the platform picker; do not invent a crop editor this gap. Not a replacement for Jersey tile, Mark, Thread row initial, or the admin 32px operator monogram.

**Unsupported**: Product shield as a collector face. Square crop. A fourth size. *(Until 2026-10-17 this line said "A third size"; superseded by Nicklas, KIT-394: `sm` 44 is the third.)* Using Avatar for the other collector on Detaljer / Thread row (that 44px initial stays). Using Avatar as a club/country Mark.

**Example** *(not a rule)*: Home card: 64px photo of the collector, handle `eskou` beside it. No photo: “E” on `fill.secondary`.

**Code**: Unmapped. Flag. Throwaway `prototype-profile/` is not the host API.

Flag missing context; do not invent values, tokens, variants, or rules.

### Switch

**Purpose**: A binary preference the collector can change (show city, a notification category, a privacy toggle, an optional cookie category).

**Anatomy**: Track 52×32 (`radius.pill`). Thumb 28px circle inset 2px. No label on the control — the adjacent List row title is the name.

**Properties**: `on` (boolean). `disabled`.

**Variants**: None.

**States**:
| State | Track | Thumb |
| --- | --- | --- |
| Off | `border.subtle` (`gray.100` light; dark `border.subtle`) | `surface` |
| On | `fill.primary` | `content.inverse` |
| Disabled | Same fills at 40% opacity | Same; control does not toggle |

**Accessibility**: Role switch. Name = the row title (plus essential helper). The **row** is the hit target (≥ 44 tall), not only the 52×32 track. Thumb position is the non-color on/off cue. Focus uses `border.focus` on the row. Reduced motion: snap, no travel.

**Composition**: Trailing on a settings List row. Row press toggles. Do not pair a Switch with a chevron on the same row. Necessary cookies are **not** a Switch — they use `mono` meta “Altid aktive”. Master push off dims sibling rows to 40% opacity (pattern), it does not invent a Switch variant.

**Unsupported**: Teal / wash / success-green track. Checkbox as a stand-in. A dead Switch for necessary cookies. Two Switches as equal primary actions in one row. Encoding on/off with color alone.

**Example** *(not a rule)*: “Vis by på profil” with helper “Slået fra vises kun landet på din profil.” Track on = black, thumb white.

**Code**: Unmapped. Flag.

Flag missing context; do not invent values, tokens, variants, or rules.

### List row

**Purpose**: Show one catalog or settings item and let the user select, toggle, or navigate.

**Anatomy**: Leading slot (optional). Title (`type.body` or `type.label`). Optional helper under the title (`type.caption` / `content.secondary`). Optional `mono` meta. One trailing slot. Hairline `border.subtle` between rows in a group. Default row height 56; 64 when title + meta both show (e.g. Favoritter).

**Properties**: `title` (required). `meta` optional (`type.mono` or `caption`). `helper` optional. `onPress` or `selected`. Optional `tone`: `neutral` (default) | `danger` (`danger` on icon and title; never color alone).

**Leading** (exactly one):
| Value | Use |
| --- | --- |
| `none` | Default settings drills, language/city rows, cookie categories |
| `mark` | Catalog club / facet picker |
| `icon` | Own Profil home: Favoritter, Indstillinger, Cookie-indstillinger. Line icon, optical size ~22, `content.primary`. App Ionicons family (`@expo/vector-icons`) — flag the host set; do not invent a new icon family |
| `avatar` | Rediger profil “Skift foto” (`Avatar` `md`) |
| `handle` | `manage` drag-handle only |

**Trailing** (exactly one — never Switch + chevron):
| Value | Use |
| --- | --- |
| `chevron` | `navigate` drills |
| `switch` | Binary preference; the row is the hit target (Switch) |
| `check` | Selected item in a single-choice list (language, appearance, selected city). Check uses `fill.primary`, not `success` green. No chevron on the selected row |
| `action` | Tertiary text in the trailing slot — *example*: “Skift” on e-mail / telefon. Not a new primitive |
| `none` | Non-drilling status — *example*: Google “Tilknyttet”; necessary cookies “Altid aktive” is `meta`, not a Switch |
| `manage` | Edit + delete Icon buttons (Genveje only) |

`mono` meta such as “Nuværende”, “Bekræftet”, “Altid aktive”, or a current value (“Dansk”) may sit **before** `chevron` when the row is still a drill. Meta + `check` together is allowed (selected city “Valgt” may be the check alone). Meta + `switch` is not — helper text goes under the title.

**Variants**: `select` (club search / facet picker / language / appearance / city). `navigate` (Detaljer stub; own Profil settings and location). `toggle` is **not** a variant — use `navigate`-shaped chrome with trailing `switch`. `manage` (Genveje). `danger` (Detaljer Rapportér / Blokér / Slet samtale; own Profil Log ud in the hub — `icon` + label, no chevron).

**States**: Rest, pressed, selected, disabled, focus. List loading is list-level, not a row variant. Disabled `toggle` rows (master push off) use 40% opacity on the sibling group — pattern, not a row variant.

**Accessibility**: Name = title + essential meta + helper. Chevron decorative when the row is the control. Switch name = row title. `action` “Skift” is named with the field (“Skift e-mail”). Height ≥ 44 on `mobile`. `manage`: drag-handle named “Flyt”; edit and delete are Icon buttons with names; count is `type.mono` and included in the name.

**Composition**: Lives in a list inside a Sheet, a full-screen facet picker, or a grouped `surface` on `fill.secondary`. Empty list uses Empty state. `manage` only in the Genveje Sheet. `icon` leading only on own Profil home rows named above.

**Unsupported**: Multiple primary actions in one row **except** `manage` (edit + delete are explicit). Switch + chevron. Row as a form (username / About me are Text fields). Price as meta. Using `manage` on confirm club search. Using List row for Beskeder threads (that is Thread row). Leading Mark as a collector face (that is Avatar). Success-green check for selected language.

**Example** *(not a rule)*: Club search: Mark + “F.C. København” + meta “Superliga” + chevron. Profil home: heart `icon` + “Favoritter” + meta “4 trøjer” + chevron. Language: “Dansk” + `check`. “Vis by på profil” + helper + `switch`.

**Code**: Unmapped. Flag.

Flag missing context; do not invent values, tokens, variants, or rules.

### Photo slot

**Purpose**: Capture or assign one UserJersey photo with a role, or add another photo under the per-jersey cap.

**Anatomy**: 4:5 preview (thumbnail). Role caption: on the Confirm hub viewer it is a compact `captionSm` pill (`radius.pill`, `fill.primary` / `content.inverse`) in the **top-left** of the preview — not a full-width scrim bar. Other hosts keep the caption under the thumb. Optional empty dashed `border.subtle` when vacant.

**Properties**: `role`: `front` | `back` | `left` | `right` | `other` (Andet). Universal roles are unique on one jersey. `other` is **not** unique — many Andet photos may sit on the same jersey. `uri` optional. `caption` optional (Andet only: the free Beskrivelse; empty caption displays **Andet**). `onPress`: an **empty** universal or **Tilføj foto** slot opens the picker directly; a **filled** `confirm-strip` slot opens the **Photo lightbox** (Erstat / Slet / Skift rolle).

**Variants**: `confirm-strip` (thumbnails on Confirm). The former `camera-overlay` variant is **superseded** — repeat camera has no role slots on the viewfinder.

**States**: Empty, filled, focus. At least one filled photo required to Save; filling all four universal roles is recommended, not required. A jersey holds **at most 10** photos (universal + Andet combined).

**Accessibility**: Name includes the Danish role (“Forside”, “Bagside”, “Venstre”, “Højre”). Andet name is the Beskrivelse when set, otherwise “Andet”. Empty universal slot says it is empty. Trailing add slot name is “Tilføj foto, tom”. Hit target ≥ 44.

**Composition**: Confirm strip only (Pattern **Confirm and Save**). Gallery-first onboarding and shoot-first camera fill roles in order Forside → Bagside → Venstre → Højre; leftover photos become unlabeled Andet. A filled slot opens the Photo lightbox rather than silently re-picking. **Tilføj foto** always adds an Andet photo (even when a universal slot is still empty). There is no **Mærke** slot.

**Unsupported**: Emoji placeholders. Using ImagePicker camera as the primary repeat path (in-app `CameraView` is the repeat path). Blocking Save on all four universal slots or on an Andet Beskrivelse. Role slots overlaid on `CameraView`. A fifth fixed “Andet” slot that is always empty-and-unique. More than 10 photos on one jersey. A closed enum of Andet kinds (vaskemærke is a suggestion, not a role).

**Example** *(not a rule)*: Strip shows Forside filled, Bagside / Venstre / Højre empty, one Andet thumb captioned “Vaskemærke”, then a dashed Tilføj foto.

**Code**: `apps/mobile` — `PhotoSlot` in `src/components/photo-slot.tsx`.

Flag missing context; do not invent values, tokens, variants, or rules.

### Photo lightbox

**Purpose**: Open one captured UserJersey photo full-size from a filled Photo slot on Confirm, so the collector can preview it and fix a wrong upload — replace, delete, or re-assign its role (and, for Andet, write a Beskrivelse) — instead of a silent re-pick.

**Anatomy**: Scrim (modal, `theme.scrim`). One large **4:5** preview centred (`radius.md`). Header row with the Sheet-style circular **Luk** chrome button top-left (`withAlpha(content.primary, ~0.06)`). Below the preview: `tertiary` **Erstat**; **Skift rolle** as Chip `single-select` over the five choices **Forside / Bagside / Venstre / Højre / Andet**; when **Andet** is selected, a Text field **Beskrivelse** (placeholder `f.eks. Vaskemærke`) plus three suggestion chips (**Vaskemærke**, **ID-kode**, **Slitage**) that fill the field — shortcuts, not a closed enum; then a spatially separated `destructive` **Slet**.

**Properties**: `uri` (required). `role` (`front` | `back` | `left` | `right` | `other`). `label` (string, Andet only; may be empty). `onReplace`. `onChangeRole`. `onChangeLabel`. `onDelete`. `onDismiss`.

**Variants**: None — a single full-size viewer. Not a multi-photo swipe pager (that is UserJersey detail).

**States**: Rest; presenting; dismissed. Slet removes the photo and closes; a universal slot returns to empty, an Andet thumb leaves the strip. The action is reversible by re-adding. Changing to a **universal** role that is already filled **swaps** the two photos. Changing to **Andet** never swaps — the photo joins the Andet group (until the jersey is at 10). Empty Beskrivelse is allowed; the strip then shows “Andet”.

**Accessibility**: Accessible name = the Danish role, or the Beskrivelse / “Andet”. Scrim dim + focus trap; Escape/back/scrim dismisses. Hit targets ≥ 44. **Slet** uses `danger` and is separated from Erstat so it is not a mis-tap. Reduced motion = instant present, no travel. Suggestion chips name the string they insert.

**Composition**: Opened from a filled `confirm-strip` Photo slot on Confirm. Reuses Chip `single-select` for Skift rolle, Chip (same primitive) as Beskrivelse shortcuts, Text field for the free label, and the Sheet chrome-button token for Luk. Not on Samling tiles; not on the UserJersey detail immersive pager. There is no **Mærke** chip — existing Mærke photos show as Andet with Beskrivelse “Mærke”.

**Unsupported**: A multi-photo swipe gallery here (that is UserJersey detail). A sixth PhotoRole chip. Treating suggestion chips as domain roles. Requiring Beskrivelse before Luk or Gem. A silent replace with no preview. Slet without a way back (leave the slot empty, not a hard destroy of the session). Role-change after every camera shutter (categorisation is this lightbox, on Confirm).

**Code**: `apps/mobile` — `PhotoLightbox` in `src/components/photo-lightbox.tsx`.

Flag missing context; do not invent values, tokens, variants, or rules.

### Empty state

> **Revision 2026-11-28 (Trøjerummet)** changes this on `mobile` only for surfaces its milestones have migrated; until then the text below applies. See the revision near the top of this file.

**Purpose**: Explain an empty collection, an empty Indbakke, or an empty admin table and the next useful action when there is one.

**Anatomy**: Title (`type.section` on `mobile`; `type.title` if a host already mapped collection empty to title — do not invent a third size). Optional one-sentence body (`type.body`) — omitted on `collection`. Optional shirt diagram above the title (`collection` only; the app’s Ionicons family via `@expo/vector-icons`, not an illustration library). Optional thin `identity.wash` rule above the title (garnish). Optional Button.

**Properties**: `title`, `body` (optional), `diagram` (optional), `action` (optional). `variant`.

**Variants**: `collection` (title + diagram + one hug `primary` under the title; no body). `inbox` (title + body; no action this gap — honest empty). `table` (admin; no create control — optional `tertiary` “Clear filters” only). Club drill Jerseys empty is the exception: `primary` **Fetch kits** under the body, not “+ New”.

**States**: Rest. `collection` diagram may loop a quiet translate; reduced-motion = still. Do not animate other emptiness.

**Accessibility**: Text is meaning; wash is decorative. Action uses Button when present. Admin copy in English. `inbox` copy in Danish.

**Composition**: `collection` replaces the grid **and** hides the genveje chip row. `inbox` replaces the Beskeder (and Aktivitet) list; Tab bar stays. `table` replaces the Data table body when there are zero rows.

**Unsupported**: Sarcasm. Three actions. Empty state used for Save errors (that is Banner). Full-bleed wash background. Illustration libraries or emoji. Docked `width.fill` primary on `collection`. `table` variant with a `primary` “+ New” / Add kit. Fake threads to avoid emptiness. `inbox` with a `primary` that invents “start a chat” with no recipient.

**Example** *(not a rule)*: “Ingen trøjer endnu” + shirt diagram + hug `primary` “Tilføj trøje”. Indbakke: “Ingen beskeder endnu” + “Når en anden samler byder på en af dine trøjer, starter samtalen her.” Admin: “No kits match” + `tertiary` “Clear filters”.

**Code**: Unmapped. Flag.

Flag missing context; do not invent values, tokens, variants, or rules.

### Sheet

> **Revision 2026-12-04 (Admin 2.0)** replaces the `admin` variants (confirm dialog and Filters) for pages in the new shell. See the revision near the top of this file.

**Purpose**: Focused overlay task over the current screen (club search, more details, Genveje, admin Filters, destructive confirm including collector log out and delete account).

**Anatomy**: Scrim. Raised surface (`radius.lg` on the sheet). Grab/handle (mobile) — wide, low-opacity bar. **Header row** at the very top: a light, circular, obviously-tappable chrome button pinned to the sheet’s **top-left** — 44×44, `radius.pill`, a soft translucent neutral surface (`withAlpha(content.primary, ~0.06)`) with the glyph in `content.primary`. That button is the **close X** (“Luk”) on a root sheet, or a **back chevron** (“Tilbage”) on a sub-page. Optional trailing **header action** on the top-right of the same row (e.g. an “Opgrader” pill); when unused the row is just the circular button. All sheet content starts **below** the header row: Title (or the title-slot node) first, then Body, then optional footer Buttons. No control is pinned to the top-right by default.

**Properties**: `title`, `children`, `onDismiss`, optional `sentence`, `headerAction` (trailing header-row node), `onBack` (sub-page back handler — turns the top-left button into the “Tilbage” chevron), `hideChrome` (omit the top-left circular button — only the capture Chooser, which carries a footer **Annuller**), `onModalHide` (fires after the Modal has fully left the screen; used to present a system picker).

**Variants**: `form` (club search / more details / admin Filters / **Genveje** / capture **Chooser**). `confirm` (destructive Take-down or demote; collector **Log ud** and **Slet min konto** — not a full-screen place). `door` (collector **Kom i gang** identity — near-full height). Admin Filters on `admin` use a **right sheet** (full viewport height, slides from the trailing edge). **Login** is the general term (Danish-natural), not “Log ind”; the door sheet itself is titled **Kom i gang**.

**States**: Presenting, rest, dismissed. Focus trapped while open.

**Accessibility**: Title is the accessible name. Scrim dim + focus trap. Escape/back dismisses when the task is cancellable. The circular chrome button is present by default, pinned to the **top-left**: **Luk** (X) on a root sheet, **Tilbage** (chevron) on a sub-page (`onBack`). It may be **omitted only** on a Sheet that carries its own footer cancel (the capture Chooser: rows are the commit, footer `tertiary` **Annuller** cancels); swipe-down and scrim still dismiss. **Drag-down anywhere on the sheet dismisses** on `mobile` (velocity or distance, with rubberband + settle spring) — this is the default gesture, not just the handle. When the body scrolls (keyboard open / small screens), the drag engages only once the inner ScrollView is **at the top** and the finger keeps going down; otherwise the ScrollView scrolls normally (pan + native scroll compose simultaneously, on the UI thread). Tap-outside (scrim) also dismisses. `motion.base`; reduced-motion = instant present, no travel. Admin titles in English.

**Composition**: `elevation.overlay`. Contains Search field, List row, Text field, Select field, or Chip groups. Does not contain Tab bar or Top tabs. Admin Filters: a right sheet. Country and League are searchable **multi-select** dropdowns (closed trigger + open menu with Text field search). Footer hugs: tertiary Clear, tertiary Cancel, primary Apply. Admin confirm: title, consequence sentence, `destructive` + `tertiary` Cancel. Collector confirm: same anatomy — title, consequence sentence, dock `destructive` (Log ud / Slet min konto) + `tertiary` Annuller. Genveje: list and Ny genvej **share one Sheet** (body swaps; titles “Genveje” / “Ny genvej”). Facet pick is a **full-screen overlay** on top of that Sheet (Search field + List row), not a second Sheet. Collector identity door: **one** sheet titled **Kom i gang** (plain `title`), opened from the demo result, from **Jeg har allerede en konto** on welcome, and over an own-photo result. It fills almost to the top (safe-area inset); the header row holds only the circular close button (top-left). Body, top to bottom: E-mail Text field, one `primary` **Fortsæt**, a divider (hairline `border.subtle` + muted “eller”), then **Google** and **Facebook** as equal full-width `secondary` Buttons, each with the provider mark **and** its name (icon + text; `primary` black is reserved for Fortsæt), then a caption line that continuing accepts the terms and privacy policy. An e-mail that is syntactically invalid shows an inline error under the field (`danger` on the field border and the error text only) and sends nothing; a valid e-mail moves to the code step. A successful social login skips the code step. A cancelled or failed social login keeps the sheet open and raises a **bottom Toast** naming the provider (e.g. “Google-login blev afbrudt”); the sheet mounts its own Toast host because the Sheet is a native Modal the root host cannot cover. The failed-sign-in toast has no **Prøv igen** action: both provider buttons stay on screen, so the collector taps again. No password field, no Login/Opret switcher, no mode swipe, no forgot-password page (old login, register and reset links open this sheet through the not-found route, KIT-276). Apple is not a provider this gap (contract `identityLinkedProviderSchema` = google/facebook only) — a third Apple button needs a contract + auth-wiring + lock change, not a UI edit.

**Unsupported**: Full-screen **place** for Genveje (it is a Sheet over Samling, not a sixth tab). Full-screen **place** for Log ud or Slet min konto (both are Sheet `confirm`). Nested **Sheets** more than one deep — flag. Wash as scrim. Using Sheet as the admin drill (drill is a full page). The Samling capture button opening the **Genveje** Sheet (it opens the capture Chooser Sheet — see Patterns → Capture session).

**Example** *(not a rule)*: “Vælg klub” with Search field + List rows. Genveje Sheet: manage rows + `primary` “Tilføj”. Admin: “Take down this jersey?” with `destructive` “Take down”. Collector: “Log ud af KitCollective?” + “Din samling og dine favoritter bliver gemt.” + `destructive` “Log ud” + `tertiary` “Annuller”.

**Code**: Unmapped. Flag. Platform sheet OK if tokens (radius, colors) still apply.

Flag missing context; do not invent values, tokens, variants, or rules.

### Tab bar

Status: `locked` (Gap 2026-09-05: switched to Expo Router `NativeTabs` — native system Liquid Glass. **Supersedes** the 2026-09-04 Lunar floating capsule + draggable magnifying well + center-plus CTA, and the 2026-08-28 hide-on-drill rule).

**Revision 2026-12-03 · Skjoldet i midten, kun ikoner** (decided by Nicklas; board "Forslag · Opstramning · topbarer, faner, stand og mærker (udkast)", section 2, Paper page 20). This revision wins over the anatomy table, "Søg is the center tab", "Labels are shown", the 2026-09-05 Modes line and the two **Unsupported** items it names below.

1. **Order**: Søg · Indbakke · **Samling** · Ønsker · Profil. Samling is the center tab (slot 3) and stays the app home after login (`index.tsx` still lands on `/(tabs)/collection`). The swipe row follows the same order.
2. **Samling icon**: the brand mark **Skjoldet** (`assets/brand/kitcollective-mark-black.svg`, see Logo) replaces `grid`, drawn as a template image at the same size as the other icons so `tintColor` still applies. *(Until 2026-12-03, later the same day, "The other four keep their icons"; superseded by rule 2a.)* This is the one place the mark appears in the tab bar; the "Tab bar has no logo" line under Logo is superseded for this slot only.
2a. **Our own icons** (approved by Nicklas 2026-12-03; board "Forslag · Egne ikoner til fanebaren (udkast)", page 20). The other four tabs get custom icons in Skjoldet's language: filled shapes, narrow cuts, chamfered corners and the V collar. Vector sources: `.scratch/app-polish/tab-icons/` (`search`, `inbox`, `collection`, `wishlist`, `profile`).
   - **Søg**: a filled ring with the V collar cut at the top and a short slanted handle set apart by a gap.
   - **Indbakke**: a speech bubble with Skjoldet's chamfer top right and two lines cut out.
   - **Ønsker**: one whole filled heart. A heart split by the mark's cut was tried and dropped: it reads as a broken heart.
   - **Profil**: a head and shoulders with the V collar.
   - **States**: all five are filled in both states. Selected is `content.primary` on the system selection; unselected is the system's unselected tint. Skjoldet is drawn slightly smaller so the five read the same size. They ship as template images so `tintColor` applies.
3. **No labels**: the bar shows icons only. Each tab keeps its Danish name as the accessibility label (Samling, Indbakke, Søg, Ønsker, Profil), so screen readers and the iOS long-press large-content viewer still name it. Hide the visible label with the NativeTabs label `hidden` option, not by an empty string.
4. **Same motion for tap and swipe**: a tap on a tab moves the overview row exactly as a swipe would: the target slides in from its side, the current one slides out, with the swipe's settle curve. A jump of more than one place (Søg → Samling) slides the target in directly; the places between are not shown. Reduced motion: a cross-fade, no travel. This supersedes "Tap on the bottom nav has no extra animation" under Motion. **Flagged gap**: NativeTabs owns the tap; whether a tab press can be intercepted to drive the pager first must be proven on a simulator before it is built. If it cannot, the tap stays native and this rule is reported back, not faked.
5. **Swipe lock**: a horizontal gesture that starts on content that scrolls sideways (side chips, Stativet, a photo carousel) moves that content only. The tab swipe takes over only when that content is at its edge and the finger keeps going. Everywhere else the swipe still moves one place at a time.

**Purpose**: Switch the app’s five primary collector places using the **native system tab bar**, so iOS 26 renders true Liquid Glass for free. Capture is **not** a tab — it is the Samling header action (Patterns → Capture session).

**Anatomy**: `NativeTabs` from `expo-router/unstable-native-tabs`. The OS draws the bar: iOS 26+ = Liquid Glass derived from the content behind it; iOS 18 and earlier = system blur; Android = Material bottom bar. It is a **full-width system bar**, not a floating capsule. Five tabs, left → right, each an icon **+ Danish label** (native HIG):

| # | Icon (template 22pt / meaning) | Label (da) | Route | Place |
| --- | --- | --- | --- | --- |
| 1 | grid (Samling) | Samling | `collection` | Own collection (app home after login) |
| 2 | envelope (Indbakke) | Indbakke | `inbox` | Messages (Beskeder \| Aktivitet) + unread badge |
| 3 | search (Søg) | Søg | `search` | Search place — **center tab** |
| 4 | bookmark (Ønsker) | Ønsker | `wishlist` | Wishlist place — its own tab |
| 5 | person (Profil) | Profil | `profile` | Profile place |

Søg is the **center** tab (slot 3 of five). Labels are shown. Selected vs unselected is the **system indicator** (iOS 26 Liquid Glass selection pill) — do not paint a custom well or background oval. Icons render as **22pt template images** (`TAB_BAR_ICON_SIZE`) because NativeTabs has no SF `pointSize`; they stay slightly under the iOS 26 system default. `tintColor` still tints them.

**Parent overview swipe**: On the five tab **index** screens only (not drills), a Reanimated row follows the finger between Samling → Indbakke → Søg → Ønsker → Profil (not `PagerView` — NativeTabs attach remounts that native pager). Neighbour overviews are **prefetched** when the tab shell mounts (and hydrated from that cache on remount) so a swipe does not cold-start a spinner. Copies in the pager **read that cache**; only the focused tab's own home hits the network (`useIsPlaceHomeLive`). The Liquid Glass pill hops when the page settles (the OS does not let JS drive it mid-drag). Overview chrome uses `useStableSafeAreaInsets` (module-level max of nested NativeTabs insets so a pre-attach 34 does not win over a bounded 83). `tabBarContentInset` does not add the tab bar height twice when the inset is already bounded. The outgoing pager keeps its five homes mounted on the blur frame and only parks on its host page off-screen after `PLACE_PAGER_HOLD_AFTER_BLUR_MS`. Indbakke is a nested pager: Beskeder | Aktivitet consume the swipe until that edge, then the outer pager continues *(superseded: Indbakke is one list, no top tabs, and has no inner pager; see Inbox → Revision 2026-10-10)*. Reduced motion and wide layout: tap only, no travel.

**Unread**:
- **Thread row / Activity card**: unchanged (unread uses `fill.secondary`; read Activity card uses hairline `border.subtle` on `surface`).
- **Indbakke tab badge**: integer unread count via `NativeTabs.Trigger.Badge` on the `inbox` tab. Hidden at `0`. The system renders the badge — a platform (red) badge is acceptable now the bar is native; do not fight the OS with a custom badge primitive.
- **Samling header**: the old bell/notification affordance is replaced by the **capture** button (see Capture).

**Tint**: `tintColor` (selected icon) and `labelStyle.color` resolve per appearance with `DynamicColorIOS` on iOS (Liquid Glass has no JS color-scheme callback) and a resolved token on Android. On iOS 26 the bar background is OS-derived: `backgroundColor` / `blurEffect` props have no effect there — make the content behind the bar read correctly instead.

**Capture**: The center plus/CTA is gone. Capture is the **top-right header button on Samling** — Icon button `add`, accessible name “Tilføj trøje” — which opens the capture Chooser Sheet (Patterns → Capture session). Premium-gated with `requestPremiumAccess`, exactly as before.

**Hide behavior** (revision 2026-11-29, decided by Nicklas; supersedes "the native bar stays on ordinary detail screens"): The Tab bar shows **only on the five root places**. Every screen below a root (Samtale, jersey Detaljer, Søg drills, every Profil subpage) hides it, with `NativeTabs hidden`. This revision wins over every older line and board that says or draws the bar on a drill. The earlier objection, that hiding remounts the navigator and drops screen state, must be checked on a simulator when the tab shell changes. Routes outside the tabs (capture, wish form) never had it.

**Accessibility**: Native tab/tablist semantics come from the platform. Each tab carries a Danish label. The Indbakke badge conveys unread; row/card fill remains the non-color unread signal.

**Composition**: `mobile` collector chrome only. Public Astro and `admin` do not use it. Screens still pad scroll content to clear the native bar via `tabBarContentInset(safeAreaBottom)`; `FlatList` auto-inset support is limited, so keep the explicit bottom inset.

**Unsupported**: A custom floating capsule or a draggable / magnifying “well” (superseded — the OS owns the bar now). A center plus / FAB as a tab or inside the bar. Capture as a tab (`add` / `capture` trigger). Showing the bar below a root place. A sixth tab (Android caps at five). A tab without an accessibility label. Use on `admin` (Top tabs). *(Until 2026-12-03 this line also listed "Reordering Søg out of the center", "Discovery as the product name for slot 3" and "Icon-only with no labels"; superseded by the revision above.)*

**Example** *(not a rule)*: On Indbakke, the envelope tab is selected with a Liquid Glass pill and a badge “2”; the other four sit muted. On Samling, the grid tab is selected and the capture button sits at the top-right of the header.

**Code**: `apps/mobile/app/(tabs)/_layout.tsx` (`NativeTabs`). Icons: `apps/mobile/src/components/tab-bar-icon.tsx`. Stack motion: `apps/mobile/src/navigation/stack-motion.ts`. Parent swipe: `apps/mobile/src/navigation/place-swipe.ts`. Overview prefetch: `apps/mobile/src/navigation/place-overview-cache.ts` + `place-overview-prefetch.ts`. Capture button: `apps/mobile/src/components/collection-header.tsx`. Ratchet: `scripts/check-mobile-tab-bar.mjs`.

Flag missing context; do not invent values, tokens, variants, or rules.

### Thread row

**Revision 2026-10-10** (wins over the text below): two variants. `person` (under **Samtaler**): 48px round initial or Avatar, Handle, snippet. `bid` (under **Venter på dit svar**): the jersey as a 48 × 60 thumb, Handle, a `caption` jersey line, and the bid amount as the snippet. Time stays `mono` 12 trailing the Handle. Unread is an 8px `fill.primary` dot plus snippet weight 500, not a row fill. So a jersey photo in the leading slot and a price as the snippet are allowed on `bid` only.

**Purpose**: One conversation in Beskeder. Navigate to Samtale.

**Anatomy**: Leading 44×44 circular initial on `fill.secondary` (first letter of handle, Archivo 600). Handle (`heading-sm`). Snippet (`body`, one line, truncate). Relative time (`mono`, `content.muted`). No trailing chevron required.

**Properties**: `handle` (required). `snippet` (required). `time` (required). `unread` (boolean). `onPress`.

**Variants**: None. Unread vs read is a state, not a variant.

**States**: Read (canvas/`surface` row). Unread (`fill.secondary` row; snippet `content.primary` weight 500). Pressed, focus. Wide selected: unread/read fill plus 2px `fill.primary` leading edge (Layout ≥1024).

**Accessibility**: Name = handle + snippet + time; include “ulæst” when `unread`. Hit target ≥ 44 tall (row padding 14/20 in 4a is the example, not a token). Color fill is not the only unread signal (weight on the snippet).

**Composition**: Beskeder list under Top tabs. Empty list uses Empty state `inbox`. Do not use List row here.

**Unsupported**: Price as snippet. Jersey photo as the leading slot. Heart/wishlist chrome. Badge count on the row (count lives on the Tab bar envelope).

**Example** *(not a rule)*: `mikkel_fck` + “Hey — den hænger stadig…” + “2 t” on `fill.secondary`.

**Code**: Unmapped. Flag.

Flag missing context; do not invent values, tokens, variants, or rules.

### Activity card

**Revision 2026-10-10**: `retired`. Indbakke has no Aktivitet; incoming bids are Thread rows `bid`. Do not build or extend this component.

**Purpose**: One bid or thread event in Aktivitet. Tap opens the same conversation as the matching Thread row.

**Anatomy**: Title (`body` / `label`). Kit line (`mono`: club · season · type). Amount (`mono` 20px) in the **card body**, never over a jersey photo. Status (`mono`, `content.muted`: e.g. Afventer). Source handle. Trailing chevron (tap affordance). Optional jersey thumb is not required this gap — flag if a host adds one.

**Properties**: `title`, `kitLine`, `amount`, `status`, `unread`, `onPress`.

**Variants**: None. Event kind is copy, not a color variant.

**States**: Unread = `fill.secondary` fill. Read = `surface` + hairline `border.subtle`. Pressed, focus.

**Accessibility**: Name = title + amount + status + handle. Chevron decorative. Hit target ≥ 44. Amount is text, not color-only.

**Composition**: Aktivitet list. Same unread model as Thread row. Last cards clear the Tab bar.

**Unsupported**: Amount as overlay on a 4:5 tile. Buy / boost / ratings. A second inbox with a different unread count. Wash as unread.

**Example** *(not a rule)*: “Nyt bud på din trøje” + “FC København · 2024/25 · Hjemme” + “500 kr” + “Afventer” + “fra mikkel_fck”.

**Code**: Unmapped. Flag.

Flag missing context; do not invent values, tokens, variants, or rules.

### Chat bubble

**Purpose**: One message in a conversation.

**Anatomy**: Body (`body`). Timestamp below (`mono`, `content.muted`). Optional 4:5 image (`radius.md`) instead of or with text. No handle next to the bubble (handle is the conversation header).

**Properties**: `role`: `incoming` | `outgoing`. `text` optional. `image` optional. `time` required. At least one of `text` or `image`.

**Variants**: `incoming` = left, `fill.secondary` (dark mode: the dark `fill.secondary` alias — do not invent `#1C1C1C`). `outgoing` = right, `fill.primary` + `content.inverse`. Image follows the same alignment as its `role`.

**States**: Rest, focus. Sending/failed: flag — do not invent a third fill.

**Accessibility**: Name = text or “Billede” + time + “sendt” / “modtaget”. Image needs a short accessible description when the host has one; otherwise “Billede”. Contrast AA on both fills.

**Composition**: Conversation column with centered date (`mono`, `content.muted`) and Bid cards. Message composer below. Max width ~280–300px in 4c is an example, not a token — flag if a host needs a named max.

**Unsupported**: Left = me. Teal bubbles. Wash bubbles. System copy in a bubble (that is Bid card or centered date). Monogram glued to every bubble.

**Example** *(not a rule)*: Left gray “Hey — den hænger stadig…”; right black “500 er lidt lavt…”; right 4:5 neck label photo.

**Code**: Unmapped. Flag.

Flag missing context; do not invent values, tokens, variants, or rules.

### Bid card

**Revision 2026-10-10** (wins over the text below): the card carries its own jersey. Top: a jersey row (40 × 50 thumb, club and season in `label` 15 / 600, type · size in `mono`, chevron) with a hairline under it; it opens the jersey. Then a `label-sm` line in `content.secondary` (***handle* byder på din trøje** / **Du bød**), the amount in `mono` 28 / 500 with **kr** in `mono` 15 `content.secondary`, and either the two buttons (incoming pending: `primary` **Accepter**, `secondary` **Afvis**) or the status: **Accepteret** with a filled check, **Afvist** in `content.secondary`, **Afventer svar** for the sender. The sender of a declined bid also gets Button `secondary` **Send nyt bud**. Width 290, start-aligned for incoming, end-aligned for outgoing.

**Purpose**: A bud as a timeline object in the thread — communication, not checkout.

**Anatomy**: Body sentence (`body`). Amount (`mono` 20px) + status (`mono`, `content.muted`). Incoming **pending** only: Button `primary` **Accepter** + Button `secondary` **Afvis**, side by side, each ≥ 44 tall. Card on `surface` + `border.subtle` + `radius.md`. Align start (left), not centered.

**Properties**: `body`, `amount`, `status`: `pending` | `accepted` | `declined`. `incomingPending` (boolean). `onAccept`, `onDecline` when `incomingPending`.

**Variants**: None. Status is copy + which buttons show, not a wash.

**States**: Pending (buttons if incoming). Accepted / declined (no buttons). Pressed/focus on buttons only.

**Accessibility**: Name = body + amount + status. Buttons named “Accepter” / “Afvis”. Two actions here are accept vs decline of **one** bud — not two primaries for unrelated tasks. Reduced-motion: no travel on status change.

**Composition**: Conversation column. Creating a bud uses Send bud (under Søg), not this card’s footer.

**Unsupported**: Payment sheet. “Køb nu”. Amount on a Samling tile. Outgoing pending showing Accepter/Afvis for the sender. Help link.

**Example** *(not a rule)*: “mikkel_fck bød på din FC København 2024/25 Hjemme.” + “500 kr” + “Afventer” + Accepter / Afvis.

**Code**: Unmapped. Flag.

Flag missing context; do not invent values, tokens, variants, or rules.

### Message composer

**Revision 2026-10-10**: a **jersey reference** may sit above the row, in the reply-to slot: a 32 × 40 thumb, `caption` **Om trøjen**, the jersey in `label` 15 / 500, and a dismiss Icon button. It appears only when the conversation was opened from a jersey without a bid, is sent with the first message, and is gone after that.

**Purpose**: Reply with text and/or a photo at the bottom of Samtale.

**Anatomy**: Optional reply-to line (`body`/`caption`, truncate) + dismiss Icon button. Row: attach Icon button (name “Tilføj billede”) + Text field (placeholder “Skriv en besked”, `fill.secondary`, `radius.sm`, height ≥ 44) + send control (44×44, `radius.sm`, `fill.primary`, icon, name “Send”).

**Properties**: `value`, `replyTo` optional, `onDismissReply`, `onAttach`, `onSend`, `disabledSend` when empty and no pending image.

**Variants**: None. Do not add an Android Material variant this gap.

**States**: Rest, focus on the field (`border.strong` / `border.focus`, not wash). Disabled send when there is nothing to send. Keyboard open: composer stays above the OS keyboard; Tab bar is already hidden.

**Accessibility**: Field has a visible placeholder and an accessible name (“Besked”). Send disabled is not the only explanation. Hit targets ≥ 44. Contrast AA on the send fill.

**Composition**: Pinned to the conversation footer (safe-area). Not Button dock. Not on Indbakke list.

**Unsupported**: Teal send. Wash focus. Showing the Tab bar behind the composer. A second primary next to Send.

**Example** *(not a rule)*: Reply-to “Hey — den hænger stadig…” with dismiss; empty field; black send.

**Code**: Unmapped. Flag.

Flag missing context; do not invent values, tokens, variants, or rules.

### Banner

**Purpose**: Persistent or until-dismissed system feedback for a task failure or blocker (Save failed, catalog miss).

**Anatomy**: Body text (`type.body`). Optional title. Optional tertiary action. Not a stack of toasts.

**Properties**: `tone`: `danger` | `warning` | `info` | `success`. `message` (required). `action` optional.

**Variants**: Tone only. Never use `identity.wash` as tone.

**States**: Visible, dismissed. Do not auto-hide a Save error before the user can read it.

**Accessibility**: Announced when it appears. Tone is not the only signal (text + optional icon that is not emoji). Contrast AA.

**Composition**: Top of the current screen or confirm, below the header. One banner at a time.

**Unsupported**: Toast rain on every chip tap. Vision “still loading” as danger. Blocking Save with a banner instead of keeping the draft.

**Example** *(not a rule)*: `warning` “Klubben findes ikke i kataloget endnu” + draft kept; upgrade CTA is a Button, not a chip wash.

**Code**: Unmapped. Flag.

Flag missing context; do not invent values, tokens, variants, or rules.

### Toast

**Purpose**: Transient, animated feedback for an action that has already run — e.g. a save failure. Distinct from Banner (persistent, top of the current screen): a toast is bottom-anchored, auto-dismisses, and is fire-and-forget (Save never waits on it). Not for a blocker the collector must resolve inline — that stays a Banner or a `border.danger` field.

**Implementation (Standard library, 2026-09-06)**: The bespoke `ToastHost` was replaced by **`react-native-toast-message@2.5.0`** — a pure-JS library that renders reliably in **Expo Go** (no native module, no config plugin, no rebuild), after the hand-rolled Reanimated-in-`Modal` host would not render at runtime. Our `error` type is a small custom config renderer that keeps the app's own chrome, so it still reads as ours. See the **Deviation** note below for what changed versus the original lock.

**Anatomy**: One `type.body` line (`content.primary`) with a leading `danger` Ionicon (`alert-circle`) and a trailing **Prøv igen** action (`type.label`, `danger`-colored, hit ≥ 44). Chrome composes `fill.secondary` background, `radius.md`, a 1px `danger` accent border, and a whisper drop shadow — the same tokens as the danger Banner. No scrim, no focus trap.

**Properties**: Shown via `Toast.show({ type: 'error', text1, props: { onRetry } })`. `type` selects the config renderer (`error` = danger chrome). `text1` is the message. `props.onRetry` powers the Prøv igen action. `position: 'bottom'`.

**Placement**: Three `<Toast config={toastConfig} />` hosts, all bottom-anchored: one at the app root (`app/_layout.tsx`, after the navigators — **not** inside a React Native Modal) for tabs / first-session, one inside the `(capture)` group (`app/(capture)/_layout.tsx`) because that group is a `fullScreenModal` native surface the root host cannot cover, and one inside the collector door sheet (`src/first-session/door-sheet.tsx`) because that Sheet is a native Modal the root host cannot cover. The door sheet's failed-sign-in toast has no **Prøv igen** (`onRetry` is optional). The library's ref-priority stack routes each `Toast.show` to the topmost mounted host. `bottomOffset` derives from `useSafeAreaInsets` (+ dock clearance) so the toast clears the native tab bar / fade **Gem** dock.

**Motion**: The library's default spring in / fade out, accepted as part of the standard-library deviation below.

**Accessibility**: `accessibilityRole="alert"` on the card; tone is never the only signal (icon + text). Contrast AA on the `fill.secondary` surface.

**Unsupported**: A toast on top of **Gemt** (a *success* toast over the saved state stays unsupported — see Confirm and Save §). Using a toast as the only surface for a blocker the collector must fix (that is Banner / field error). A hardcoded nav-bar or dock height (use insets).

**Example** *(not a rule)*: Save fails → an `error` toast “Kunne ikke gemme trøjen” with a **Prøv igen** action floats above the fade **Gem** dock, then auto-dismisses. Fire-and-forget — Save never waits on it.

**Deviation (accepted 2026-09-06)**: We chose the standard library's behavior over pixel-matching the original bespoke lock, in exchange for runtime reliability in Expo Go. Accepted gaps versus the first lock: **single visible toast** (the library shows one at a time — no 3-deep newest-at-bottom stack), **no swipe-to-dismiss stack semantics** (library default swipe only), and the **motion** is the library's default rather than the tuned slide-up. The danger chrome (tokens, border, icon, Prøv igen) is preserved.

**Code**: `apps/mobile/src/components/toast-config.tsx` (custom `error` renderer), `apps/mobile/src/capture/saveFailureToast.ts` (`showSaveFailureToast`), hosts in `app/_layout.tsx`, `app/(capture)/_layout.tsx` + `src/first-session/door-sheet.tsx`. Library: `react-native-toast-message`.

Flag missing context; do not invent values, tokens, variants, or rules.

### Data table

> **Revision 2026-12-04 (Admin 2.0)** replaces this section for every page in the new shell. See the revision near the top of this file.

**Purpose**: Scan stamdata or collectors as rows, not as a photo grid.

**Anatomy**: Column headers use the **same size** as body cells, at a **bolder weight** (Base Data Table). Rows **48px** tall. Sticky header on scroll. **32×32** square thumb (`radius.sm`) on Kit and UserJersey rows; empty 32px slot when no photo. Club, season, and user identity rows use Mark/monogram instead of a KitPhoto thumb. Primary cell `type.body`. Season/ID/count cells `mono` at body size. Row divider `border.subtle`. Odd data rows `fill.secondary`, even data rows `surface` (zebra). No checkbox column.

**Properties**: `columns` (header + cell). `rows`. `onRowActivate` (required: opens drill). `selectedRowId` optional. Thumb URI required for Kit and UserJersey rows (empty slot if missing bytes).

**Variants**: `stamdata` and `collectors` share anatomy; columns differ. Do not add a third visual variant.

**States**: Rest (zebra), hover (row one shade darker: `border.subtle` on a gray row, `fill.secondary` on a white row), selected (same darker fill), focus (row + `border.focus`), empty (body replaced by Empty state `table`), loading (keep header; do not invent a skeleton wash). Column header hover may darken that header cell; do not invent sort chevrons until a column has a sort affordance.

**Accessibility**: Role table (or grid if the host requires it for keyboard). Row is the control; Enter/Space activates drill. Tab moves to the table; arrow keys move between rows. Color is not the only selected signal (hover/selected fill plus focus ring). Thumbs have empty alt when decorative next to a text name; if the thumb is the only photo cue, name the row including “photo” / “no photo”.

**Composition**: Admin shell body. Does not wrap Jersey tiles. Filters live in the toolbar Sheet, not as extra header widgets besides sort — flag a sort affordance if a column needs it rather than inventing a new primitive.

**Unsupported**: Bulk checkboxes. Batch action bars. 4:5 tiles. “+ New” in the table header. Archive JPEG as a club Mark. Stretching the thumb to 4:5. Importing Base Web.

**Example** *(not a rule)*: Master Data clubs: Mark, name (`en` CatalogLabel), country. Click opens club drill. Pagination Previous / Next under the table.

**Code**: Unmapped until `apps/admin` exists. Flag; do not invent a host API.

Flag missing context; do not invent values, tokens, variants, or rules.

### Top tabs

**Purpose**: Two-to-three-item underline control. Unused for admin **place** switching (waffle: Master Data | User Data). Master Data table switcher **Clubs** | **Leagues** | **Players**. **Indbakke Beskeder | Aktivitet** on `mobile`. Club drill Players | Jerseys | Honours is Chip pills, not Top tabs.

**Anatomy**: Horizontal text tabs. Active: `content.primary` plus a **2px** `fill.primary` underline. Inactive: `content.secondary`. No pill fill. No icons required. Hairline under the row (`border.subtle`).

**Properties**: `items`: two (Indbakke) or three (Master Data tables). `active`. `onChange`. Labels: English on `admin`; Danish on Indbakke (**Beskeder** | **Aktivitet**).

**Variants**: None.

**States**: Active, inactive, focus, hover. Underline moves with `motion.fast`; reduced-motion = instant, no travel.

**Accessibility**: Role tab/tablist. Keyboard: Left/Right between tabs. Hit target ≥ 44 tall.

**Composition**: Not for waffle places. Master Data list reuses it for Clubs | Leagues | Players. Indbakke: under the **Indbakke** title, above the list. Does not replace mobile Tab bar. Does not contain a “+ New” control. Club drill does not use this primitive.

**Unsupported**: Pill tabs. Four “metric table” pills. Icons-only tabs. Using Tab bar on `admin`. A third waffle place in this gap. Using Top tabs for Master Data | User Data. Chip `shortcut` as Beskeder | Aktivitet. Club drill Players | Jerseys | Honours as underline Top tabs.

**Example** *(not a rule)*: Indbakke: Beskeder underlined black; Aktivitet muted. Master Data: Clubs | Leagues | Players.

**Code**: `apps/mobile/src/ui/text-tabs.tsx`. The underline travels with `motion.duration.base` when the active tab changes.

Flag missing context; do not invent values, tokens, variants, or rules.

## Patterns

Status: `locked` for the compositions below. Other compositions: flag.

### Collection grid

> **Revision 2026-11-28 (Trøjerummet)** changes this on `mobile` only for surfaces its milestones have migrated; until then the text below applies. See the revision near the top of this file.

**Revision 2026-10-10** (decided by Nicklas; Paper page *04 Samling*, artboards *Samling / 01*–*05*). Where this block and the composition below disagree, **this block wins** until `/to-design` rewrites the composition.

1. **Header.** Samling in `display` 32, and the capture button as a 44 `fill.primary` disc with a `content.inverse` plus. The small `mono` count beside the title is replaced by the facts block.
2. **Collection facts.** Under the header, between two hairlines: three equal columns, each a `numeral` 40 value over a `caption` label — **Trøjer**, **Klubber** (clubs and national teams together), **Ældste sæson** (the start year of the oldest season). No dividers between columns; the first column aligns with the title. Hidden while the collection is empty.
3. **Chip row.** Leads with one icon-only `fill.secondary` chip that opens **Vis og sortér**. Then **Alle**, the shortcuts and **Tilpas** as before. Unselected chips are `fill.secondary` without a border. While a view other than Alle is active, the icon chip becomes a `fill.primary` chip with the view name, its count and a clear cross.
4. **Vis og sortér** is a Sheet `form`: **Vis** as Chip `single-select` with counts (Alle, Åbne for bud, Med bud, Private) and **Sortér** as List rows with a Mark (Senest tilføjet, Klub A–Å, Sæson nyeste først, Sæson ældste først). A tap commits and closes. The choice is remembered.
5. **Grouping.** Sorted by club, tiles sit under a `section` heading with the club name and a `mono` count, and the tile caption drops the club: `mono` 14 season with the size trailing, then `caption` type · player. In every other sort there are no headings and the tile caption is club (`heading-sm`) with the size trailing, then `mono` season · type. The club name appears in exactly one of the two places.
6. **Tile badge.** One badge only, top-left on the photo: `fill.primary` pill **n bud** while the jersey has unanswered bids. Private jerseys show a small lock disc in the same place. No "åben for bud" badge, no amount, no emblem.

**Gaps** (flag, do not invent): the empty result of a view; whether the facts block shows with fewer than three jerseys; dark mode.


**Purpose**: Scan owned jerseys.

**Composition**: Header (Samling + count + capture button; no Search field) + Chip `shortcut` row + Tilpas (hidden when empty) + two-column Jersey tiles (`space.gap.md`, `space.inset.md`) + native Tab bar. Empty collection uses Empty state `collection` instead of the grid **and** instead of the chip row.

**Unsupported**: Marketplace card extras. One-column gallery of uncropped 16:9 photos. Wash behind tiles. Kit-type chips on this screen. Search field in this header.

Flag missing context; do not invent patterns.

### Collection shortcuts (genveje)

> **Revision 2026-11-28 (Trøjerummet)** changes this on `mobile` only for surfaces its milestones have migrated; until then the text below applies. See the revision near the top of this file.

**Purpose**: Filter the owner’s collection to a saved AND of catalog facets, without putting kit type on Samling.

**Composition**:
1. Chip row: **Alle** (default, always first, always remains selected after creating a genvej) + zero or more named shortcuts. Trailing **Tilpas** text, never a plus.
2. Hide the whole row when the collection has zero jerseys.
3. Tilpas opens Sheet `form` **Genveje**: List row `manage` (drag-handle, name, count, edit, delete) + footer `primary` **Tilføj**. Reorder affordance is the drag-handle; do not treat the throwaway prototype’s up/down buttons as the lock.
4. Tilføj / edit swaps the **same** Sheet body to **Ny genvej**: Select fields for country, league, club, player; optional Text field for a custom name; helper that facets combine with **AND** (`type.body` or `caption`). Default name = labels of set facets. `primary` **Gem** disabled until at least one facet is set.
5. Each Select field opens a **full-screen** searchable picker (back + close): Search field, optional “Mest brugte”, List row `select` + Mark. One overlay on the Sheet — not a nested Sheet.
6. After Gem: dismiss form (back to list or close); **Alle stays the active chip**. Do not auto-select the new shortcut.
7. Active shortcut filters the grid: all set facets must match (AND). Alle shows the full collection.

**Unsupported**: Opening this flow from tab-bar plus. Kit type as a Samling chip. Auto-focusing the new chip. Public Astro genveje. A sixth tab named Genveje.

Flag missing context; do not invent patterns.

### Inbox

Status: `locked` (Revision 2026-10-10, decided by Nicklas). Paper page *06 Indbakke*: artboards *Indbakke / 01* and *02*. This revision wins over every older mention of **Beskeder** | **Aktivitet**, Activity card and the Detaljer screen elsewhere in this file until `/to-design` rewrites them.

**Purpose**: Show what waits for the collector first, then the people they talk to. A conversation is between two collectors, not about one jersey.

**Composition** (one list, no Top tabs; Tab bar visible, Indbakke selected, badge = unread conversations):
1. Title **Indbakke**.
2. Section **Venter på dit svar** (only when there is one): `section` heading with the count in `mono`. *(Superseded 2026-12-01 by Nicklas on surfaces that follow Trøjerummet: one row per jersey, not per bid; see Trøjerummet 5 → Changes 2026-12-01, second set.)* One Thread row `bid` per incoming pending bid: the jersey as a 48 × 60 thumb (`radius.sm`), the bidder's Handle, the jersey line in `caption` (club season · type), and **Bud på *n* kr** as the snippet. Opens that collector's conversation at the bid.
3. Section **Samtaler**: `section` heading. One Thread row `person` per collector, newest first: 48px round initial or Avatar, Handle, and the latest message as the snippet. A bid as the latest event reads **Dit bud på *n* kr · Afventer svar**, **Bud accepteret · *n* kr** and so on.
4. Unread is a `fill.primary` 8px dot trailing the row plus weight 500 on the snippet. No row fill.
5. Empty: `title` **Ingen samtaler endnu**, one `body` line that a conversation starts with a bid or a message, Button `primary` **Find trøjer** (to Søg) and Button `secondary` **Åbn for bud** (to Samling).
6. Wide ≥1024: list column + conversation (Layout). Same components.

**Unsupported**: Top tabs on Indbakke. Activity card. A row per jersey under **Samtaler**. Row fill as the unread signal. A compose-to-nobody control. Marketplace listing UI. Help.

**Venter på dit svar holds actions, not messages** (decided 2026-10-10): incoming pending bids, and later the Deal card steps where it is the collector's turn. Unread messages stay under **Samtaler**.

**Gaps** (flag, do not invent): long lists and paging; dark mode.

Flag missing context; do not invent patterns.

### Conversation

Status: `locked` (Revision 2026-10-10, decided by Nicklas). Paper page *06 Indbakke*: artboards *Samtale / 03*–*07*.

**Purpose**: Read and reply in the one thread two collectors share, including every bid between them.

**Composition** (Tab bar hidden):
1. **Header**, hairline below: Back, a 32px round initial or Avatar, the Handle (`label` 16, 600), and More. There is no jersey line in the header; the thread is not about one jersey.
2. **Column**: centred dates, Bid cards, Chat bubbles (`incoming` left = them, `outgoing` right = me), and system lines.
3. **Bid card** carries its own jersey: see the component's Revision. An incoming pending bid shows **Accepter** / **Afvis**; an answered bid shows the status instead. On the bidder's side a declined bid shows Button `secondary` **Send nyt bud**, which opens Send bid for that jersey.
4. **System line**: centred `caption` in `content.secondary`, max 300 wide, never a bubble. Used after accept: **Du accepterede buddet på *n* kr. Aftal betaling og levering med *handle* her i tråden.** (and the mirrored text for the bidder).
5. **Thread start** (no messages yet): a centred 64px initial or Avatar, Handle, and city · **n trøjer**.
6. **Message composer** pinned. Opened from a jersey without a bid, it shows a **jersey reference** above the field (see the component's Revision).

**More** opens a Sheet, not a screen: a profile row (44px initial or Avatar, Handle, city · n trøjer · **Se profil**, chevron) to Peer Profil; List rows **Rapportér** and **Blokér *handle***; **Slet samtale** in `danger`; and a `caption` that blocking hides the thread for both and delete removes it only for you. **Blokér** and **Slet samtale** each ask in a Sheet `confirm` first.

**Starting a conversation without a bid** (decided 2026-10-10): from a foreign jersey (the message Icon button beside **Send bud**, or **Skriv til *handle*** when the jersey is not åben for bud) and from Peer Profil (**Skriv besked**). It opens the one conversation with that collector, creating it on the first message sent.

**Accepting a bid** (decided 2026-10-10): the jersey stops being åben for bud, and every other pending bid on it is declined with a system line in its own thread (**Trøjen er gået til en anden samler.**). The owner can turn åben for bud on again if the deal falls through. In Indbakke 1.0 the system line after accept is all that follows; the Deal card comes with its own spec.

**Unsupported**: A pinned jersey row under the header. A separate Detaljer screen. Left = me. Tab bar. Payment. Wash bubbles. Blokér or Slet samtale without asking.

**Gaps** (flag, do not invent): a Bid card whose jersey was deleted or made private; the system line after a decline; sending and failed states; dark mode.

Flag missing context; do not invent patterns.

### Deal card (Handel)

Status: `locked` as a design (Revision 2026-10-10, decided by Nicklas), **not part of Indbakke 1.0**. It gets its own spec (Handel 1.0), and nothing here is built until that spec has settled consent, retention and deletion of the personal data it stores. Paper page *06 Indbakke*: artboards *Handel / 08*–*12*.

**Purpose**: Walk two collectors from an accepted bid to a delivered jersey. Money and parcels move outside KitCollective; the card only keeps the steps and shows whose turn it is.

**Anatomy**: one card per accepted bid, in the thread, 358 wide on `surface` with `border.subtle` and `radius.md`.
1. **Header**: the jersey row from Bid card (thumb, club and season, **Handel · *n* kr** in `mono`) with ***n* af 5** in `mono` trailing, hairline below.
2. **Five steps** in a column. Done: a 20px `fill.primary` disc with a check, the label in `body` 15, and a `mono` detail trailing (method or time). Current: a 20px ring with the number, the label at 600, one `label-sm` line that starts **Din tur.** for the one who must act, the step's content, and one Button `primary`. To do: a `fill.secondary` disc with the number and the label in `content.secondary`.

**The steps**:
1. **Adresse og betalingsmåde** (buyer). Button opens a Sheet `form`: name, address, postcode and city, and Chip `single-select` **MobilePay** | **Bankoverførsel**, with a `caption` that the address is kept for this deal and shown to the seller only when the payment is confirmed. One `primary` **Fortsæt**.
2. **Betal** (buyer). The seller's MobilePay number or account number in `mono` on `fill.secondary` with **Kopiér**; a `caption` that the payment happens outside KitCollective; `primary` **Jeg har betalt**; `tertiary` **Vedhæft kvittering (valgfrit)**. The seller saves the number once and is asked in the card only when it is missing.
3. **Betaling bekræftet** (seller). The receipt as a row when one is attached; `primary` **Bekræft betaling modtaget**; `tertiary` **Jeg har ikke fået pengene**. Confirming is what releases the address, not the receipt.
4. **Sendt** (seller). The buyer's address on `fill.secondary` with **Kopiér**; an optional tracking number field; `primary` **Markér som sendt**.
5. **Modtaget** (buyer). The tracking number when there is one; `primary` **Jeg har modtaget trøjen**.

**Unsupported**: Taking or holding money. A price, fee or buyer protection. Showing the address before step 3 is confirmed. A receipt as proof by itself. More than one `primary` on the card. The card for a bid that was not accepted.

**Gaps** (flag, do not invent): consent, retention and deletion of address, phone and account numbers and receipts; what **Jeg har ikke fået pengene** and a parcel that never arrives lead to; cancelling a deal; bank transfer details; reminders and time limits; the finished card; dark mode.

Flag missing context; do not invent patterns.

### Conversation details

Status: `retired` (Revision 2026-10-10). The Detaljer screen is replaced by the **More** Sheet under Conversation. Do not build it.

### Own Profil

> **Revision 2026-11-28 (Trøjerummet)** changes this on `mobile` only for surfaces its milestones have migrated; until then the text below applies. See the revision near the top of this file.

**Revision 2026-10-10** (decided by Nicklas; Paper page *08 Profil & Indstillinger*, artboards *Profil / 01*–*04*, *06*, *07* and *Samlerprofil / 05*). It wins over the older composition below until `/to-design` rewrites it.

**Canvas**: `canvas` with flat rows and hairlines, like the rest of the app. No `fill.secondary` canvas and no `surface` group cards on Profil or its drills.

**Home** (Tab bar visible): title **Profil** with a `fill.secondary` settings Icon button trailing. Identity: Avatar `lg`, Handle (`label` 18 / 600), and city · **n trøjer** (city per Vis by). Two `secondary` Buttons side by side: **Rediger profil** and **Se som andre** (opens the collector's own Peer Profil view). Then two rows: **Favoritter** with the count in `mono`, and **KitCollective+** with the status as value (**Prøve · n dage tilbage**, **Aktiv**, **Udløbet**, **Ikke aktiv**). Nothing else.

**Rediger profil** (Tab bar hidden): Back + title, no **Gem**. Avatar 88 with **Skift foto** under it. Rows label-left / value-right with chevron: **Brugernavn**, **Om mig** (one line, truncated), **By**. Then **Vis by på profil** with a Switch and the helper **Slået fra vises kun land.** Every row saves on its own: Brugernavn and Om mig open a Sheet `form` above the keyboard with one field and `primary` **Gem**; By opens Min lokation. The Brugernavn Sheet shows **Ledigt** (check) or **Optaget** under the field, and **Gem** is enabled only when the name is available or unchanged.

**Indstillinger** (Tab bar hidden): one flat list, no hub with leaves. `caption` 500 section labels and rows with the current value on the right:
- **Konto**: E-mail (masked, read-only until a code-confirmed change exists, KIT-317); Log ind med (the linked methods).
- **Om dig**: Fødselsdato; Køn. Both optional (**Tilføj** when unset), with the helper **Valgfrit. Vises ikke for andre. Bruges kun til statistik.** Køn is a Sheet with Chip `single-select`: Kvinde, Mand, Andet, Vil ikke oplyse. Either can be cleared again.
- **App**: Notifikationer; Sprog; Udseende (System / Lys / Mørk).
- **Privatliv**: Blokerede samlere (count; a list where a block can be lifted, asking first); Cookies; Mine data.
- **Log ud**, and **Slet konto** in `danger`; both ask in a Sheet `confirm`. Version in `mono` last.

**Notifikationer**: one screen. **Push**: Bud, Beskeder, Match på ønsker. **E-mail**: Bud og beskeder, Match på ønsker, Nyheder (off by default). Switch rows only.

**KitCollective+** (from the Profil row): `title` with the state (**Gratis prøve**, **KitCollective+**, **Udløbet**) and one `body` line with the date (**Slutter 13. oktober. Intet trækkes.** / **Fornyes …**). Two fact rows (Ønsker; Fotogenkendelse). Dock: `primary` **Vælg plan** (opens the paywall Sheet) when there is no paid plan, **Administrer abonnement** (opens the store) when there is; `tertiary` **Gendan køb**.

**Peer Profil** (another collector; Tab bar hidden): Back and More (Rapportér, Blokér). Avatar `lg`, Handle, city · n trøjer, About me in `body` 15. One `primary` Button **Skriv besked** (opens the conversation with that collector). Chips **Alle n** | **Åbne for bud n**, then the two-column Jersey tile grid. **Se som andre** shows this view of oneself without the Button.

**Removed**: Skift adgangskode and the password-confirmed e-mail change (no password after First session 1.0; a code-confirmed e-mail change is a follow-up); Profiloplysninger (it was Rediger profil); phone; separate Push and E-mail screens; the Indstillinger and Cookie rows on Profil home.

**Personal data**: birthday and gender are never shown to other collectors, never used to target a collector, and are reported only in aggregate. A collector can clear them, and they are deleted with the account.

**Unsupported**: Gender or birthday on a public surface or as a required field. A save bar on Rediger profil. A settings hub with a second level of group pages. Follow, followers or ratings on Peer Profil. Marketplace account chrome.

**Gaps** (flag, do not invent): the birthday picker; Favoritter and Min lokation keep the older composition below, on the new canvas; change e-mail with a code; Mine data; dark mode.

**Older composition** (superseded where the Revision speaks):

**Purpose**: Own-collector identity, favorites, and settings live under the Profil tab — list + drill, not a control panel and not a marketplace account hub.

**Composition**:
1. **Home (5a)** — Header title **Profil** (`display` 28 — the recurring overview title). Canvas `fill.secondary`. Three `surface` groups (`radius.md`):
   - Identity card: Avatar `lg` + username (`heading-sm`) + location `mono` (`{city} · {country}` when “Vis by” is on; country only when off) + Button `secondary` **Rediger profil** (hit target ≥ 44; do not copy the hi-fi’s 36px height). The card is not a List row.
   - Favoritter: List row `navigate`, leading `icon`, meta `{n} trøjer`, trailing `chevron`.
   - Indstillinger + Cookie-indstillinger: two `navigate` rows, leading `icon`, trailing `chevron`.
   Nothing else on home: no debug line, no balance, no orders, no Help, no legal. Last group clears the Tab bar. Tab bar **visible**; person slot selected.
2. **Rediger profil** — Back + title + trailing `primary` text **Gem**. Canvas `fill.secondary`. “Skift foto”: List row leading `avatar` `md`. Text field username (helper states locked on Text field). Text field About me (multiline). Location row `navigate` (title “Min lokation”, meta city/country). “Vis by på profil”: trailing `switch` + helper under the title. Tab bar hidden. No gender field.
3. **Min lokation** — Country list first (fixture list this gap; live geocoding is not in this lock). Current country: `mono` meta “Nuværende” + `chevron`. No flags, no map. Then city: Search field `city` + “Populære byer · {country}”. Selected city: trailing `check` (no chevron). No match: one `navigate` row **Brug «{query}»** with helper that it saves as a free tag — not an error. Tab bar hidden.
4. **Favoritter** — Back + title. Two-column Jersey tiles (same 4:5 + caption as Samling). No price, no heart overlay, no owner handle on the tile. Empty: Empty state with honest body; **flag** the action if the host needs one — do not invent a `primary` that starts a chat. Tab bar hidden.
5. **Indstillinger hub** — Back + title. Four groups with `mono` section labels:
   - Profiloplysninger / Kontoindstillinger (`navigate`)
   - Push-notifikationer / E-mail-notifikationer (`navigate`)
   - Sprog (meta current language + `chevron`) / Mørk tilstand (meta current appearance + `chevron`)
   - Privatlivsindstillinger (`navigate`) + List row `danger` **Log ud** (icon + label, no chevron)
   Tab bar hidden.
6. **Leaves** — Account (email as a read-only value with its “Bekræftet” meta; phone with trailing `action` “Skift”; birthday as a value + `chevron`; linked accounts; Slet min konto). Push (grouped switches; master “Slå push til” in its **own last group**; off dims the other groups to 40%). Email (Nyheder off by default; high-priority on). Privacy (switches + one `navigate` “Administrer kontodata”). Sprog and Mørk tilstand are the **same** `select` list: selected row trailing `check` in `fill.primary`, unselected rows `chevron` or empty — do not show the word “Valgt” and a chevron together. Appearance options: System / Light / Dark (hub meta “Systemindstilling” when system). Daily-limit and birthday **picker chrome** are not locked — flag; do not invent a calendar or stepper.
7. **Log ud / Slet min konto** — Sheet `confirm` (`radius.lg`, scrim). Title + consequence + dock `destructive` + `tertiary` Annuller. Not a full-screen place.
8. **Cookie-indstillinger** — Grouped consent: necessary = `mono` “Altid aktive” (no Switch). Analysis and marketing = Switch. Button dock: `primary` **Acceptér alle**, `secondary` **Kun nødvendige**, `tertiary` **Bekræft mine valg**. No legal essay. Tab bar hidden.

**Unsupported**: Marketplace account chrome (listings, payments, postage, Help, About, legal as primary rows). Gender. Control-panel accordions (prototype C). Hero + Sheet (prototype B). Tab bar on drills. Product shield as Avatar. `#0B0B0B` as a new dark canvas. Success-green uniqueness. Prototype switcher. Copying `prototype-profile/` as the host API. Other-collector Profil (still the Detaljer stub).

Flag missing context; do not invent patterns.

### Own UserJersey detail

> **Revision 2026-11-28 (Trøjerummet)** changes this on `mobile` only for surfaces its milestones have migrated; until then the text below applies. See the revision near the top of this file.

Status: `locked` (Revision 2026-10-10, decided by Nicklas). Paper page *04 Samling*: artboards *Egen trøje / 01*–*09*.

**Purpose**: Show one owned jersey and let the owner correct any single fact in one step.

**Composition** (one scrolling column; the native Tab bar stays, as Tab bar → Hide behavior says for every ordinary drill-down. *Superseded 2026-10-17 by Nicklas (KIT-287): this line said "Tab bar hidden", which contradicted Hide behavior.*):
1. **Photo**: 4:5, full width, swipe between photos. Round `surface` Back and More buttons over it, and a small count pill (`1/2`) bottom-right. No dots.
2. **Thumb strip**: 48 × 60 thumbs, the current one outlined in `fill.primary`; a trailing `fill.secondary` tile adds a photo. Tapping a thumb jumps; long content scrolls horizontally.
3. **Title block**: a `caption` line (**Trøje nr. n · type**), the club or national team in `display` 32, and the season in `numeral` 44 trailing on the same baseline.
4. **Bid row** (only while the jersey has unanswered bids): the first thing under the title block, above the player row, so a bid is never below the fold. A slim `fill.secondary` row (`radius.md`, 48 high) that reads like an Indbakke thread, not like an alert: the latest two bidders as overlapping 26px initial discs, **n bud venter på svar** (`label` 15, 500), the time of the latest in `mono`, and a trailing chevron. The whole row opens the thread. No amount, no `fill.primary`, no count disc. It is quieter than the player row under it on purpose.
5. **Player row**: `fill.secondary`, `radius.md`: Number emblem `lg`, player name (`label` 16, 600), `caption` **Spiller på ryggen**, trailing chevron. Without a player: the dashed add emblem and **Tilføj spiller**.
6. **Fact rows**: Type, Størrelse, Stand, Badge as label-left / value-right List rows. No Note row in 1.0 (decided 2026-10-10). An unset optional fact reads **Tilføj** in `content.muted`.
7. **Settings**: **Åben for bud** and **Privat** as List rows with a Switch and one helper line each. Private turns bids off and disables that Switch, with the helper saying why. *(Superseded 2026-12-01 by Nicklas on surfaces that follow Trøjerummet: one three-step control under the title block; see Trøjerummet 5 → Changes 2026-12-01.)*

**Editing**: every fact is its own target; there is no Rediger screen. Type, size, condition and badge open a Sheet `form` with Chip `single-select`; *(Size and condition: superseded 2026-12-03 by `SizeSegment` and the star `ConditionScale`, Revision 2026-12-03 · Opstramning.)* season opens a Sheet with the club's seasons and decade chips; a tap saves and closes. Player and club open the full-screen picker. Changing **club** is the only edit that asks first: a Sheet lists what is kept and what is reset (player, and badge when it no longer applies) with `primary` **Skift til *klub*** and `tertiary` **Behold *klub***. Changing season keeps the player only if he was in that squad.

**More** opens a Sheet of List rows: Tilføj eller skift fotos, and **Slet trøjen** in `danger`. Delete asks in a Sheet `confirm` that shows the jersey and says what happens to its photos and bids; the `destructive` Button lives only there.

**Unsupported**: A `destructive` Button on the detail itself. The two settings in separate cards. A six-cell spec grid in Archivo. A bid amount on this screen. A share action before the public web layer exists. *("Tab bar on this screen" was listed here until 2026-10-17; superseded by Nicklas, KIT-287: the bar stays, per Hide behavior.)*

**Gaps** (flag, do not invent): what happens to open bids on delete is not defined in `CONTEXT.md`; free name and number on the back; dark mode.

Flag missing context; do not invent patterns.

### Søg home and typeahead

> **Revision 2026-11-28 (Trøjerummet)** changes this on `mobile` only for surfaces its milestones have migrated; until then the text below applies. See the revision near the top of this file.

Status: `locked` (Revision 2026-10-10, decided by Nicklas). Paper page *05 Søg & Send bud*: artboards *Søg / 01 Hjem* and *Søg / 02 Mens du skriver*.

**Purpose**: Get from the Søg tab to another collector's jersey in as few taps as possible.

**Home** (Tab bar visible, Søg active):
1. Title **Søg** in `display` 32.
2. **Search field**, the first thing on the screen: `fill.secondary`, `radius.pill`, 48 high, no border, placeholder **Klub, spiller eller samler**. This is the Søg variant of Search field and wins over the bordered chrome there.
3. Shelf **Åbne for bud**: `section` heading with a trailing **Se alle**, then Jersey tiles 148 wide that scroll sideways (4:5 photo, club, owner's size, season · type). No bid badge and no amount.
4. Shelf **Klubber og landshold**: Chips in one row that scrolls sideways, most collected first. A chip opens the Søg catalog drill.
5. Shelf **Samlere**: List rows with a 44px Avatar, Handle, and a `caption` line (**n trøjer · n åbne for bud**), trailing chevron.

**Typeahead** (from the first character):
1. The field takes the top of the screen: Back replaces the search icon and the title goes away; a clear control sits on the right.
2. **One flat list** of hits, 64 high with a hairline between rows. The kind is the `caption` under the name (**Klub · n trøjer**, **Landshold**, **Spiller**, **Kit**, **Samler**), never a section heading. The leading 44px slot shows what the hit is: initials on `fill.secondary` (`radius.sm`) for a club or national team, a Number emblem for a player, a jersey thumb for a kit, a round Avatar for a collector.
3. Under the list: **Trøjer** as a `section` heading with the count in `mono`, then the same two-column Jersey tile grid as Samling.

**Unsupported**: A heading per hit kind. Trøjer | Katalog | Samlere tabs. A bid amount or bid badge on a tile here. A bordered search field on this place.

**Gaps** (flag, do not invent): no hits; recent searches; what **Se alle** opens; loading and offline; dark mode.

Flag missing context; do not invent patterns.

### Foreign UserJersey detail

> **Revision 2026-11-28 (Trøjerummet)** changes this on `mobile` only for surfaces its milestones have migrated; until then the text below applies. See the revision near the top of this file.

Status: `locked` (Revision 2026-10-10, decided by Nicklas). Paper page *05 Søg & Send bud*: artboards *Fremmed trøje / 03*, *05* and *06*.

**Purpose**: Show another collector's jersey with the facts that decide a bid, and one way to bid.

**Composition** (one scrolling column, the same as Own UserJersey detail; Tab bar hidden on iOS, where the screen is a full-screen modal over the tabs. On Android the Material bar stays: react-native-screens falls back to a push inside the Søg stack, and hiding `NativeTabs` remounts the navigator (Hide behavior). Nicklas, 2026-10-18, KIT-290):
1. **Photo**: 4:5, full width, swipe between photos. Round `surface` Back, Favorit and More buttons over it, and the count pill bottom-right. No thumb strip.
2. **Title block**: a `caption` line with the type, plus **· Åben for bud** when it is; the club or national team in `display` 32; the season in `numeral` 44 trailing on the same baseline.
3. **Player row** (only with a player): `fill.secondary`, `radius.md`, Number emblem `lg`, player name, `caption` **Spiller på ryggen**. No chevron; it is not editable.
4. **Fact rows**: Størrelse, Stand, Badge as label-left / value-right List rows. Unset facts are left out. Nothing here is a target.
5. **Owner**: last, under the facts. A `caption` **Ejer**, then one row with a 44px Avatar, Handle, a `caption` line (city per Vis by · **n trøjer**) and a trailing chevron. Opens Peer Profil.
6. **Button dock** (sticks to the bottom, hairline above):
   - Åben for bud, no bid from this collector: a 54px `secondary` message Icon button (name **Skriv til *handle***) and Button `primary` **Send bud** filling the rest.
   - This collector has a pending bid: the button is replaced by one `fill.secondary` row (`radius.md`, 54 high): **Dit bud** and the amount in `mono`, the status **Afventer svar** in `mono` `content.secondary`, trailing chevron. The row opens the thread. This is the only place a collector's own amount shows outside the thread. One pending bid per collector per jersey: there is no way to bid again while it waits (decided 2026-10-10).
   - Not åben for bud: Button `secondary` **Skriv til *handle*** alone (decided 2026-10-10 with Indbakke; it replaces the earlier "no action").

**After sending**: back on this screen, a Toast once (**Dit bud er sendt til *handle***), and the dock shows the own bid row.

**More** opens a Sheet with **Rapportér** and **Blokér**.

**Unsupported**: The immersive photo stage with a bottom sheet. The owner between the title and the facts. **Send bud** on a jersey that is not åben for bud. **Byd igen** beside a pending bid. Other collectors' amounts. An amount on the photo. Editing. Tab bar on this screen on iOS.

**Gaps** (flag, do not invent): the dock after a bid is accepted or declined; dark mode.

Flag missing context; do not invent patterns.

### Send bid

> **Revision 2026-11-28 (Trøjerummet)** changes this on `mobile` only for surfaces its milestones have migrated; until then the text below applies. See the revision near the top of this file.

Status: `locked` (Revision 2026-10-10, decided by Nicklas). Paper page *05 Søg & Send bud*: artboard *Send bud / 04 Beløb*.

**Purpose**: Start a bud on **another** collector’s UserJersey. Lands as a message in their Indbakke.

**Composition** (stack screen under **Søg**; Tab bar hidden; the number pad is open from the start):
1. Back + title **Send bud**.
2. **Jersey summary**: a 56 × 70 thumb (`radius.sm`), club and season (`label` 16, 600), type · size · condition in `mono`, and player · owner Handle in `caption`. No large photo.
3. **Amount**, centred and the one bold thing: `caption` **Dit bud**, the amount in `mono` 56 / 500 with **kr** in `mono` 20 `content.secondary`, and a 2px `fill.primary` underline as the focus mark. Whole kroner only.
4. **Dock above the number pad**: a `caption` line (**handle får dit bud i Indbakke. Det er ikke et køb.**), then Button `primary` that carries the amount (**Send bud på 250 kr**). Without an amount the button reads **Send bud** and is disabled.

**Unsupported**: Entry from **own** Samling tiles. A large photo on this screen. Price overlay on the photo. Preset amount chips *(still unsupported; since 2026-12-01 the three adjust chips under the amount are allowed on surfaces that follow Trøjerummet, because they change the typed amount and set none)*. A helper showing the last bid or any other collector's amount (decided 2026-10-10). Cart. “Køb nu”. Wash focus. The `numeral` face for the amount. Tab bar on this screen. Starting Send bud from Indbakke as a compose-to-nobody control. Entry from a foreign Profil: flag (not locked).

**Gaps** (flag, do not invent): a failed send; an upper limit; dark mode.

Flag missing context; do not invent patterns.

### Ønsker

> **Revision 2026-11-28 (Trøjerummet)** changes this on `mobile` only for surfaces its milestones have migrated; until then the text below applies. See the revision near the top of this file.

Status: `locked` (Revision 2026-10-10, decided by Nicklas). Paper page *07 Ønsker & KitCollective+*: artboards *Ønsker / 01*, *04*, *05*, *06* and *Søg / 07*. This revision wins over the older rule that Ønsker reuses List-row manage rows and gets no row of its own.

**Purpose**: Let a collector say what they look for and show them when it turns up.

**Without Plus** (Tab bar visible, Ønsker selected): the tab sells itself; no Sheet opens until the collector asks.
1. Title **Ønsker**.
2. `title` **Få besked, når trøjen dukker op** and one `body` line: **Vi siger til, når en samler åbner den for bud.**
3. One example Wish row on `fill.secondary` (`radius.md`) with two match thumbs and **2 nye**, marked **Eksempel** in `caption`.
4. Above the Tab bar: Button `primary` **Prøv gratis i *n* dage** (trial not used) or **Fortsæt med Plus** (trial used), and a `caption` with the monthly price from the store. The button opens the paywall Sheet.

**With Plus**:
1. Title **Ønsker** with a `fill.primary` add Icon button trailing (as Samling's capture button).
2. **Wish row**, hairline between rows: the club or national team with season in `label` 16 / 600; type · size in `mono` (**Alle sæsoner**, **Alle størrelser** when a facet is open); trailing a `fill.primary` pill **n nye** for unseen matches, or the match count in `mono` when all are seen; and More. Under it the matches as 84 × 105 thumbs (`radius.sm`) with the owner's Handle in `caption-sm`, scrolling sideways; a thumb opens that jersey. A wish without a match shows **Ingen endnu** in `caption` and no thumbs.
3. More opens a Sheet with **Rediger** and **Slet** (`danger`); delete asks first.
4. The Ønsker tab badge counts unseen matches. Opening the tab marks them seen.
5. No wishes yet: `title` **Ingen ønsker endnu** and Button `primary` **Nyt ønske**.

**Nyt ønske / Rediger ønske** (stack screen, Tab bar hidden): Back + title. **Klub eller landshold** and **Sæson** as label-left / value-right rows that open the full-screen picker; **Type** and **Størrelse** as Chip `single-select` with **Alle** first. *(Size and condition: superseded 2026-12-03 by `SizeSegment` and the star `ConditionScale`, Revision 2026-12-03 · Opstramning.)* A `fill.secondary` row shows up to two thumbs and ***n* trøjer matcher lige nu** as soon as one facet is set (**Ingen matcher lige nu** without thumbs when none do). Button dock: `primary` **Gem ønske**, disabled until one of club, national team, season or type is set. The OS push prompt follows the first saved wish, as before.

**Lapsed** (Entitlement expired): a `fill.secondary` card first in the list, **Plus er udløbet**, **Du får ikke besked om nye trøjer.**, Button `primary` **Fortsæt** (opens the paywall Sheet). Wish rows stay, without matches and More; each has a `tertiary` **Slet**. No add button.

**Ønsk denne** (under Søg): on a Kit drill where no copy is åben for bud, and on a search whose jerseys are all closed, a `fill.secondary` card: **Ingen åbne for bud**, ***n* samlere har den.**, Button `primary` **Ønsk denne**. It opens Nyt ønske with the facets filled in; without Plus it opens the paywall Sheet first.

**Unsupported**: A paywall Sheet on opening the tab. Starting the trial by opening the tab or tapping add. Edit and delete Icon buttons on the row. A match shown only as a row fill. **Ønsk denne** on a foreign UserJersey detail. A price or bid amount on a match thumb. Favorit as a wish.

**Gaps** (flag, do not invent): many matches on one wish; a match whose jersey closed again; loading and offline; dark mode.

Flag missing context; do not invent patterns.

### KitCollective+ paywall

Status: `locked` (Revision 2026-10-10, decided by Nicklas). Paper page *07 Ønsker & KitCollective+*: artboards *KitCollective+ / 02* and *03*. Replaces "paywall card" under Deferred primitives.

**Purpose**: Start the trial, or sell a plan, in one Sheet with one button.

**Anatomy** (Sheet over the place it was opened from): `title` **KitCollective+** with a close Icon button; two benefit lines with a check, in `body` 15: **Besked ved match**, **Ubegrænset fotogenkendelse**; then one of two bodies; Button `primary`; a row of `tertiary` links **Gendan køb**, **Vilkår**, **Privatliv**.

**Trial** (trial not used): a `fill.secondary` timeline of three lines, `mono` label and `label-sm` text: **I dag** — ***n* dage gratis**; the day before the end — **Påmindelse**; the last day — **Prøven slutter**. A `label-sm` line in `content.secondary`: **Derefter *price*/md. Intet trækkes automatisk.** Button **Start gratis prøve**. No plan is chosen here, because the trial takes no payment. The trial starts on this button and nowhere else.

**Buy** (trial used or over): two plan rows as a radio group. **Årlig** is preselected: 2px `fill.primary` border, the yearly price in `mono`, a `fill.primary` pill with the saving, and the price per month trailing. **Månedlig**: hairline border, price per month trailing. Button **Fortsæt med årlig** / **Fortsæt med månedlig**.

**Numbers**: the trial length comes from Offer in Admin (3 days at launch); prices and the saving come from the store. Nothing is hardcoded, and a price that has not loaded shows a skeleton, never **…**.

**Unsupported**: Two purchase buttons. A plan choice before the trial. "Vision Matcher" or other internal names in the copy. A longer benefit list. Wash or colour on the Sheet. Showing the Sheet without the collector asking.

**Gaps** (flag, do not invent): purchase in progress, failed and restored states; the store being unavailable; whether the day-before reminder is also a push or an Indbakke row (the e-mail is locked: Transactional e-mail 10); dark mode.

Flag missing context; do not invent patterns.

### Transactional e-mail

Status: `locked` (Revision 2026-12-01, decided by Nicklas). **Supersedes Revision 2026-10-10** (the grey Top with a curved edge, the tactical board, the identity colours on `email`, mono amounts, fact rows, middot-separated lines and the KC lockup are all gone). Paper "KitCollective App", page *09 E-mail*: artboards *2.0 / 01*–*12* (light, 600), *2.0 / Telefon / 05* and *01* (375), *2.0 / Mørk / 05* and *01* (dark). The boards named *Forældet · Lys / Mørk / Telefon* are the 2026-10-10 design and are no longer a source. Where a drawing and this text disagree, this text wins.

**What is locked and what is not**: the skeleton, the three kinds, every size and colour below, the twelve headlines and the rules are locked. The Danish lines on the boards are **not** approved unless the copy table says so; they are marked *proposal* and an implementing agent ships them only after Nicklas has approved them.

**Purpose**: Tell the collector one thing that happened and give one way back into the app. Never a newsletter.

**Taste**: Trøjerummet on `email`: white ground, ink, condensed print, and the jersey hanging from the rail. The mail uses the Trøjerummet colour values (Revision 2026-11-28); it has no colours of its own.

**Colours** (as drawn):

| Role | Light | Dark | Trøjerummet token |
| --- | --- | --- | --- |
| Ground | `#FFFFFF` | `#121315` | `canvas` |
| Text, lockup, headline, large type | `#1B1C1F` | `#F2F2EF` | `contentPrimary` |
| Supporting line, muted line, footer, declined amount | `#62646A` | `#9A9CA2` | `contentSecondary` |
| Footer hairline | `#E2E2DE` | `#2B2D31` | `borderSubtle` |
| Rail | `#CFCFCB` | `#3A3C41` | drawn off the `rail` token (`#C9CAC5` / `#37393E`): flagged, see Gaps |
| Amount underline | `#EBD96A` | `#EBD96A` | `attention` |
| Button fill / label | `#1B1C1F` / `#FFFFFF` | `#F2F2EF` / `#121315` | `fillPrimary` / `contentInverse` |

**Skeleton** (one column, 600 wide; every mail, in this order):

1. **Head**: padding 36 top, 40 sides, 30 bottom. The Skjoldet **lockup** (shield 26 × 30 beside the wordmark, see Logo), 28 below it the **headline** in Saira Extra Condensed 800, uppercase, 72 / 64, and 12 below that one **supporting line** in IBM Plex Sans 18 / 26, secondary colour.
2. **Rail**: a 3px line across the full 600, no inset.
3. **Under the rail**: one thing, set by the kind (below). It starts directly under the rail.
4. **Body**: padding 28 top, 40 sides, 40 bottom, gap 28. At most one **primary button** (full width, 58 high, radius 14, label IBM Plex Sans 600 17 / 22) and at most one **muted line** (IBM Plex Sans 15 / 22, secondary colour). Jersey mails open the body with the jersey row.
5. **Footer**: a 1px hairline on top, padding 24 top, 40 sides, 36 bottom, gap 6. Two lines in IBM Plex Sans 13 / 19, secondary colour: the **reason line** (why this mail was sent), then the **legal sender line**, which is the one word **KitCollective** (decided 2026-12-01: no address and no CVR).

Nothing else exists in a mail: no fact rows, no boxed blocks, no second button, no illustration.

**Three kinds**:

- **Jersey mails** (05, 06, 07, 09, 12; since 2026-12-01 mail 12 has no photo, see the note under the table). Under the rail: the jersey's **first photo**, edge to edge, 600 × 420, cropped to fill and anchored to the top so the collar hangs from the rail. The body opens with the **jersey row**: the crest (48 high, contained), 14 beside it the club or national team in Archivo 800 24 / 28 over "type, player, size" in IBM Plex Sans 16 / 22 secondary, separated by commas (**Hjemme, Henry 12, str. M**); on the right, in Saira Extra Condensed 800 56 / 52:
  - 05 and 06: the **bid amount**, with a 5px `attention` line 2 below it, as wide as the amount.
  - 07: the bid amount in the secondary colour, **no** underline.
  - 09 and 12: the **season** (**11/12**, or the year for a national team: **2006**), no underline.
- **Code mails** (01, 02). Under the rail: the **code** in Saira Extra Condensed 800 150 / 140, tracking 0.02em, inset 40, 28 above and 8 below, in two groups of three digits.
- **Text mails** (03, 04, 08, 10, 11). Under the rail, inset 40, 28 above (32 for 08):
  - 03: the label **Ny e-mail** in IBM Plex Sans 16 / 22 secondary, 6 below it the **masked new address** in Archivo 800 34 / 40, tracking -0.02em.
  - 04: nothing; the body follows the rail.
  - 08: the **message** in Archivo 700 34 / 42, tracking -0.02em.
  - 10: **no price** (decided 2026-12-01). The mail says the trial ends tomorrow and that the price is shown in the app; it prints no amount. The board still draws **39 kr** in very large numerals with a line beside it: that part is gone, and what sits under the rail in its place is not redrawn (see Open).
  - 11: the **neutral wish jersey** in grey (decided 2026-12-01): the same asset as the `WishTile` on the club page, one grey outline of a jersey on a hanger. Not a photo of a jersey and nothing desaturated on the server. No jersey row under it. The board still draws a desaturated photo, 600 × 340; the outline's size and ground in a mail are not drawn (see Open).

**The twelve mails** (structure, locked):

| # | Mail | Kind | Headline (image, locked) | Under the rail | Right of the jersey row | Button |
| --- | --- | --- | --- | --- | --- | --- |
| 01 | Login code | code | DIN KODE | code | | none |
| 02 | Confirm new e-mail | code | BEKRÆFT DIN / NYE E-MAIL | code | | none |
| 03 | E-mail changed (to the old address) | text | DIN E-MAIL / ER ÆNDRET | masked new address | | none |
| 04 | Account deleted | text | DIN KONTO / ER SLETTET | nothing | | none |
| 05 | New bid | jersey | NYT BUD PÅ / DIN TRØJE | first photo | amount, underlined | Se buddet |
| 06 | Bid accepted | jersey | DIT BUD ER / ACCEPTERET | first photo | amount, underlined | Åbn samtalen |
| 07 | Bid declined | jersey | DIT BUD ER / AFVIST | first photo | amount, muted | Send nyt bud |
| 08 | New message | text | NY BESKED | the message | | Svar |
| 09 | Wish match | jersey | DEN ER / DUKKET OP | first photo | season | Se trøjen |
| 10 | Trial ends tomorrow | text | PRØVEN SLUTTER / I MORGEN | no price *(2026-12-01)*; not redrawn | | Fortsæt med Plus |
| 11 | Plus expired | text | PLUS ER / UDLØBET | the neutral wish jersey in grey *(2026-12-01)* | | Fortsæt med Plus |
| 12 | Jersey taken down | jersey, without a photo *(2026-12-01)* | DIN TRØJE / ER FJERNET | nothing | season | none |

The slash is the drawn line break. Subjects are unchanged from 2026-10-10: *code* er din kode; *code* bekræfter din nye e-mail; Din e-mail er ændret; Din konto er slettet; Nyt bud på din trøje; Dit bud er accepteret; Dit bud er afvist; Ny besked fra *handle*; Din ønskede trøje er dukket op; Din prøve slutter i morgen; KitCollective+ er udløbet; Din trøje er fjernet.

**Mail 12 has no photo** (decided 2026-12-01; a take-down deletes the photo before the mail is written). It names the jersey in live text: the club or national team, the season and the type. Nothing hangs under the rail, and the body follows it as in 04. The board still hangs the photo; it is not redrawn.

07 keeps its variant when the jersey went to someone else: supporting line **Trøjen er gået til en anden samler.** and no button (locked 2026-10-10, unchanged).

**Copy** (Danish, quoted exactly; *approved* = Nicklas has approved the words, *proposal* = drawn on the board, not approved):

| # | Supporting line | Muted line | Reason line |
| --- | --- | --- | --- |
| 01 | Skriv den i appen. Den gælder i 10 minutter. *(proposal; the minutes come from configuration)* | Har du ikke bedt om en kode, kan du se bort fra mailen. Ingen kan logge ind uden den. *(proposal)* | Du får denne mail, fordi nogen bad om en kode til denne adresse. *(proposal)* |
| 02 | Skriv koden i appen. Den gælder i 10 minutter. *(proposal)* | Har du ikke bedt om at skifte e-mail, kan du se bort fra mailen. Din adresse er uændret. *(proposal)* | Du får denne mail, fordi nogen bad om at bruge denne adresse på KitCollective. *(proposal)* |
| 03 | Din konto bruger nu en ny adresse. *(proposal)* | none for now. The board's line ("Var det ikke dig? Svar på denne mail …") invites a reply and was taken out on 2026-12-01; a line returns when the reply address exists *(see Open)* | Du får denne mail på din gamle adresse, fordi e-mailen på din konto blev ændret. *(proposal)* |
| 04 | Din samling, dine bud og dine beskeder er fjernet. *(proposal)* | Tak, fordi du var med. Du kan altid oprette en ny konto, men den gamle samling kan ikke hentes tilbage. *(proposal)* | Du får denne mail, fordi din konto blev slettet. Vi skriver ikke igen. *(proposal)* |
| 05 | *handle* har budt på din *club season*. *(proposal)* | Du kan acceptere, afvise eller skrive til *handle* i Indbakke. Et bud er ikke et køb. *(proposal)* | Du får denne mail, fordi mail om nye bud og svar er slået til. Slå fra under Notifikationer. *(approved 2026-11-30)* |
| 06 | *handle* har sagt ja til dit bud. *(proposal)* | Aftal betaling og forsendelse med *handle* i Indbakke. KitCollective håndterer ikke betalingen. *(proposal)* | as 05 *(approved 2026-11-30)* |
| 07 | *handle* har sagt nej til dit bud. *(proposal)* | Trøjen er stadig åben for bud. *(proposal)* | as 05 *(approved 2026-11-30)* |
| 08 | Fra *handle*, om *club season*. *(form decided 2026-12-01)* | none | Du får denne mail, fordi mail om beskeder er slået til. Slå fra under Notifikationer. *(approved 2026-11-30)* |
| 09 | En trøje fra din ønskeliste er åben for bud. *(proposal)* | Den hænger hos en samler i *city*. Du kan sende et bud eller en besked. *(proposal)* | Du får denne mail, fordi du har et ønske på *club or country, season*. Slå fra under Notifikationer. Without a club or country: Du får denne mail, fordi du har et ønske, der passer på den. Slå fra under Notifikationer. *(approved 2026-11-30; the board's "fordi du ønsker dig …" loses)* |
| 10 | Dine *n* dage med KitCollective+ er næsten gået. *(proposal)* The line beside the price is gone with the price. | Gør du ingenting, bliver der ikke trukket noget, og dine ønsker sættes på pause. Prisen står i appen. *(proposal; the last sentence is new 2026-12-01 and is not on the board)* | Du får denne mail, fordi din gratis prøve slutter. *(proposal)* |
| 11 | Dine ønsker er sat på pause. *(proposal)* | Dine ønsker er gemt. De får farve igen, når du fortsætter. *(proposal)* | Du får denne mail, fordi dit KitCollective+ er udløbet. *(proposal)* |
| 12 | Vi har fjernet en trøje fra din samling. *(proposal)* | Den brød vores retningslinjer. *(proposal; the board's second sentence invites a reply and was taken out on 2026-12-01)* | Du får denne mail, fordi den handler om din konto. *(proposal)* |

Also approved 2026-11-30 and unchanged: the inbox preview line of 08 is **Fra *handle*.** and of 09 **En trøje fra din ønskeliste.**; an 08 for a message without text shows ***handle* har sendt et billede.** or ***handle* har sendt en trøje.** as the thing under the rail. Where a board line and an approved text differ, the approved text wins. The legal sender line is **KitCollective** and nothing more (decided 2026-12-01); the board's **KitCollective, [firmanavn, adresse, CVR]** is no longer the rule.

**Rules**:

- **A headline never contains a variable.** The twelve headlines are fixed words. A name, a club or a season goes in the supporting line: 08 is **NY BESKED** with **Fra *handle*, om *club season*.** under it.
- **Headlines are images, everything else is live text.** Each of the twelve headlines is a pre-rendered image in Saira Extra Condensed 800, one for light and one for dark, with the headline as its alt text. The code, bid amounts, seasons, handles, club names and all body copy are live text. Their font stack names the drawn face first (Saira Extra Condensed for numerals; Archivo for the club and the large text; IBM Plex Sans for copy) and ends in a system fallback.
- **Nothing a collector needs may be lost when images are blocked.** With every image blocked the mail still shows the headline (as alt text), the supporting line, the code or the amount, the club, the button and the footer. The jersey photo and the crest are the only things that may be missing.
- **The code is always real text**: it can be selected and copied, and a screen reader reads it. The gap between the two groups is spacing, not a character, so a copy gives six digits.
- A live line must hold in the fallback face: no clipped code, no overlapping amount, at 600 and at 375.
- **One address is both From and Reply-To on every mail** (decided 2026-12-01), with the sender name **KitCollective**. The address itself is not chosen: Nicklas has to create the mailbox first. Until it exists the sender stays `noreply@kitcollective.app`, and no mail may say "reply to this mail".
- A code leads the subject so it can be read without opening the mail.
- A bid amount is shown in the mail, never in the subject or the preheader. The `attention` underline marks a bid that is live or accepted (05, 06); a declined bid (07) is muted and has none.
- Which mails can be switched off (approved 2026-11-30 with the Notifikationer switches): account mails (01–04, 12) and the Plus mails (10, 11) are always sent; 05–07 follow the e-mail switch for bids; 08 the switch for messages; 09 **Match på ønsker**. The reason line of a mail that can be switched off says where.
- 08 is sent only if the message is still unread after 15 minutes, and at most once per conversation until it is opened.
- No mail prints a price (decided 2026-12-01). Mail 10 says the price is shown in the app; the earlier rule that it reads the price from the store is gone.
- Copy is short: the headline, one line, the thing, at most one muted line. No greeting, no sign-off.

**Dark**: the same skeleton in the dark column of the colour table: ground `#121315`, text `#F2F2EF`, muted `#9A9CA2`, hairline `#2B2D31`, rail `#3A3C41`, a light button (`#F2F2EF`) with a dark label (`#121315`), the dark headline image and the dark lockup. The `attention` underline and the jersey photo do not change. A client that forces its own inversion and ignores the dark styles must still show a readable headline, lockup and button.

**Phone** (375): sides 20. Head padding 28 top, 24 bottom; headline 56 / 50; supporting line 17 / 24. Photo 375 × 330. Code 112 / 104 with 22 above. Body padding 24 top, 32 bottom; club 20 / 24; "type, player, size" 15 / 20; amount or season 44 / 42. The button (58 high), the muted line and the footer keep their sizes.

**Drawn and not drawn**: all twelve mails are drawn in light at 600. Since the decisions of 2026-12-01 the boards of 10 (price), 11 (desaturated photo), 12 (photo), 03 and 12 (the reply sentence) and every footer (the bracketed company line) no longer match this text; this text wins and none of them is redrawn. Phone and dark are drawn for **05 and 01 only**. The other ten follow the same parts with the values above; no further artboard is needed, and none may be invented. Not drawn at all: dark at 375; the text mails' large type at 375 (03, 08, 10) and the grey photo of 11 at 375; a jersey mail whose jersey has no photo or no crest; the 07 variant boards; 08 with a long message, with a message without text, or without a jersey to name.

**Unsupported**: The tactical board or any illustration. A coloured, grey or gradient field. A curved or shaped edge. The identity colours anywhere on `email`. Mono type. Fact rows or boxed blocks. Lines separated by middots. The KC lockup. A variable in a headline. A headline, a code or an amount that exists only inside an image. Two buttons. Marketing blocks, social icons or app-store badges. A bid amount in a subject line.

**Open** (not approved; decide before the mail it blocks is built):

- Every line marked *proposal* in the copy table.
- **The reply address**: decided 2026-12-02: `support@kitcollective.app` is Reply-To on every mail and `hello@kitcollective.app` is the sender (`SES_FROM`). The code carries it through `MAIL_REPLY_TO` (Reply-To on the SES message, and a `mailto` line under the legal sender line in the Email 2.0 footer when set; neither when unset). Still open: whether 03 and 12 get a line that invites a reply again, and its words.
- **10 without a price**: what sits under the rail now that the price is gone (nothing, as in 04, until it is redrawn), and where the sentence about the price goes (proposed in the muted line).
- **11**: the neutral wish jersey has to be exported from Paper (it is drawn on page 20, board "Søg · Klub · Sæsoner og ønske"), in a light and a dark version if the ground needs it; its size and ground in the mail are not drawn.
- **12**: whether the crest, the player and the size stay in the row beside the club, season and type (the decision names those three only); and the operator's reason, shown in 2026-10-10 as **Årsag**, is no longer drawn.
- **08**: a Conversation is one thread between two collectors and is not about one jersey, so "om *club season*" has a source only when the message can be tied to a bid or a jersey. The line without one is not drawn.
- **09**: the muted line names the owner's city, which exists only when the owner shares it (Vis by).
- **The legal sender line and company law** (flagged for Nicklas, not decided): the line is just **KitCollective**. If KitCollective is run by a registered company, Danish company law may require the company's name, registered seat and CVR number on electronic business messages, so the line may have to grow when a company sends these mails. Check before that day.
- The support address is still a placeholder.

**Gaps** (flag, do not invent): the rail is drawn `#CFCFCB` / `#3A3C41`, not the `rail` token; the dark lockup is drawn `#F2F2EF`, but Logo allows only `#1B1C1F` or `#FFFFFF`, so the existing white lockup file is used; the photo crop is hand-placed per sample on the boards (anchored between 0% and 22% from the top); the fallback sizes when Saira Extra Condensed is missing; the amount format for five digits and up; deep links for the buttons of 10 and 11; the list of take-down reasons; English and other languages; a welcome mail and Handel mails are not designed.

### Confirm and Save

> **Revision 2026-11-28 (Trøjerummet)** changes this on `mobile` only for surfaces its milestones have migrated; until then the text below applies. See the revision near the top of this file.

**Revision 2026-10-09** (decided by Nicklas; drawn in Paper, page *03 Tilføj trøje*, artboards *Add jersey / Proposal 01–06*). Where this block and the numbered composition below disagree, **this block wins** until `/to-design` rewrites the composition. The benchmark is the Uber one: the recommended answer is already selected, and one black button finishes.

1. **Size and condition live on the hub.** The two Chip `single-select` groups (Størrelse, Stand) sit directly on Confirm, under the identity block, each with a `type.label` heading. *(Size and condition: superseded 2026-12-03 by `SizeSegment` and the star `ConditionScale`, Revision 2026-12-03 · Opstramning.)* The **Detaljer** drill remains only for the optional Badge and Noter, reached from one quiet row (**Badge og noter · valgfrit**, trailing chevron). No Detaljer donut.
2. **Identity is the headline.** The Vision result replaces the Data card, its donut and the green banner: a `captionSm` line (**Fundet af Vision**, `success`, small spark), the club or national team in `display`, then season · kit type · player in `mono`, with a `fill.secondary` pill **Ret** on the trailing edge. The whole block opens the **Data** drill. **Empty** (Vision off, or no result; Paper *Add jersey / Gap 01*): the label reads **Vision er slået fra** (or **Vision fandt ikke trøjen**) in `content.secondary`, the headline **Vælg klub og sæson** in `content.muted`, the `mono` line **Klub · sæson · type**, and the trailing pill is **Vælg** in `fill.primary` instead of the `fill.secondary` **Ret** — it is the next required action. Size and condition stay usable; **Gem** stays disabled.
3. **Low confidence** uses the same block, not a separate strip: label **Vision er ikke sikker** (`content.secondary`), the guess in `content.muted` with a question mark, alternatives spelled out in `mono`, then two pills — **Brug forslaget** (`fill.primary`) and **Vælg selv** (`fill.secondary`). Nothing is pre-selected and **Gem** stays disabled until one is pressed.
4. **Vision in flight** fills the same block: label **Vision læser trøjen**, each fact appears as it lands, the rest are `fill.secondary` placeholder bars. Size and condition are usable meanwhile. The scan line and crest ring from *Brand moments* run on the front photo **once per photo**, never on a re-open.
5. **Jersey index.** With one jersey the index (circle **1** + trailing add) sits in the header, trailing the title. With two or more it drops to its own scrolling row under the header, as before, and keeps the per-jersey photo count badge.
6. **Photo strip shows photos, not empty roles.** Only filled 4:5 slots render, followed by one narrow `fill.secondary` tile (plus icon, caption **Foto**) that opens the picker. Roles are still assigned by fill order and changed in the Photo lightbox. The dashed empty role slots and the **Upload** tile are gone.
7. **The sandbox strip is conditional.** It renders only while this session has photos without a jersey, with a count caption (**4 fotos uden trøje**). In bulk its full-screen form is *Fotos uden trøje* (see Capture session).
8. **Saved sheet.** Shows the jersey's front photo (4:5 thumb, `radius.sm`), **Gemt** (`title`), club · season · type (`body`), and the running count in `mono` (**Trøje nr. 5 i din samling**). Buttons in order: `primary` **Tilføj næste trøje**, `secondary` **Endnu en *klub*** (prefills the saved side only), `tertiary` **Se samlingen**.
9. **Size is a sticky default.** The last saved size is pre-selected on the next jersey in the same session and on the next session. Condition is never sticky. This lifts the earlier “measure first” hold.

**Gaps** (flag, do not invent): the Data drill itself is unchanged and not redrawn. A season alternative on low confidence needs the adapter to return one. Dark mode for the identity block is not drawn.

**Revision 2026-12-02 · Season missing** (decided by Nicklas: suggestions, variant B; drawn in Paper, page *20 Trøjerummet 2.0*, board *Forslag · Bekræft · sæson mangler · B forslag*). It applies when the club or national team is known but the season is not: Vision found none, or found one below the confidence threshold.

1. The identity label reads **Vision fandt holdet** in `content.secondary`, without the spark. **Fundet af Vision** in `success` is only used when side and season are both found.
2. The side stays the headline; the season slot at its trailing edge is empty. The known facts (kit type, player) and the **Ret** pill stay as they are.
3. Under the identity block sits **Hvilken sæson?** (`type.label`) and one strip in the style of the size strip: up to three suggested seasons in the season numeral face, then **Anden ›**, which opens the season picker. Nothing is pre-selected. Season labels are the catalog's own: a national team kit may read `2014`.
4. Picking a season puts it in the headline's season slot and removes the strip. **Ret** changes it later.
5. With no suggestion to offer, the strip is replaced by one `fill.primary` pill **Vælg sæson ›** in the season slot (variant A on the same page).
6. **Gem** stays disabled until a season is chosen and reads **Vælg sæson for at gemme** (`fill.secondary` ground, `content.secondary` text).

**Gaps** (flag, do not invent): dark mode and large text for this state are not drawn (the strip follows the Large text rule and wraps); a missing kit type or side is not designed beyond the existing empty state.

**Purpose**: Attach photos to catalog identity and save without a wizard. Jersey #2 stays under 45 seconds because Save-required fields are two taps away (hub row → drill), and nothing Save does not require sits in front of **Gem**.

**Composition** (one scrolling **hub** column, `mobile` only; same hub for a single jersey and for each active jersey in bulk). A pinned **Bekræft** header (`title`) sits in its own top chrome with the inverted fade/blur scrim; there is no subtitle. A top-left circular **Luk** (X) chrome button (the Sheet/lightbox idiom — `withAlpha(content.primary, 0.06)` disc, `radius.pill`, hit 44, accessible name **Luk**) sits in that header beside the title, above the scrim; tapping it dismisses the whole `(capture)` modal back to Samling. **Single exit** (Gap 2026-09-06): **Luk** and the redirect-away effect (Confirm-with-a-gone-session, and the same effect on the Data/Detaljer drills) share **one** guarded `router.dismissTo("/(tabs)/collection")` — idempotent via an `exitedRef` so a Luk press can never race the redirect into two navigations — which pops the fullScreenModal to Samling in a single transition. **Not** `router.replace`: replacing from inside the modal stacked a fresh tabs screen on top of the closing modal, which the collector saw as a double hop / intermediate flash. The in-progress draft persists (plain exit, no discard prompt) — capture already persists the draft after each pick/shot. Jersey index + trailing add is the first scrolled block, then the photo strip, then the sandbox strip (unbound thumbs + **Upload**). Vision (if any) follows the sandbox. **Data** and **Detaljer** sit last in the hub column, just above the fade **Gem** dock: a flex spacer (`flexGrow: 1`) holds them there when the photo belts are short; when the belts grow, they remain the last scrolled block and do not overlap **Gem**. They are two **full-width** bordered `surface` boxes (`border.subtle`, `radius.md`) **stacked** in one column (`flexDirection: column`, `gap`), **not** two half-width side-by-side columns — two separate cards, not one hairline-grouped pair. Both cards share one `minHeight` (measured to the taller **Data** card) so they read as an equal, matched pair; the shorter **Detaljer** card centres its content in that shared height rather than truncating or hiding **Spiller**. Fact capsules sit inside each card. Each card is one horizontal, vertically-centred row: a leading 44px progress donut, a middle column of title over a wrapping row of compact field capsules, and a trailing `chevron-forward`. Because both rows are vertically centred inside equal-height cards, the two donuts share a left x and the two chevrons share a right x — aligned as a pair. The donut track is `fill.secondary`; the arc is `warning` while any required step is missing and `fill.primary` when the section is complete; `type.monoSm` `n/n` sits in the centre (`content.primary`). Capsules are `radius.pill` + `captionSm` — **not** Chip (Chip stays the picker on the drill, hit 44). Filled capsules use `fill.secondary` / `content.primary` and show the value. Empty capsules use a dashed `border.subtle` and the field name as placeholder so missing optional **Spiller** is visible without blocking **Gem**. Data facts: Klub, Sæson, Type, Spiller. Detaljer facts: Størrelse, Stand. The whole block is one press to the drill. This is grouping for scanability, **not** a numbered stepper and **not** tabs:

1. **Jersey index** (always visible): circular tabs (`radius.pill`, hit target 44) numbered 1, 2, … then a trailing circular add (`fill.secondary`, plus icon) immediately after the **last** jersey in the same horizontal group — not pinned to the screen’s trailing edge. The group scrolls together. Rest = `fill.secondary` / `content.primary` (quiet gray next to black — not `danger` / `warning` / `info`). Selected = `fill.primary` / `content.inverse`. A small `captionSm` badge on the circle shows that jersey’s photo count (hidden at 0). Add creates the next jersey (jersey 1 already exists) and flips a single session into bulk. Then the **photo viewer**: larger 4:5 Photo slots (`space.inset.lg × 6` wide) in a horizontal scroll — **no** outer frame; the photos and the scroll are the chrome. Role is a top-left pill badge **on** the image (`captionSm`, `fill.primary`). Tapping a **filled** slot opens the **Photo lightbox** (Erstat / Slet / Skift rolle, plus Beskrivelse when Andet); an **empty** slot opens the picker for that role (or binds the first unbound photo in bulk). Binding an 11th photo onto this jersey is refused with helper text — the photo stays in the unbound strip (bulk) or is not taken (camera shutter off at 10). **Unbound photos** (sandbox) sit in a second unframed strip **under** the viewer — always shown, and tucked close to the viewer (a tighter `space.gapMd` between the two strips than the hub column's `space.gapLg`) so it reads as attached to the photos, not floating mid-column. Tap a thumb to bind onto the active jersey. A `close-circle` icon flush to the thumb’s **top-right corner** (`danger` on a `surface` disc; accessible name **Fjern foto n fra sandkassen**) removes it from the session — not a text pill and not inset from the edge. Trailing dashed **Upload** opens Photos or Files. No “Uredigerede” heading. There is no Mærke slot.
2. Vision suggestion on this jersey — club, season, kit type — and, on bulk dumps with every photo still unbound, a **grouping** suggestion that proposes photoId groups as UserJersey drafts. High confidence **pre-selects** identity fields on the **Data** drill and pre-binds grouping via the same bind reducers as a tap. Low confidence: a quiet strip with **Brug** + dismiss (single-jersey grouping only; multi-jersey suggest-only is a `/to-design` gap — do not invent Confirm tabs). **Grouping in-flight** (Gap 2026-09-19): on a 4+ unbound dump while grouping is analyzing, unmount the AI Vision Analyzer banner (keep a 44px spacer so the hub does not jump) and replace empty Photo slots with a wait canvas — same 4:5 viewer size, **no** slot frames, a small hop plus rotating copy (**Forsøger at gruppere dine trøjer** / **Du kan starte grupperingen selv**). Not a blocking analysing screen; **Gem** stays the dock. Do not pre-guess empty jersey tabs. As groups land, sandbox thumbs gather per jersey then stay gone; occupied slots roll out in sequence (first photo fade, later roll); the traveling tab pill animates 3→2→1. High-confidence grouping bind uses the same bind reducers as a tap, then **fill-order** on that draft so empty universal slots receive bound photos in picker order — the occupied strip can reveal. Collector can still **Erstat** / **Skift rolle** in the Photo lightbox. Identity Vision starts as soon as the first grouped jersey has photos; later jerseys queue sequentially 1→2→3 (timeout/error/skip fail-open: no retry loop). Grouping may still be revealing later tabs — do not lock tabs. `prefers-reduced-motion` holds the hop still and shows one wait line without opacity cycling. Failure: wait chrome clears; human bind remains. Save never waits. Vision may suggest groups but does **not** let the VLM invent Photo slot roles; fill-order after bind is picker order into empty universals, not auto-commit of left/right from print. **AI Vision Analyzer banner** (Gap 2026-09-06): the Vision slot holds a persistent status strip when no interactive suggestion strip is showing. It composes the accepted Banner extension (`border` 1, `radius.md`, reduced `space.inset.sm`) with a static AI icon (`sparkles`) on the left of the `type.body` text and, while analysing, a trailing `ActivityIndicator`. Four states: **inactive** (“AI Analyzer er ikke aktiveret”, neutral `border.subtle`), **out-of-quota** (“AI Analyzer er ude af forbrug”, `warning`), **analyzing** (“AI Vision analyserer …”, `info` border + a light-blue tint composed from `info` via `withAlpha`, spinner right, skeleton bars — the in-flight skeleton, never a blocking screen), and **success** (“AI Vision udfyldte trøjens data”, Banner `success` tone / green). The success green is the Banner primitive's own `tone: success` and is **distinct** from the donut, which stays “never `success` green”. The interactive **Brug** / dismiss suggestion strip and this status banner never stack — the slot shows one or the other. The banner is chrome only: it never gates **Gem** (Save never waits). While grouping is analyzing, this banner is unmounted (spacer only) and returns when grouping closes.
3. **Data** row → stack page (native back swipe + `chevron-back` left of the title). Required: **Vælg klub eller landshold** then **Vælg sæson** (same `CatalogSelectRow` layout: Mark when set, placeholder when empty, trailing chevron). Optional **Vælg spiller** (name + `Nr. n` meta) after a side is set. Kit type Chip `single-select` (Hjemme / Ude / Tredje / **Fjerde** / Keeper / Special). Optional **Badge** Switch (`Switch` primitive): off hides chips; on reveals Chip `single-select` of sleeve patches for the chosen season from live Nest `/v1/catalog` (league + competition pads on that season). No Batch. No Noter on this drill. No free-text club. Club / NationalTeam / season / player open a **full-screen** picker (`CatalogPickerModal`: Luk X top-left, title beside it, Search field, List row + Mark) — **not** a Sheet. Only one picker at a time; choosing a side reveals the season row, it does not stack a second overlay on a closing picker. Fade **Gem** dock commits the capture session and pops back to the hub — it is **not** jersey Save, stays enabled, and does not show “Tilføj mindst ét foto.”
4. **Detaljer** row → stack page (same back chrome). Always required for jersey Save: size (XS–XXL) and condition (Ny / Brugt / Slidt) Chip `single-select` groups, each with a `type.label` heading, sitting freely on canvas — no `surface` group, no hairline box around the pair. Thumb-reach; not free text; not stars. Optional **Noter** Text field below those chips. Fade **Gem** dock is the same drill commit as Data (session persist + back to hub), not jersey Save.
5. Optional **Noter** Text field on the **Detaljer** drill, below size and condition. Multiline. Heading matches Størrelse / Stand (`type.label`) with muted **Valgfrit** beside the title. Does not block **Gem**. Not on the hub and not on **Data**.
6. Button dock (`fade` variant) on the **hub**: one `primary` **Gem** (`width.fill`); the form scrolls softly under it — no hard hairline over the scroll. Disabled until photo + Club or NationalTeam + season + type + size + condition are set. **No** Save-block helper string sits over the hub **Gem** — the **Data** / **Detaljer** donuts (`warning` arc + `n/n`) and dashed empty capsules already surface what is missing, so a disabled **Gem** does not read as a dead black button. When more than one unsaved jersey remains in the session, the label is **Gem og næste**; the enablement rule does not change. Drill docks (Data / Detaljer) use the same fade **Gem** chrome but always enabled: they persist the session and return to the hub.

**Bulk chrome**: jersey index + add-after-last is always on the hub (single and bulk). The **sandbox** strip sits under the viewer and is **always** visible: unbound thumbs (tap binds onto the active jersey) plus a trailing dashed **Upload** tile that opens the Photos/Files picker (`pickUploadFiles`). Each sandbox thumb has a compact `danger` close icon that drops the photo from the session. The strip does not hide when empty — Upload remains. Each jersey still caps at 10 photos. Do not ship a thinner bulk form that drops size or condition. A cellar dump of many jerseys (tens or ~100) is this chrome — there is **no** session-wide photo cap.

**Defaults**: “Ny trøje” does not inherit club or NationalTeam. “Samme klub” prefills the saved side only — not season, type, or condition. Size **is** a sticky default since Revision 2026-10-09 (last saved size pre-selected); condition is not.

**Unsupported**: Stamdata | Detaljer (or any Confirm tabs). Admin Top tabs reused on Confirm. A numbered stepper or wizard chrome (the two rows are grouping, not “trin 1 / trin 2”). Promoting player print onto the Confirm **hub**. A hard-bordered Button dock edge fighting the scrolling form (use the `fade` variant). Stepped opacity bands on the fade scrim. Title **Bekræft og gem** or a subtitle under **Bekræft**. Pill tabs “Trøje *n* · count” or a text “+ trøje”. A leading plus (add stays after the last jersey in the group). Square jersey index tabs (they are `radius.pill`). A plus pinned to the screen’s trailing edge. A border frame around the photo strip. A full-width scrim bar for the role label (use the top-left pill). A text **Fjern** pill on sandbox thumbs (use the `danger` close icon). Inset padding on that close icon (it sits flush in the thumb’s top-right corner). Long-press drag between viewer and sandbox (tap a sandbox thumb to bind; an empty viewer slot binds the first unbound photo in bulk; lightbox **Skift rolle** / **Slet** on a filled slot). An **Uredigerede** heading above the viewer. **Flere trøjer i denne upload** as a separate link (the circular add is that escape). A silent photo replace with no Photo lightbox preview. Stacking a season or player picker on top of a still-open club picker — or using a Sheet for those Confirm pickers (they are full-screen `CatalogPickerModal`). Shirt Squad field completeness before the row exists. Prefilling club on “Ny trøje”. Free-text club. Blocking on manufacturer, `catalogKitId`, or kit completeness. Star ratings for condition. A “Mere” type chip that hides Keeper/Special. Identity-wash or success-green donut strokes. **Noter** on the Confirm hub or on **Data**. A `surface` group or hairline box around size and condition on the **Detaljer** drill. **Valgfrit** as helper under the Noter box (it sits muted beside the heading). Unboxing the hub **Data** / **Detaljer** rows. Grouping those two hub rows into one hairline pair. Stacking those hub cards with mismatched heights, or pinning them under the sandbox with no spacer so they sit mid-screen when the photo belts are short. Two half-width side-by-side Data/Detaljer columns on the phone hub (`flexDirection: row`) — they stack full width and share one `minHeight`, because narrow half-width columns force **Data**'s four capsules to wrap into a cramped tower. A Save-block helper string stacked over the hub **Gem** (the donuts and dashed capsules carry that signal). A wide `space.gapLg` gap between the photo viewer and the sandbox strip (they sit tight at `space.gapMd`). A Confirm hub with no way out (the top-left **Luk** dismisses the capture modal to Samling). A one-line ` · ` caption that hides empty fields (especially optional Spiller). Chip `single-select` as the hub fact preview (capsules are read-only and compact). Player print / nameset fields on the Confirm hub — the Spiller capsule is optional preview only. Vision as grouping. An extra **Brug** on every high-confidence hit. Two different Save-enablement rules for single vs bulk. Green success confetti; a toast on top of **Gemt** (this still bars a *success* toast over the saved state; it does **not** bar the **error** toast for a *save failure*, which is allowed — Components → Toast, Gap 2026-09-06). A Mærke slot or a unique fifth Andet slot. Requiring all four universal photos or an Andet Beskrivelse to Save. Auto-chunking every ten photos into a jersey. Five empty bouncing Photo slots as grouping in-flight chrome (use the wait canvas). Role overlay on the repeat camera. Silently dropping an 11th photo.

**Example** *(not a rule)*: Pinned **Bekræft**, circle **1** with a small “3”, plus immediately after it in the same row, unframed photo strip with Forside/Bagside/Venstre captions on the photos, Data and Detaljer stacked full width as an equal-height pair just above **Gem**, Data donut at 3/3 after Vision pre-selected F.C. København / 2023/24 / Hjemme, collector opens Detaljer, taps L and Brugt, **Gem** enables. Spiller and Badge stay optional on Data. Noter sits on Detaljer. The Data facts read FC Barcelona, 2023/24, Hjemme as filled capsules and Spiller as a dashed placeholder until a player is chosen.

Flag missing context; do not invent patterns.

### Capture session

> **Revision 2026-11-28 (Trøjerummet)** changes this on `mobile` only for surfaces its milestones have migrated; until then the text below applies. See the revision near the top of this file.

**Revision 2026-10-09** (decided by Nicklas; Paper page *03 Tilføj trøje*, artboards *Add jersey / Start 01–03*, *Proposal 07–09*, *Error …*). Where this block and the numbered composition below disagree, **this block wins** until `/to-design` rewrites the composition.

1. **Chooser.** Still a Sheet `form`, still commit-on-tap, still one `tertiary` **Annuller**. The two List rows become two equal `fill.secondary` tiles side by side (`radius.md`, line icon top-left, title + one-word helper bottom-left): **Tag billeder** (Kamera) and **Vælg billeder** (Fotos eller filer). The caption is one line: **Én trøje eller en hel bunke. Vision sorterer dem.** The Sheet never asks single versus bulk — the photo count decides, as before.
2. **Vision row** on the Chooser, under a hairline: spark icon, **Vision** (`label`), a one-line helper, the remaining quota in `mono` (**7 af 10 tilbage denne måned**; hidden for Plus), and a trailing Switch. Default on; the last choice is remembered. **Off**: no Vision call is made; three photos or fewer land on Confirm with an empty identity block, four or more land directly in *Fotos uden trøje*; caption reads **… Du sorterer selv.** **Quota used**: Switch off and disabled at `opacity.disabled`, quota line in `danger` with the renewal date, helper becomes a link to KitCollective+.
3. **Bulk overview** (four or more photos, Vision on). A full-screen place inside the `(capture)` modal, before Confirm. Header: Luk + count as title (**6 trøjer fundet**) + photos · sorted in `mono`. Then, only when it has content, the **inbox row** (`fill.secondary`, `radius.md`): stacked thumbs, **4 fotos uden trøje**, a `fill.primary` pill **Sortér**. Then one List row per jersey draft — 4:5 thumb, club (`heading-sm`), season · type (`mono`), and a fixed-width trailing status: `warning` dot + **Tjek** (low confidence, sorted first), **Str. og stand** (`content.secondary`, confident but incomplete), `success` check + **Gemt** (sorted last). Tapping a row opens Confirm for that jersey. Dock: `primary` **Gennemgå *n* trøjer** (opens the first unsaved one; Confirm's dock reads **Gem og næste**) and `tertiary` **Gør resten færdig senere** (keeps the draft, returns to Samling). While a parked session exists, Samling shows one **parked row** between the header and the shortcut chips (Paper *Add jersey / Gap 02*): `fill.secondary`, `radius.md`, three overlapping 4:5 thumbs, **3 trøjer mangler** (`heading-sm`), a `caption` line with age and loose photos (**Fra i går · 4 løse fotos**), and a `fill.primary` pill **Fortsæt** that reopens the overview. Same chrome as the overview's inbox row. It disappears when the session is finished or discarded; there is at most one.
4. **Grouping in flight** is the overview filling up, replacing the wait canvas on Confirm: title **Sorterer 16 fotos**, a thin `fill.primary` progress bar, the remaining pile as small thumbs with a count, landed jerseys as real rows and pending ones as `fill.secondary` skeleton rows. The dock is live: **Start med *klub*** and `tertiary` **Sortér selv i stedet**. Confident groups bind as they land; one uncertain group does not hold back the others.
5. **Fotos uden trøje** (the inbox). Full-screen, back chevron, title + **Vælg dem, der hører sammen**. Two-column 4:5 grid, multi-select with a numbered `fill.primary` badge in pick order and a `fill.primary` outline. Optional suggestion row on top when Vision has a guess for one photo (**Ligner bagsiden af *klub*** + pill **Læg til**). Dock: `primary` **Ny trøje af *n* fotos**; below it `secondary` **Læg til en trøje** and a `secondary` **Slet** in `danger`. Replaces tap-one-thumb-to-bind as the bulk path; the Confirm sandbox strip remains for small leftovers. **Læg til en trøje** opens a Sheet `form` (Paper *Add jersey / Gap 03*): title, `caption` with the selected count, then one List row per draft in this session — 4:5 thumb, club (`heading-sm`), season · type · photo count (`mono`), fixed-width trailing slot. Tapping a row binds and closes; there is no confirm button. A draft that Vision suggests carries **Forslag** (`success`) in the trailing slot and sorts first; a draft at 10 photos is `opacity.disabled` with **Fuld** and does not respond. One `tertiary` **Annuller**. **Slet** uses the existing Sheet `confirm`.
6. **Errors keep the photos.** Partial upload failure: the inbox row slot shows **2 fotos blev ikke uploadet** / **De ligger stadig på telefonen** / pill **Prøv igen**, and the rest proceeds. Vision timeout or offline: title **16 fotos er gemt**, `mono` **Vision svarede ikke**, one `body` sentence, the photo pile, dock `primary` **Prøv Vision igen** and `tertiary` **Sortér selv**. Never a dead end, never a lost draft.

**Gaps** (flag, do not invent): camera permission denied; unsupported file type; a duplicate of a jersey already in Samling; whether quota counts photos, jerseys or sessions; the collector-facing name (**Vision** is used here, not locked in `CONTEXT.md`); dark mode for all of the above.

**Purpose**: Fill Photo slots, then land on Confirm and Save. The Samling **capture header button** starts this flow; it is not a tab named Add.

**Composition**:

1. **Chooser** (after the Samling capture button): a Sheet `form` over the current place, title **Tilføj trøje**, not a full-screen place. One short caption under the title, trimmed to the essential: up to three photos become one jersey; four or more land as unbound. Body is a **direct-action** List row group — each row is a leading line icon, a title, a helper sentence, and a trailing `chevron` marking a step forward: **Upload billeder** (system picker: iOS Photos and Files / Android gallery and documents) and **Tag billede** (in-app `CameraView` on repeat; gallery-first remains true for the first session). **Tapping a row is the commit** — it starts that source directly, so there is **no** `Næste` button, no preselect/`check` state, and no “vælg en mulighed” caption. The top-left **Luk** chrome button is **omitted** on this Sheet; a single `tertiary` `width.fill` **Annuller** in the footer cancels instead. Swipe-down and the scrim also dismiss without starting a session. The system picker launches **only after** the Sheet's Modal has fully dismissed (iOS `Modal.onDismiss`) — presenting it over a still-closing Modal makes iOS flash and cancel it and drops the collector on a blank screen. **Loading transition** (Gap 2026-09-06): the Upload billeder branch does **not** open the picker inline over Samling. After the Chooser Modal dismisses it pushes a `(capture)/loading` route (a canvas screen with a centred `ActivityIndicator` and one Danish caption — `Åbner dine billeder …` while the picker opens, then `Forbereder trøjen …` while the session is built), launches the picker from that route only after the native-stack **`transitionEnd`** enter event fires — the canonical "this screen is fully presented and top-most" signal (reduced motion enters with `animation: "none"`, so it uses a double-`requestAnimationFrame` paint tick plus a last-resort timeout backstop instead). It is **not** launched inline on mount and **not** on an `InteractionManager.runAfterInteractions` tick — that clears when JS interaction handles drain, before the native modal presentation completes, so iOS presented the picker over the still-presenting modal and the collector saw the picker *before* the loading screen. Then it **replaces itself with Confirm** on a pick (single same-stack transition) or **dismisses** the `(capture)` modal on cancel. It is a lightweight token-composed surface — not the branded splash plate, not the Vision analysing screen — and Save never waits on it. Tag billede keeps going straight to the camera screen, which already owns its gallery-first/camera transition.

This is the **only** Chooser face. The post-Save “Samme klub” / “Ny trøje” paths land back on Samling and re-present the same Sheet with the club prefilled — they do not route to a place. One host at the app root (above **both** the tabs and the `(capture)` group) owns it, so the Samling capture button and the post-Save re-entry cannot drift and never stack two Sheets deep. A Confirm screen whose session is gone redirects to Samling, not to a Chooser place. Steps 2–4 below run inside the `(capture)` group as a **full-screen modal** (`presentation: "fullScreenModal"`) over the tabs — edge to edge, not an iOS page sheet — so capture / confirm / bulk-bind have **no** tab bar.
2. **System picker**: the OS screen, not an in-app camera roll. iOS may show numbered ordered selection; Android typically does not — bind and Confirm must not assume the collector saw 1, 2, 3. Confirm the pick with **Brug *n* billeder**.
3. **Branch**: three photos or fewer → Confirm and Save for one UserJersey (picker order fills Forside, Bagside, Venstre, Højre when those slots are empty; leftover photos become unlabeled Andet). Four or more → bulk bind first (unbound strip under the viewer + jersey index), then grouping in-flight chrome, then the same Confirm body per active jersey. Do not auto-chunk every ten photos. Per-jersey cap stays 10 after bind; the session itself has no photo cap (a ~100-jersey cellar dump is valid bulk).
4. **Repeat camera**: shoot-first. One `CameraView`, shutter, count `n/10` (`type.caption` / `type.mono`), gallery as text/tertiary escape. **No role overlay** on the viewfinder. Under the shutter, a filmstrip of this session’s shots — small 4:5 thumbs (`radius.md`), no role caption, horizontal scroll if needed, hit target ≥ 44 tall. **Fortsæt** (disabled at 0 photos) lands on Confirm, where strip + lightbox assign roles with the same fill order as the picker. Shutter disables at 10 with helper **Du kan højst have 10 fotos på én trøje.** Persist the draft locally after each shot or pick. Camera does not guess Venstre/Højre and does not prompt for a role after each shutter.

**Unsupported**: System camera one-shot as the repeat primary path. Asking camera + photos + push on first launch. A custom product photo grid as the picker. Groups-of-three or groups-of-ten as the product. Role slots, role chips, or a post-shutter role prompt on `CameraView`. Showing the Tab bar during the capture session itself (steps 2–4 live in the `(capture)` full-screen modal over the tabs; step 1 is the Chooser Sheet sitting over the current place, so the native bar stays behind that scrim). Presenting Confirm as an iOS page sheet (`presentation: "modal"`) so Samling shows behind rounded corners — use `fullScreenModal`. A full-screen place named Add as the Chooser (or a `(tabs)/add` route). A separate `Næste` commit dock or a preselected/`check` row on the Chooser (rows commit directly on tap). Launching the system picker while the Chooser Sheet's Modal is still on screen — it must fully dismiss first, or iOS cancels the picker and drops the collector on a blank screen. A second Chooser face for the post-Save re-entry. `selectionLimit: 10` on the OS picker as a stand-in for the per-jersey cap (the picker is the session dump; the cap is Confirm / bind / shutter).

Flag missing context; do not invent patterns.

### Admin shell

**Purpose**: Operator chrome for scanning master data or user data.

**Composition**: App header (wordmark-black + Search field `admin` with leading icon + Icon buttons pin / notifications / help / waffle + Profile action) + toolbar (underline tabs for Master Data tables + Filters Icon button) + Data table with pagination footer (or Empty state `table`). Pagination footer: `caption` record count on the left, Previous / Next on the right. Waffle opens exactly two tiles, icon above title: **Master Data** (`/stamdata`) and **User Data** (`/collectors`). Master Data tabs: Clubs, Leagues, Players. Filters opens a right Sheet (pressed when catalog filters are on). User Data toolbar chips: Users, Jerseys — Chip language until that place is restyled. Profile action is a 32px circular monogram from operator email + chevron; menu is email + Sign out — not a User avatar primitive and not the product shield. Pin / notifications / help open empty menus this gap. Filters Sheet `form` contains searchable multi-select dropdowns (country; league when the active table is Clubs or Players). Login is a separate centered 400px card (lockup-black + Text field email/password + Button `primary` “Sign in”) — not this shell.

**Unsupported**: “+ New”. Bulk checkboxes. Bottom Tab bar. Split-view detail. Zebra. Danish chrome. Dark canvas. Peek HTML as a pane inside the shell.

Flag missing context; do not invent patterns.

### Admin drill

**Purpose**: Show one row’s evidence and the allowed mutations.

**Composition**: Icon button “Back” + `title` + evidence (KitPhoto or UserJersey photos, not 4:5 collection grid as the page layout) + meta (`type.body` / `type.caption`). User drill: promote/demote as Button `secondary` (disabled with helper text for self or last admin). UserJersey drill: Take-down as Button `destructive`. Both destructive paths open Sheet `confirm` before the mutation. Squad on a **club–season** drill is count + expand, not a global Players table.

**Club drill**: identity/details strip with Mark `lg` (72px) on the **left** as the crest — no invented crest asset, `object-fit: contain` inside the slot. The strip is a `summary-panel` with `space.inset.lg` padding. Facts sit to the right in two `type.caption` (13px) rows of four columns: **Current league** (latest season’s league), Country, Kind on the first row; Founded, Stadium, Capacity, Website on the second (Website may span two columns). Valid from / Valid to / Successor only when set, on that second row. Below: Chip `single-select` pills **Players** | **Jerseys** | **Honours** (full rounded sides, selected = `fill.primary` + `content.inverse`; tab/tablist a11y). A native labelled Season `<select>` aligns to the **right** of that chip row on Players and Jerseys only — Honours is not season-scoped. A 44×44 pill Icon button (sync, `fill.secondary`, not white-on-canvas) sits in the same row as that select on Players and Jerseys so the row does not hop (accessible name **Fetch kits**; busy/spin while listing ingest runs). Honours has neither Season nor Fetch. Empty **No jerseys** uses labelled Button `primary` **Fetch kits** under the body (one primary in that region; **Fetching…** while busy). Success and failure use Banner (`success` / `danger`) and then reload the club-season drill. Not “+ New”. Not a search field — the club is already selected. The Data table under Players lists that club’s squad for the selected season, grouped **Goalkeepers → Defenders → Midfielders → Attackers** (then Other), sorted by squad number inside each group; columns #, Name, Position. Jerseys list kits for the selected season. Honours lists titles (Mark, Season, Title); the Mark is the stored trophy or competition badge when `catalog_mark` exists, otherwise the letter monogram. Keep `<thead>` on loading and empty. Loading body is eight 48px rows of flat `fill.secondary` placeholders (opacity pulse on existing tokens, not a skeleton wash); facts/rows fade in together when the season JSON lands. `prefers-reduced-motion` keeps the placeholders still. Jersey thumbs prefetch and reuse the authenticated blob cache. Repeating a season is instant from the club–season cache. Jersey rows open kit drill. Squad player rows do not navigate (player drill is the Master Data Players table). Honour rows do not navigate.

**Kit drill**: Two columns (`repeat(auto-fit, minmax(20rem, 1fr))`): left is identity then facts; right is photos. Identity row: Back (to the club when `clubId` is set) + Mark `lg` crest + linked club name (`title`) with `type · season` (`mono`, `content.secondary`) under it — season is not a link. Then a two-column fact grid with `caption` labels **above** values (`label` 600): Team (link to club drill), Season, Type, Design, Colors (16px `radius.xs` swatches from kit hex, then names), Brand, Sponsor, Competition, Release date, and Description full-width when present. Right: first archive KitPhoto as a large flat (`object-fit: contain`, full column width, max-height 480px); remaining photos as 72px thumbs (same size as Mark `lg`) that select the large image (`aria-pressed`). Loading: keep the two-column geometry with flat `fill.secondary` placeholders (opacity pulse on existing tokens, not a skeleton wash); facts fade in together when the drill JSON lands; photos fade in when bytes arrive. `prefers-reduced-motion` keeps the placeholders still. Not a 4:5 collection grid. Not a horizontal equal-size strip. Not ratings. Not hot-linked CDN URLs. **Supersedes** the strip-then-`summary-panel` kit drill layout and the side-by-side label/value fact list.

**Unsupported**: Editing CatalogLabel or Kit identity. Setting `rights: public`. Bulk take-down. Demoting self or the last admin. Showing KitPhoto on a collector-facing surface from this page. Left sidebar. “+ New”. Invented crest artwork. Underline Top tabs or waffle tiles for Players | Jerseys | Honours. A hopping text Button `secondary` **Fetch kits** beside Season. Using the mobile Select field (facet picker) as the season control — club drill uses a native labelled `<select>`. Hot-linking Transfermarkt mark URLs.

Flag missing context; do not invent patterns.

## Design–code alignment

Status: `thin` — `apps/admin` is not scaffolded; mobile/web mappings may still be thin. Mapping is “flag until named”, not a license to invent APIs.

| Decision | Surface | Code name | Notes / exceptions |
| --- | --- | --- | --- |
| Color / type / space tokens | mobile | *unmapped* | Expo: load Archivo + IBM Plex Sans + IBM Plex Mono; sizes in Typography. Flag host file until named |
| Color / type / space tokens | web | *unmapped* | CSS variables on Astro; same families |
| Color / type / space tokens | admin | *unmapped* | Vite + React; light aliases only; same families — flag until named |
| Button … Banner | mobile | *unmapped* | One component per inventory name |
| Data table, Top tabs | admin | *unmapped* | Do not reuse Tab bar or Jersey tile |
| Jersey tile | web | *unmapped* | Same 4:5 crop and caption rules |
| Identity wash | mobile, web | *unmapped* | Gradient; never on `KitPhoto` or jersey photo |
| Tab bar | mobile | `app/(tabs)/_layout.tsx` | `NativeTabs` (native system Liquid Glass); five labelled tabs Samling · Indbakke · Søg (center) · Ønsker · Profil; Indbakke `NativeTabs.Trigger.Badge` = `unreadCount`; capture is the Samling header button (`src/components/collection-header.tsx`) → capture Chooser Sheet (`src/components/capture-source-sheet.tsx`); bar stays on detail drills (native default); capture flow in the `(capture)` full-screen modal (`app/_layout.tsx` `presentation: "fullScreenModal"`). Ratchet: `scripts/check-mobile-tab-bar.mjs` |
| Thread row … Message composer | mobile | *unmapped* | Inbox gap primitives; throwaway `src/prototype-inbox/` is not the host API |
| Switch, Avatar | mobile | *unmapped* | Profil gap primitives; throwaway `src/prototype-profile/` is not the host API |
| Photo slot | mobile | `src/components/photo-slot.tsx` | `confirm-strip` only this gap; `camera-overlay` superseded |
| Photo lightbox | mobile | `src/components/photo-lightbox.tsx` | Confirm photo-role gap; Skift rolle is five chips + Andet Beskrivelse; opened from a filled `confirm-strip` Photo slot |
| Catalog picker modal | mobile | `src/components/catalog-picker-modal.tsx` | Full-screen club / season / player picker (Luk X + Search + List row). Club/season/player overlays wrap it. Rows come from live Nest `/v1/catalog/*` stamdata; historical `seedDevCatalog` fixture IDs are omitted so they do not duplicate scraped clubs |
| Catalog peek | api | `GET /v1/catalog/peek` | Not in this system |
| OG canvas | web | *unmapped* | 1200×630; letterbox 4:5; wash top strip only |
| KitPhoto render | admin | *unmapped* | 32px table thumb + drill; never Expo/Astro/OG |
| Logo files | admin | `public/assets/kitcollective-*.svg` | Wordmark-black in header (`BrandLogo`); lockup-black on login; favicon. White variants not used (light only). |
| Logo files | mobile | `assets/brand/kitcollective-*.svg` | Brand kit v2.0 (2026-11-30). Icon and splash wired in `app.json` from PNG renders; not yet seen on a device. |
| Logo files | web | *no host* | `apps/web` does not exist this gap. OG placement is locked; do not invent a web app to hold the files. |

**Behavior parity**: Save, gallery-first vs camera-repeat, and “no archive renders” on collector surfaces are product rules (`CONTEXT.md` + this file), not platform exceptions. Admin may render KitPhoto. Staff access, Take-down, and English chrome are product rules, not visual exceptions.

**Collection chrome source**: The 3a artifact (`.scratch/collection-main-screen/claude-design/KitCollective-samling-og-genveje-3a.html`) is the visual reference for Samling chrome **except** Genveje is a **Sheet**, not a full-screen place. Brand book v1.0 is type + logo construction only. Tilføj trøje hi-fi (`.scratch/jersey-upload/claude-design/`) is capture-spine evidence (chooser, OS picker, bind, Gemt). **Confirm body is this file** — do not copy Stamdata | Detaljer tabs, star condition, or a “Mere” type chip from that artifact. Indbakke hi-fi (`.scratch/inbox/claude-design/KitCollective-indbakke.html`, frames 4a–4i) is the visual reference for inbox chrome; wireframe PNGs in that folder are IA only. Own Profil hi-fi (`.scratch/profile-settings/claude-design/KitCollective-profil.html`, frames 5a–5o) is the visual reference for own-collector Profil chrome; wireframe PNGs in that folder are IA only. `apps/mobile/src/prototype/`, `apps/mobile/src/prototype-inbox/`, and `apps/mobile/src/prototype-profile/` are throwaway evidence of feel — not a host contract and not copy-paste UI.

**Supported exceptions**: System photo picker, system share sheet, OS keyboard. Fonts: brand webfonts first; system-ui fallback if load fails. Native sheet chrome if colors and radius still match. Admin 32×32 icon actions (named). Admin light-only. Genveje manager uses platform Sheet; facet picker may be a full-screen overlay.

Flag missing context; do not invent APIs or behavior.

## Using this file

1. Read Goals, Principles, and Scope before any screen.
2. Choose existing tokens and components. Compose patterns only as documented.
3. If the screen needs a decision this file does not contain: **flag it**. Do not fill the gap with taste.
4. Platform exceptions live in Design–code alignment, not as one-off values in a component.
5. Root `DESIGN.md` is the token snapshot (Google Labs format). Do not treat it as a second set of product rules.

Flag missing context; do not invent values, tokens, variants, or rules.

## Deferred

| Area | Why now | Revisit when |
| --- | --- | --- |
| Design–code host names | `apps/admin` is not scaffolded; mobile/web mappings may still be thin | First slice on that surface maps tokens here |
| Admin dark mode | Light-only this gap | A later Gap pass if operators need it |
| Scoped staff-role chrome | Binary `role=admin` only | When permissions exist |
| Catalog-create / “+ New” | Seed remains the stamdata writer | A later admin mutation feature |
| KC mark on Profil header | Not chosen this gap | A later collector-chrome pass |
| Wash variants 2–3 | No named job | A taxonomy (e.g. kit type) needs distinction |
| Crest / badge / portrait files | Rights and assets missing | Stamdata has approved marks |
| Adopt / Evolve roadmap areas | First lock | A later Gap pass |
| Expo Web as first-class | Degraded by stack lock | If Expo Web ships as a real surface — 4i layout already exists |
| Ønske place **content** and **placement** | Slot 4 is Indbakke; list/row UI not locked; no Profil-vs-Søg home | Wishlist feature slice |
| Other-collector Profil beyond Detaljer stub | Handle + count + city only | A later other-collector slice |
| Collector gender field | Excluded this gap; nothing in the product uses it | If a slice needs gender as data |
| Daily-limit and birthday picker chrome | Values/rows locked; calendar/stepper not drawn | Account / push feature slice |
| Empty Favoritter action | Honest empty body locked; CTA not drawn | If Favoritter can be zero at ship |
| Android Message composer chrome | One iOS-adjacent contract; OS keyboard is the exception | If Android send/attach must diverge |
| Tab-badge overflow (99+) | Integer count locked; cap not chosen | If unread can exceed two digits |
| Sticky last-used size on Confirm | Wrong-default risk; no telemetry | After cellar sessions show the same collector reuses size |
| Nameset / patch / player-print controls | Optional Spiller on Data is session-local; nameset/patch UI is not | Nameset / patch feature slice |
| UserJersey detail Andet caption chrome | Detail is the immersive pager, not the Confirm strip; Danish role / Beskrivelse **strings** are reused, but pager caption layout is not drawn this gap | A later own-detail slice that shows per-photo captions |
