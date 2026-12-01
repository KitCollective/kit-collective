# Admin 2.0 design direction

Proposal, 2026-12-01. Input to `/to-design`. `docs/design-system.md` stays the authority until Nicklas locks a change there; every place this proposal departs from the current admin lock is listed under "Departures". The prototype is `admin-2-0-hifi.html` in this folder (example data, photos in `img/`).

## Taste

One sentence: **a white sheet where the collector's photo, the person's face and the number do the talking, and the chrome stays out of the way.**

What was looked at (Mobbin, web):

- Uber first. Mobbin has no Uber operator dashboard, only the rider web app. What carries over is the material: white canvas, black ink, pill chips for filters, one grey fill, rounded photo blocks, large plain headings and a lot of air. That is already the Base family this admin is built on.
- [Stripe customer page](https://mobbin.com/screens/1a4aa88b-e0be-49b2-a87f-1264e0b5e786): a main column of hairline sections and a right rail of label-over-value details. Taken for the collector and report pages.
- [Stripe billing overview](https://mobbin.com/screens/3f9d51f3-22e4-414e-b277-2727a8f7efea): four charts divided by hairlines, a headline figure above each, no card boxes. Taken for Overview.
- [Squarespace products](https://mobbin.com/screens/28e19460-61f4-4058-a8e4-4310c0216def): a table with real product photos, generous rows, no zebra, quiet status pills. Taken for the data table.
- [Reddit mod queue](https://mobbin.com/screens/14b41132-545c-4de3-94bf-dd58460ef7c3) and [Circle moderation](https://mobbin.com/screens/d695963e-5465-44f1-8a86-171fd1f7c121): a queue split by state, content first. Taken for Reports.
- [Vanta overview](https://mobbin.com/screens/7c8926ed-5d43-49d9-9175-572ee1708c01): what needs attention sits above the charts. Taken for Overview.
- [Gumloop](https://mobbin.com/screens/a0c0e7b0-88bb-4a89-904a-d88ee892a8dd) and [Unify](https://mobbin.com/screens/b582675c-92ec-417a-ae38-969fe3400d82): an assistant that lists what it did and stops to ask before it acts. Taken for the Assistant.

## Principles

1. **Evidence before chrome.** A jersey row shows the collector's photo, a person shows an avatar, a club shows its mark. A decision page puts the photo large. Nothing decorative competes with it.
2. **One place, one click.** Every place is named in the left rail. No menu hides a place. The count on Reports is the only number in the rail.
3. **Colour means state.** Ink, white and one grey carry everything. Red, amber and green appear only on a status or a destructive action, always with a word.
4. **Lines, not boxes.** Sections are separated by a hairline and space. A border-and-radius box is used only for a thing that is one object: a photo, the attention list, an approval.
5. **Every action explains itself and leaves a trace.** A mutation opens a sheet that says what happens and to whom, asks for a reason, and ends in a toast that links to the audit log. A control Staff may not use is disabled with the reason beside it.
6. **Reversible first.** Where two actions exist, the reversible one is the plain button and the permanent one is red.
7. **Motion is feedback.** Buttons press (scale 0.97, 140 ms). Sheets and the assistant slide in (260 ms, drawer curve); the toast rises. The command palette and anything keyboard-driven does not animate. Nothing animates on hover except colour. Reduced motion keeps opacity only.
8. **Charts answer one question each.** One measure per chart, one axis, ink as the only data colour, a headline figure and a change against the period before, hover for the exact value, and the same numbers as a table.

## Structure

Left rail (232 px): the Skjoldet lockup (shield and wordmark, brand kit v2.0), then Overview · Moderation (Reports, Conversations) · Collectors (Collectors, Jerseys, Entitlements, Offer, Waitlist) · Catalog (Clubs and teams, Competitions, Players, Kits, Brands and sponsors, Vision Matcher, Ingest, Mappings) · System (Security, Delivery, Audit log, Webhooks, Settings, Staff). Signed-in Staff at the bottom.
Top bar: Find (⌘K, across collectors, jerseys, reports and places) and Assistant.
Below 900 px the rail becomes a drawer.

## Components

Each one has a single job. Where two could do the job, the table says which wins.

| Component | Use it for | Rules |
| --- | --- | --- |
| Button, primary | The one action a page or sheet exists for | Ink fill. At most one per region. Shows `⌘↵` in a sheet |
| Button, secondary | Every other action | White, hairline border. Destructive ones use red text; a red fill only on the confirm button of a destructive sheet |
| Button, ghost | Low-weight actions beside content (Dismiss, Clear all) | No border until hover |
| Button, loading | An action that takes time (export, send test, replay) | Label is replaced by a spinner at the same width; the button cannot be pressed twice |
| Icon button | A tool whose meaning is conventional (columns, density, row menu, close) | Always an accessible name and a tooltip after 450 ms |
| Menu | Three or more actions on one thing, or actions too dangerous to sit in the open | Opens from its trigger corner (160 ms), arrow keys move, Esc returns focus to the trigger. Destructive items last, below a divider, in red. An unavailable item stays visible, disabled, with the reason as a hint |
| Select | One choice from a closed list inside a form | Same popover as Menu, as wide as the field, radio marks. Native select is not used |
| Segmented control | Switching between two to four views of the same list (All, On a plan, Suspended; 7, 30, 90 days) | Counts inside. The thumb slides (220 ms). Not for filters that combine |
| Switch | A setting that is on or off and takes effect at once | Always confirmed in a sheet when turning something off |
| Text field | Free input | Hairline border; focus is an ink border with a soft 3 px ring. Error turns the border red and puts the message under the form, and focus moves to the field |
| Search field | Finding rows in one table | Leading icon, `/` hint, clear button once there is text, matches highlighted in the rows. Esc clears |
| Filter token | Showing an active filter | Field name, chosen values, remove. Clicking the values reopens the list |
| Quick reasons | The reason field of a moderation action | Three common reasons as one-tap chips above the text area; the text stays editable |
| Tooltip | Naming an icon button | Never carries information that is not also in the accessible name |
| Toast | Confirming a finished action | One at a time, bottom centre, five seconds, links to the audit log |
| Keyboard | Everywhere | `⌘K` find, `/` search this table, `↑ ↓` between rows, `↵` open, `esc` close, `?` list |

## Data table

**Purpose.** Scan, search, filter and sort rows; open one.

**Anatomy**

- View switch above (segmented, with counts) when the list has named views.
- Toolbar: search field, Filter button, one token per active filter, Clear all when there are two or more; on the right, Columns and row density.
- Search matches across the row's text and highlights the match. Filters are per column, multi-select, with the row count beside each value; values within one filter are OR, filters are AND. Search, filters and the view switch combine.
- Header: 40 px, 12.5 px medium, secondary ink, sticky. A sortable header is a button; click cycles ascending, descending, unsorted. The sorted column is primary ink with its arrow; other sortable columns show a faint arrow on hover.
- Row: 56 px (46 px compact), hairline divider, no zebra. Hover fill on pointer devices only. The whole row opens the page; Enter or Space does the same; arrow keys move between rows. A trailing menu holds the row's actions.
- Columns can be hidden, except the identity column. Hiding the sorted column clears the sort.
- Footer: "1–8 of 23 · filtered from 40" on the left, Previous and Next on the right. Server paging; 8 to 25 rows per page. Any change to search, filter or sort returns to page one.

**Cell types**

| Type | Rule |
| --- | --- |
| Identity, person | 32 px round avatar (photo, else initials on a tint derived from the handle; Staff are black), handle over e-mail |
| Identity, jersey | 36 × 48 photo (3:4, radius 6), club over `season · type` in mono. Empty grey slot when there is no photo |
| Identity, club or team | 32 px square mark (stored crest when one exists, else initials), name over country |
| Status | Pill with a word. Neutral grey by default; red, amber or green only when the state needs attention or confirms success |
| Number | Right-aligned, mono, tabular |
| Date and id | Mono, ISO date or the id as written |
| Ratio | 6 px bar plus the figure in mono |
| Row action | A trailing menu for the row's actions. One visible small button only when a single safe action dominates (Pause, Resolve, Send test) |

**States.** Rest, hover, focus (2 px ink outline inside the row), sorted, filtered. Loading keeps the header and shows rows at reduced opacity; no shimmer. Empty says what is absent and what makes a row appear. No-match says the term and offers Clear search. Error is a line in the table body with Retry.

**Not in this table.** Bulk select, inline editing, column reordering or resizing, saved custom views, zebra.

## Other views

- **Queue (Reports).** Tabs by state with counts. Each item: the reported photo, what the reporter wrote in one line, who it is about, how long it has been open. One click opens the decision page.
- **Decision page (report).** Header with id, state and the decisions, reversible first. Main column: the reporter's words, the photo large with a thumbnail strip, the conversation behind an explicit, audited open. Right rail: the reported collector, the report's facts, earlier reports.
- **Record page (collector).** 56 px avatar, handle, e-mail, state; actions on the right. Main column: their jerseys as 3:4 photo cards with Hide and Take down, then Staff actions as a timeline. Right rail: details and data requests.
- **Overview.** Three bands, each answering one question. *What needs me?* A row of signal tiles: status icon, number, two-word label; the sentence lives in the tooltip and the whole tile opens the place. The row is replaced by "Nothing needs you right now" when empty. *How is it going?* Four measures as tabs (icon, label, figure, trend chip against the period before); the chosen one fills a single wide chart, with a table toggle. One chart at a time, not four small ones. *Where is the catalog thin, and what did Staff just do?* Five teams with the lowest image coverage, and the four latest Staff actions.
- **Vision Matcher.** Two tabs. Saves: a ranked bar of why suggestions miss, then one row per save with the jersey as saved, what was suggested (wrong fields struck through in red), fields right out of three, and the outcome in plain words (Accepted, Unknown name, Not in catalog, Wrong guess, No suggestion). Proposals: what would fix a repeated miss, how many saves it was seen in, Apply and Dismiss only while it is open.
- **Security.** Two tabs. Sign-ins: who, event, method, device and a masked address. Detections: what looked wrong, who, severity, state; an open one offers Revoke sessions and Mark reviewed with a reason.
- **Offer.** The same rows as Settings: the two store products and the trial. Every change shows now and after and asks for a reason. The rail shows how many collectors are on the offer and whether the store is connected.
- **Conversations.** A table of who is talking about which jersey, the latest bid and whether it was reported. It shows no message text. The page for one conversation shows the two collectors, the jersey and the bids. Only a reported conversation offers "Open messages", which asks for a reason and writes the read to the audit log.
- **Brands and sponsors.** A table with a view switch for Brand and Sponsor, kits and teams counted. The page lists the kits that carry it and its names; brand and sponsor on a kit page link here.
- **Mappings.** Source values and what they mean, with views for Unmapped, Mapped, Dropped and All, sorted by how many source pages carry the value. Map opens a sheet with the allowed meanings for that kind. Saving closes the ingest issues that waited on the value and, for a brand or sponsor, adds the source spelling as an alias.
- **Login.** A 400 px card on the grey fill: lockup, "Sign in to Admin", e-mail, password with "Forgot it?", Sign in, then Google and Facebook. One message above the fields for an error; an account without Staff access is told so. Reset is the same card with one field and an answer that does not reveal whether the address exists.
- **Catalog lists.** Clubs and teams, Competitions, Players and Kits are data tables with the identity cell of their kind (mark, mark, initials, kit image). Kits has a view switch for missing images.
- **Catalog pages.** Club or team: mark, name, Ingest and Add alias; tabs for Kits, Squad and Names; rail with details and coverage. Kit: image large with a strip, or a dashed "No image yet" slot with Fetch image; rail with team, season, type, brand, sponsor, colour swatches, competitions, image rights and source; below, the collectors who own it and the other kits that season. Competition: tabs for Teams and Kits. Player: teams and numbers by season. Every team, kit, competition and player name is a link to its page, and Back returns the way you came.
- **Settings.** Rows, not a table: name, one sentence of consequence, who changed it last; on the right a switch, a value with Change, or a connection state. Groups: Catalog, Collectors, Set in code (read only), Connections.
- **Timeline.** Staff avatar, "who did what to what", before → after and the reason, time on the right.
- **Sheet.** Right side, 440 px. Title as a question, one paragraph of consequence, now and after when a value changes, the field, the reason, then the confirm button named after the action.
- **Assistant.** Right panel built on AI SDK UI `useChat`. Drawn states: submitted (thinking, Stop), streaming (text arrives, Stop), ready, error (Retry), stopped. A tool call shows as one line while it runs and as a small component when it returns (generative UI: report list, collector list, audit rows, each row opening the real page). A tool that changes anything is an approval card with Approve and Deny (`approval-requested` → `output-available` or `output-denied`); approving runs the same server mutation as the button, under the Staff member's name, marked "via Assistant" in the audit log. The transport must be a UI message stream, so Nest needs an endpoint that returns one; the docs do not cover Nest, so that is to be proven in a spike.

## Departures from the current admin lock

Each needs a decision in `/to-design` before build.

1. A left rail replaces the two-tile waffle. The lock lists "left sidebar" as unsupported.
2. No zebra rows; hairlines only. The lock specifies Base zebra.
3. Row height 56 px with a 36 × 48 photo. The lock says 48 px rows and a 32 px square thumb.
4. Body text 14 px. The lock uses 16 px body in admin.
5. Search moves from the header into ⌘K (global) and a table-scoped filter.
6. New primitives: status pill with tints, switch row, toast, timeline, chart, command palette, assistant panel, approval card.
7. Photo cards (3:4) on the collector page. The lock refuses a 4:5 grid as the admin home; this is a record page, not the home.
8. Create actions exist: Add endpoint, ingest a club, Add alias, Fetch image.
10. The rail carries the lockup. The lock puts the wordmark alone in the admin header and keeps the lockup for login.
11. Ink is the brand `#1B1C1F`, not pure black.
12. Conversations: Staff may open the messages of a reported Conversation only (decided 2026-12-01). The prototype still shows "Open messages" on every Conversation.
9. Charts on Overview. The first Admin spec refused a chart dashboard; Nicklas asked for charts on 2026-12-01.

## Open points

- The prototype files (`admin-2-0-hifi.html`, `img/`) are not committed: the photos' origin is unknown.
- The prototype shows a UserJersey on every report; today a report names a Collector and at most a Conversation (spec story 33a).
- The jersey photos in `img/` come from the Vision QA test set. Their origin is not recorded, so the prototype should stay private.
- The kit pages reuse the same test photos as catalog images, so a collector's photo and the catalog image look identical here. In the product they are different files with different rights.
- Player portraits are not in the repo either; players show initials.
- Club and national-team crests are not in the repo (they live in the object store), so the prototype shows the initials fallback. In the product the mark slot renders the stored crest.
- The assistant is scripted in the prototype. No model is called.
