# Admin operations

Draft. Written 2026-12-01 from a read-only review of Admin SPA and `/v1/admin` on `development` at `a7750a74`, re-checked against `78616ca0`. The ten open decisions were answered by Nicklas on 2026-12-01 ("Decisions" below). Tickets are local files in `issues/`; nothing is in Linear. Builds on `.scratch/kitcollective-admin/spec.md`, which stays the record of the first Admin increment.

Domain nouns: `CONTEXT.md`. Visual lock: `docs/design-system.md` (Admin shell, Admin drill, Data table, Sheet). Decisions in the area: ADR-0018 (Staff access is `User.role`), ADR-0019 (English chrome), ADR-0030 (Comp is not Staff access), ADR-0035 (Auth ops in Admin), ADR-0036 (revocable Bearer), ADR-0039 (Staff revokes sessions), ADR-0046 (Vision improve), ADR-0072 (FKA master-data ingest queue).

## Problem Statement

Admin SPA lets Nicklas look at master data and Collectors and do a few support actions: Take-down, Comp, revoke Auth sessions, grant Staff access, edit the Offer, apply a Vision improve. It is a viewing and support tool, not yet the place the product is run from.

- A Collector can report and block another Collector in the app, and the report is stored, but no Staff surface reads it. Nobody sees a report.
- A Staff action leaves no record of who did what, when, or what the value was before.
- The only action against a Collector's content is Take-down, which is permanent. Staff cannot stop a Collector from signing in, and cannot remove a Collector.
- The FKA master-data ingest is controlled only through a signed API. Jobs, failures and the credit budget are not visible in Admin.
- Waitlist signups, Entitlements across Collectors, mail and push delivery, and basic product numbers have no Staff view.
- Every Staff account can do everything, including minting other Staff and changing the live Offer.
- The surface has defects that grow with data and with a second Staff member (listed under Milestone 1).

## Solution

Eleven increments on the existing Admin SPA and `/v1/admin`. First make what exists correct. Then record every Staff action. Then give Staff a moderation queue with a reversible action beside Take-down. Then bring the ingest, the Waitlist, Entitlements and delivery into Admin. Then split Staff access into scoped roles. Then give the whole surface one shell, one data table and one set of components (Admin 2.0), move the pages that exist today into it, and open the catalog as browsable pages. An assistant comes last, behind a spike. Master-data editing waits on a decision.

The design is drawn: `admin-2-0-hifi.html` (prototype, example data) and `design-direction.md` (principles, components, data table, every view type) in this folder. Both are proposals until `/to-design` locks them in `docs/design-system.md`.

No new app, no new login, no second identity store. Admin SPA stays English, light only, one row at a time.

## User Stories

### Milestone 1: Admin is correct

1. As Staff, I want a Comp grant to refuse a Collector who has a live `iap_apple` or `iap_google` Entitlement, so that support cannot overwrite a paid plan.
2. As Staff, I want a Comp grant to refuse an expires date in the past, so that a typo does not remove access.
3. As Staff, I want demoting the last Staff account to fail even when two demotes run at the same moment, so that the product never has zero Staff access.
4. As Staff, I want a failed Take-down to leave both the rows and the photo bytes in place, so that a UserJersey never points at deleted bytes.
5. As a Collector whose pending Bid was on a taken-down UserJersey, I want the same decline notice as when the owner deletes it, so that a Take-down is not a silent miss for me.
6. As Staff, I want the Collectors, jerseys and Auth events tables to load a page at a time, so that they keep working as the tables grow.
7. As Staff, I want every Data table that shows a total to let me reach every row, so that Vision labels do not stop at the first 50.
8. As Staff, I want the list contract to accept only filters the server applies, so that `kitType`, `hasPhoto` and a `seasonId` that only clubs honour are not silently ignored. (Admin SPA sends none of them today.)
9. As Staff, I want a club or league list to page in the database, so that a search does not load the whole catalog.
10. As Staff, I want a UserJersey with a missing club label to show as a row with an empty label, so that one data gap does not turn the whole list into "not found".
11. As Staff, I want an expired or revoked Auth session to return me to the login card with a Banner, so that I do not read raw error text on every page.
12. As Staff, I want Sign out to revoke my Auth session on the server, so that the Bearer is dead when I leave.
13. As Staff, I want Sign out to clear cached images and club-season data, so that the next person on the machine sees nothing of mine.
14. As Staff, I want search to wait until I stop typing and to drop a stale answer, so that the table shows the result of what I last typed.
15. As Staff, I want search to belong to one table, so that a Master Data search does not silently filter User Data.
16. As Staff, I want a table that cannot be searched to have no search field, so that I do not type into a box that does nothing.
17. As Staff, I want the tab, page, search and filters in the URL, so that back and refresh return me to the same view.
18. As Staff, I want a drill to show a loading state, not "No jerseys", while it loads, so that I do not act on an empty state that is not true.
19. As Staff, I want an error Banner to show the message, not the raw response, so that I can tell what went wrong.
20. As Staff, I want saving the Offer to ask for confirmation showing the old and new values and to confirm success, so that live IAP product ids do not change on one click.
21. As Staff, I want Apply and Dismiss on a Vision improve to refuse a proposal that is no longer open, so that a dismissed row cannot leave its alias behind.
22. As Staff, I want Fetch kits to start a job and show its progress, so that a fifteen-minute fetch does not hold a request open and the API's timeout can return to normal.
23. As Staff, I want reading Auth security not to write, so that opening a page does not change data.
24. As Nicklas, I want Admin SPA to fail its build when the API base URL is missing, so that a production build cannot point at a local address.
25. (Moved to Milestone 9: the design lock places these buttons.) As Nicklas, I want the Pin, Notifications and Help buttons removed until they do something, so that the header has no dead controls.

### Milestone 2: Staff audit log

26. As Nicklas, I want every Staff mutation recorded with actor, action, target, time, and the value before and after, so that I can answer "who did this".
27. As Nicklas, I want a Take-down to require a reason and to record it, so that a removal is explained.
28. As Nicklas, I want the record written in the same transaction as the change wherever the change is a database write, so that there is no change without a record and no record without a change.
29. As Staff, I want an Audit table in Admin, newest first, filterable by actor, action and target, so that I can read the trail without SQL.
30. As Staff, I want the Collector drill to show the Staff actions taken on that Collector, so that support history is on the page where I act.
31. As Nicklas, I want audit records to be append-only from the API, so that Staff cannot edit the trail.
32. As Nicklas, I want a Staff revoke of a Collector's sessions to appear in that Collector's Auth events as a staff action, so that the Collector's own history is honest.

### Milestone 3: Moderation

33. As Staff, I want a Reports table of every report a Collector has filed, newest first, with reporter, reported Collector, reason, the UserJersey when the report was filed from one, and whether it came from a Conversation, so that reports are seen.
33a. As a Collector who reports from a foreign UserJersey detail, I want the report to name that UserJersey, so that Staff looks at the right copy. (Today a report names a Collector and at most a Conversation.)
34. As Staff, I want a report to be open, actioned or dismissed, with who closed it and a note, so that the queue shows what is left.
35. As Staff, I want the count of open reports in the Admin shell, so that I notice a new one.
36. As Staff, I want a report drill that shows the reported Collector's public profile facts, their non-private UserJerseys, and earlier reports about them, so that the decision is informed.
37. As Staff, I want to read the Conversation a report was filed from, and only that one, so that I can judge it without reading private messages in general.
38. As Nicklas, I want every Staff read of a Conversation recorded in the audit log, so that the privacy trade-off is visible.
39. As Staff, I want to hide one UserJersey from every other Collector without deleting it, and to restore it, so that there is a reversible step before Take-down.
40. As a Collector whose UserJersey was hidden by Staff, I want to still see it in my own Collection with a notice, so that I know what happened.
41. As Staff, I want to suspend a Collector, with a reason, so that they cannot sign in, and their profile and UserJerseys are not shown to others.
42. As Staff, I want suspending a Collector to revoke their Auth sessions and stop their mail and push, so that the suspension takes effect at once.
43. As Staff, I want to lift a suspension, so that a mistake can be undone.
44. As a suspended Collector, I want sign-in to tell me the account is suspended and how to reach support, so that I am not left with a generic error.
45. As Staff, I want to delete a Collector on request, with the same effect as the Collector deleting themselves in the app, so that a support request can be met.
46. As Staff, I want to export a Collector's data for them, with the same content as the Collector's own export, so that a data request can be met.
47. As Staff, I want suspending or deleting myself, or the last Staff account, to fail, so that the Staff access guards hold here too.
48. As Nicklas, I want a mail when a report is filed, so that a report is handled within a day without anyone watching the table.

48a. As Staff, I want a Conversations table that shows who is talking, about which UserJersey, the latest Bid and whether it was reported, without any message text, so that I can find a Conversation without reading it.
48b. As Staff, I want a Conversation page with the two Collectors, the UserJersey and the Bids, and the messages closed, so that the default is not to read.
48c. As Nicklas, I want the messages of a Conversation to be openable only when the Conversation was reported, with a reason and an audit record, so that Staff never reads a private Conversation nobody asked about.

### Milestone 4: Ingest in Admin

49. As Staff, I want an Ingest page listing jobs with status, items by state, credits used and the credit cap, so that I can see what the ingest is doing.
50. As Staff, I want to start a job for a club or a scope from Admin, so that I do not need a signed request from a terminal.
51. As Staff, I want to pause, resume, cancel and retry a job, so that a run can be controlled.
52. As Staff, I want the list of ingest issues with their reason and page, and to resolve one, so that quarantined pages are worked through.
53. As Staff, I want the remaining budget on the page, so that I know before starting a job.
54. As Staff, I want master-data coverage per club (kits found, kits ingested, kits with images), so that I know where the catalog is thin.
55. As Nicklas, I want the signed machine API to keep working unchanged, so that agents and scripts are not broken by the page.

55a. As Staff, I want a Mappings page listing every source value and what it means, with views for Unmapped, Mapped and Dropped, sorted by how many source pages carry it, so that I map the most common value first.
55b. As Staff, I want mapping a value to offer only the meanings allowed for its kind (a competition, a brand, a sponsor, a Kit type, or dropped), so that a value cannot be mapped to the wrong kind of thing.
55c. As Staff, I want saving a mapping to close the ingest issues waiting on that value and parse those pages again, so that one decision clears every page it blocked.
55d. As Staff, I want a source spelling mapped to a brand or sponsor to become an alias of it, so that the mapping is visible on the record.

### Milestone 5: Operations views

56. As an owner, I want a Waitlist table with e-mail, source and date, and a CSV export that is written to the audit log, so that I can tell people the app is out.
57. As Nicklas, I want the Waitlist view to add no marketing use, so that the list stays what the signup promised.
58. As Staff, I want an Entitlements table with source, expires and state (live, trial, lapsed), filterable by source, so that I can see who is on what.
59. As Staff, I want to end a Comp before its date, so that a demo account can be closed.
60. As Staff, I want a Collector's mail and push history on their drill (kind, time, delivered or failed), so that "I never got the mail" can be answered.
61. As Staff, I want a list of failed mail and push across Collectors, so that a delivery problem is noticed.
62. As Staff, I want an Overview page that first shows what needs me (open reports, ingest issues, failed deliveries, security detections, ingest budget), each as a number that opens its place, so that the state of the product is one page.
63. As Staff, I want four measures on Overview (new Collectors, saved UserJerseys, Vision eval hit rate, Collectors on a plan), each with its change against the period before, over 7, 30 or 90 days, so that I see direction and not only a count.
63a. As Staff, I want to pick one measure and see it as one chart, with the exact value on hover and the same numbers as a table, so that the chart can be read and checked.
63b. As Staff, I want Overview to list the teams with the thinnest image coverage and the latest Staff actions, so that the next piece of catalog work and the last change are in view.
63c. As Nicklas, I want one chart at a time, one measure per chart, and no decorative mini-charts, so that agents do not invent a dashboard of tiles.

### Milestone 6: Staff roles

64. As Nicklas, I want a support role that can read everything the owner can except the Waitlist, and do Comp, session revoke, moderation, Hide and Take-down, so that a helper can do support.
65. As Nicklas, I want only an owner role to grant Staff access, edit the Offer, start ingest jobs and delete a Collector, so that the dangerous levers are few.
66. As Staff with the support role, I want controls I cannot use to be absent, and the API to refuse them with 403, so that the rule is in the contract and not only in the UI.
67. As Nicklas, I want the last-owner and self-demote guards to apply to the owner role, so that the product cannot lose its owner.
68. As a Staff member who also collects, I want the app to keep working whatever my role, so that Staff access is still not "cannot use the app".

### Milestone 7: Master data editing (71 and 72 deferred, see Decisions 5)

69. As Staff, I want to add an alias from a team page, so that a missing spelling does not need a seed run. (In scope now: it ships with Milestone 10.)
70. Deferred: merging two rows that are the same Club, Player or Kit, and correcting a fact or a CatalogLabel name.
71. Deferred: setting a KitPhoto's or mark's rights and visibility.
72. Deferred with them: a rule for how a hand edit survives the next seed or ingest run.

### Milestone 8: Settings and webhooks

73. As Staff, I want one Settings place with every operating setting, its current value, its default, and who changed it last, so that I do not read env files to know how the product is set.
74. As Staff, I want a changed setting to take effect without a deploy and to be in the audit log with the old and new value, so that tuning is fast and traceable.
75. As Staff, I want settings that live in code or env shown read-only with where they are set, so that I can see them without believing I can change them.
76. As Nicklas, I want no secret readable or writable in Admin, so that a Staff session is never a path to a key.
77. As Staff, I want to turn a feature off (sign-up, Vision suggestion, Send bid, Wishlist match, each mail and push kind) from Settings, so that an incident can be contained without a deploy.
78. As Staff, I want the ingest budget, per-job cap and auto-pause threshold in Settings, so that a run is not bounded by a value only a deploy can change.
79. As Staff, I want to map an unmapped competition, manufacturer or kit type once, so that the next ingest page with the same value is not an issue again.
80. As Staff, I want to set how many open reports from different Collectors hide a UserJersey until Staff has looked, so that a pile-on is contained while I sleep.
81. As Staff, I want to add a webhook endpoint, choose its events, and see every delivery with status, attempts and a replay action, so that other systems hear about Staff actions.
82. As Staff, I want a test delivery, so that I can check an endpoint before relying on it.
83. As Nicklas, I want every delivery signed and free of e-mail addresses and message text, so that a webhook receiver holds ids, not personal data.
84. As Nicklas, I want the store to tell Nest when a subscription renews, lapses or is refunded, so that an Entitlement is not right only until the Collector next opens the app.
85. As Nicklas, I want the mail provider to tell Nest about a bounce or a complaint, so that delivery history is true and a dead address stops receiving mail.

### Milestone 9: Admin 2.0 shell and the pages that exist today

86. As Staff, I want every place named in a left rail, grouped as Moderation, Collectors, Catalog and System, so that no place is hidden behind a menu.
87. As Staff, I want the count of open reports beside Reports in the rail, so that a new report is noticed from any page.
88. As Staff, I want one Find (⌘K) across Collectors, UserJerseys, reports, teams, Kits, Players and places, so that I reach a record without knowing where it lives.
89. As Staff, I want every list to be the same data table: search with the match highlighted, filters per column with a count beside each value, sort on the header, hidden columns, compact rows and paging, so that I learn it once.
90. As Staff, I want search, filters and the view switch to combine, and the footer to say how many rows match out of how many, so that I know what I am looking at.
91. As Staff, I want to move between rows with the arrow keys, open one with Enter, and focus the table search with `/`, so that the tables work without a pointer.
92. As Staff, I want a row's actions in one menu on the row, with the destructive ones last and an unavailable one shown disabled with the reason, so that I can act from the list without guessing.
93. As Staff, I want a UserJersey row to show the Collector's photo, a person row an avatar, and a team row its mark, so that I recognise the row before I read it.
94. As Staff, I want every action that changes something to open a sheet that says what happens and to whom, shows now and after when a value changes, asks for a reason, and ends in a confirmation that links to the audit log, so that every mutation behaves the same.
95. As Staff, I want common reasons offered as one-tap choices on a moderation action, so that a reason is written every time without typing the same sentence.
96. As Staff, I want a button to show that it is working and to refuse a second press while an action runs, so that an export or a test delivery is not sent twice.
97. As Staff, I want the login as a card with the new lockup, e-mail and password, Google and Facebook, and "Forgot it?", so that signing in matches the rest of Admin.
98. As a Collector without Staff access, I want the login to tell me this account has no Staff access, so that I am not left with a generic error.
99. As Staff, I want a password reset to answer the same whether or not the address exists, so that the login does not reveal who is Staff.
100. As Staff, I want the Vision Matcher page to list each Save with what was saved, what was suggested, how many of club, season and type were right, and the outcome in plain words (Accepted, Unknown name, Not in catalog, Wrong guess, No suggestion), so that I can read a miss without knowing the eval classes.
101. As Staff, I want a ranked count of why suggestions miss over the last 30 days, so that I know which fix is worth most.
102. As Staff, I want Vision improve proposals listed with how many Saves each was seen in, and Apply and Dismiss only while a proposal is open, so that the most useful one is first and a closed one cannot be acted on again.
103. As Staff, I want applying an alias proposal to show the alias on the team's page, so that I can see and remove what was applied.
104. As Staff, I want a Security page with Auth events (who, event, method, device, masked address) and Auth security detections (what, who, severity, state), so that Auth ops is one place.
105. As Staff, I want to mark a detection reviewed with a reason, and to revoke the Collector's Auth sessions from the same row, so that a detection ends in a decision.
106. As Staff, I want open detections counted on Overview, so that a new one is noticed.
107. As Staff, I want the Offer page to show the two store products and the trial, and each change to show now and after and ask for a reason, so that live IAP product ids never change on one click.
108. As Staff, I want the Offer page to say how many Collectors are on the Offer and whether store notifications are connected, so that I know what a change touches.

### Milestone 10: Catalog in Admin

109. As Staff, I want Clubs and teams as a table with Club and NationalTeam as views, kits at source, kits ingested and image coverage, so that I see where the catalog is thin.
110. As Staff, I want a team page with tabs for Kits, Squad and Names, and its competitions and coverage beside them, so that one team's master data is one page.
111. As Staff, I want to start an ingest for a team from its row and from its page, with the number of kits it would fetch on the button, so that filling a gap is one step.
112. As Staff, I want Competitions as a table of leagues and tournaments with region, seasons, teams and Kits, and a page with tabs for Teams and Kits, so that I can browse the catalog by competition.
113. As Staff, I want Players as a table with position and nationality, and a page with teams and squad numbers by season, so that I can check what a Collector is offered when they pick a Player.
114. As Staff, I want Kits as a table with team, season, type, brand, sponsor, whether it has an image and how many Collectors own it, with a view for Kits missing an image, so that I can find the gaps.
115. As Staff, I want a Kit page with the image large, the Kit's facts (team, season, type, brand, sponsor, Kit colours, competitions), its image rights and who it is shown to, and its source page, so that one Kit's evidence is one page.
116. As Staff, I want a Kit without an image to show an empty slot and a way to fetch it, so that a missing image is a task and not a blank.
117. As Staff, I want a Kit page to list the Collectors whose UserJersey points at it, and the other Kits of that team and season, so that I can go from the catalog to the copies and to the siblings.
118. As Staff, I want Brands and sponsors as a table and a page listing the Kits that carry each, so that a brand or sponsor is a thing I can browse and correct.
119. As Staff, I want every team, Kit, competition, Player, brand and sponsor name on a page to open that record, and Back to return the way I came, so that I can follow a thread across the catalog.
120. As Staff, I want a Collector's UserJersey to link to its catalog Kit, so that I can compare a copy with the Kit it claims to be.
121. As a Collector, I want none of this to change what I see: a Kit image stays Staff only until its rights are cleared, so that browsing the catalog in Admin does not publish it.

### Milestone 11: Assistant (after a spike)

122. As Staff, I want to ask in words for reports, Collectors, UserJerseys, plans or audit records and get the answer as rows I can open, so that a question does not need three pages.
123. As Staff, I want the Assistant to show what it looked up while it works, and to let me stop it, so that I am not waiting on a blank panel.
124. As Staff, I want anything the Assistant would change to appear as a card I approve or deny, so that it never changes anything on its own.
125. As Nicklas, I want an approved action to run the same server mutation as the button, under the Staff member's name and role, marked "via Assistant" in the audit log, so that the Assistant is not a second way around the rules.
126. As Staff with the support role, I want the Assistant to be refused what I am refused, so that asking is never a way to do more.
127. As Nicklas, I want the Assistant to see only what the signed-in Staff member may see, and never a Conversation's messages, so that it cannot leak what Staff has not opened.
128. As Nicklas, I want a failure to say that nothing was changed and to offer a retry, so that a broken answer is not mistaken for a done action.

## Settings: what belongs where

Three tiers. The rule for choosing: a value Nicklas would change in response to an incident, a cost, or a support case is an operating setting; a value the app also depends on stays in code; a secret stays in env.

**Master data: operating settings (editable in Admin, audited)**

| Setting | Today | Why it is a setting |
| --- | --- | --- |
| Ingest monthly credit budget | env | Cost ceiling; changed when a run is planned |
| Ingest per-job credit cap, batch size, pacing | code | Tuned per run |
| Ingest auto-pause threshold (403s per batch) | code | Tuned when the source changes behaviour |
| Sources on or off (FKA, Transfermarkt, listing fetch) | implicit | Stop one source without stopping the others |
| Mappings: competition, manufacturer, kit type and the dropped kinds (training, pre-match and the rest) | code and seed | Every unmapped value is otherwise a recurring ingest issue |
| Default rights and visibility per image kind (KitPhoto, club mark, league mark, honour, Player photo) | code | The rule is a policy decision, not logic |
| What "complete" means for a club season (required Hierarchy grains, image coverage) | glossary only | Drives the coverage numbers on the Ingest page |
| Vision Matcher: provider and model, prompt version, alias score cap | code and env | The Vision improve loop already proposes prompt changes |

**User data: operating settings (editable in Admin, audited)**

| Setting | Today | Why it is a setting |
| --- | --- | --- |
| Offer: product ids, Nest-trial on or off, trial days | Admin | Exists; gains confirmation and audit |
| Vision Matcher free allowance (10 UserJerseys per 30 days) | code | A pricing lever |
| Unsigned Vision cap, Waitlist signup cap | env | Abuse and cost limits |
| Feature switches: sign-up open, Vision suggestion, Send bid, Wishlist match job, Search | none | Incident containment |
| Mail and push kinds, each on or off; message-mail delay; sorting-notice delay | env and code | Stop one noisy kind without stopping mail |
| Moderation: report reasons, auto-hide threshold, reserved and refused Handles | none | New with Milestone 3 |
| Auth throttles: failures per e-mail, per IP, global; E-mail code attempts | code | Tuned under attack |
| Retention: Auth events, Vision logs, taken-down bytes, audit log | none | A privacy decision that should be visible |
| Staff: roles, required second factor for Staff login | none | New with Milestone 6 |

**Read-only in Admin (code, shared with the app):** max photos per UserJersey, photo byte limits, notes length, Handle length, recently-seen cap. Changing one needs an app release, so Admin shows it and does not offer to change it.

**Never in Admin (env):** database and object-store credentials, auth secret, provider API keys, the ingest signing secret, CORS origins. Settings shows whether each is present, never its value.

`ENTITLEMENT_GATE` stays env-only and ignored on staging and production, as it is today.

## Webhooks

"The general ones" are taken as given: ingest job completed, failed and blocked already exist with signed delivery and retries. That delivery mechanism becomes the one outgoing webhook path; ingest keeps its events on it.

**Outgoing, on Staff actions**

| Event | Fired when | Who wants it |
| --- | --- | --- |
| `report.created` | A Collector files a report | Nicklas's channel; the one event with a deadline |
| `report.closed` | Staff actions or dismisses a report | Record outside the product |
| `user_jersey.hidden`, `user_jersey.restored`, `user_jersey.taken_down` | Staff or the auto-hide threshold acts | Moderation record |
| `collector.suspended`, `collector.reinstated`, `collector.deleted_by_staff` | Staff acts on a Collector | Moderation record; support tooling |
| `collector.export_ready` | A Staff-requested export is ready | Support tooling |
| `staff.access_changed` | A role is granted, changed or removed | Security |
| `staff.sessions_revoked` | Staff revokes a Collector's sessions | Security |
| `staff.conversation_read` | Staff opens a reported Conversation | Privacy record |
| `auth.security_detected` | Sentinel reports a detection | Security |
| `setting.changed` | Any operating setting changes | Change record |
| `offer.changed` | The Offer changes | Billing change record |
| `entitlement.comp_granted`, `entitlement.comp_ended` | Staff writes a Comp | Billing record |
| `ingest.budget_threshold` | Credits pass 80 % and 100 % of the budget | Cost |
| `ingest.issue_created` | A page is quarantined | Master-data work queue |
| `master_data.edited`, `master_data.merged`, `image.rights_changed` | Staff edits master data (Milestone 7) | Change record |
| `vision_improve.proposed`, `vision_improve.applied` | The eval loop proposes; Staff applies | The factory's eval agent |

**Incoming, missing today**

| Source | What it tells Nest | Without it |
| --- | --- | --- |
| App Store Server Notifications and Google Play real-time developer notifications | Renewal, expiry, refund, revoke | An Entitlement is updated only when the Collector's app verifies or restores |
| Mail provider bounce and complaint notifications | A mail did not arrive, or was marked as spam | Delivery history cannot say "failed", and mail keeps going to dead addresses |

**Rules for both directions:** signed with a per-endpoint secret and a timestamp; an event id that makes a repeat delivery harmless; retries with backoff and a delivery log in Admin with replay; payloads carry ids, type, time and actor id, never an e-mail address, a message body or photo bytes. Events are written to an outbox in the same transaction as the change they describe, beside the audit record.

## Implementation Decisions

- **Settings:** one table of typed keys. The key list, each value's type and its default live in the contract; the database holds only overrides. Read through one function with a short cache. A write is a Staff mutation like any other and is audited.
- **Webhooks:** endpoints, subscriptions and the delivery log are Admin resources. The existing ingest delivery table and worker are generalised, not copied.

- **Surface:** Admin SPA and `/v1/admin` only. No Expo change except what a suspended Collector and the owner of a hidden UserJersey must see (stories 40 and 44), which follow ADR-0072 (locale files).
- **Seam:** `packages/api-contract` for `/v1`, implemented by Nest. Every new resource is a `/v1/admin/…` resource on that contract. Admin SPA keeps importing only the contract and `packages/domain`.
- **Module ownership:** the modules that own the rows own the writes. Moderation owns reports, hide and suspend. Identity owns suspend's effect on sign-in, Staff delete and export. Billing owns Entitlement reads and ending a Comp. Notify owns delivery history. Ingest owns jobs; the admin routes call the same service the signed API calls. The first Admin spec said the same (no Admin domain module that owns rows); today the admin module owns Take-down and the catalog reads, which this spec does not move unless a slice touches them.
- **Lists:** one convention for every admin list: `limit` and `offset` in, `rows` and `total` out, search and filters applied in SQL. No list loads a whole table.
- **Errors:** one error shape with a stable `code` and a `message`. Admin SPA shows `message`. A 401 from any call signs the SPA out.
- **Comp:** refused on a live store Entitlement; expires must be in the future; read and write in one transaction.
- **Staff access guards:** the count and the update run in one transaction with a lock, for demote, suspend and delete.
- **Take-down:** a failed Take-down leaves rows and bytes in place (first Admin spec, story 53). Today bytes are restored when an object delete fails but not when the row transaction fails; the restore covers both. Declined Bids notify as on an owner delete.
- **Fetch kits:** starts a run, answers at once with its id, and the club drill polls it. A second start for the same club and season while one runs returns the running one. This is the Wayback listing ingest, not the FKA queue (ADR-0072 FKA), so it gets its own small run record. The server-wide fifteen-minute request and header timeouts are removed.
- **Audit log:** one append-only table: actor, action (closed list), target type and id, before, after, reason, time. Written inside the mutation's transaction through one function every admin mutation calls. Read-only API. Reading a Conversation as Staff is an audited action.
- **Reports:** the existing report row gains the UserJersey it was filed from (nullable), status, closing Staff, closing time and note.
- **Hide:** a Staff-set state on UserJersey, separate from the Collector's own Jersey visibility (proposed ADR-0074). Every read that omits a private UserJersey for other Collectors also omits a hidden one.
- **Suspend:** a Staff-set state on User with reason and time (proposed ADR-0074). Refused at sign-in and at the session guard. Reads treat a suspended Collector as blocked for everyone, which hides their Conversations from the other side as a block does today. Pending Bids they sent or received are declined.
- **Staff delete and export:** call the existing self-delete and self-export behaviour for another User. No second implementation.
- **Roles:** `User.role` gains `support`; `admin` stays the stored value for the owner role, so no existing account changes (proposed ADR-0076, supersedes ADR-0018 in part). A route declares the least role it needs.
- **Admin SPA data layer:** one fetching layer for every page, with cancellation, stale-response guard, shared loading and error states, and refetch after a mutation. A shared Data table, Sheet and list hook replace the copies. Table state lives in the URL. Whether this is a library or a small internal hook is a `/to-design`-free engineering choice for the first slice that needs it.
- **Design:** compose the existing Admin shell, Admin drill, Data table, Top tabs and Sheet. A missing primitive (status label for report state, job progress) is flagged as a gap in `docs/design-system.md`, not invented.

- **Admin 2.0 shell:** one shell (left rail, top bar with Find and Assistant), one data table, one sheet, one popover (menus, filter lists, select), one toast. The definitions are in `design-direction.md`; the prototype is the reference for behaviour, not for code.
- **Data table contract:** every list endpoint takes `q`, per-column filters as repeated keys, `sort` and `dir`, `limit` and `offset`, and returns `rows`, `total` and `unfilteredTotal`. Filter values and their counts come from the server (a `facets` field), so a count is true across pages. Search, filters and the view switch are applied in SQL.
- **Find:** one endpoint that searches Collectors, UserJerseys, reports and catalog records and returns typed hits. CatalogLabel aliases match, as in the first Admin spec.
- **Catalog reads:** Catalog stays the module that reads master data. New read resources for competitions, Players, Kits, and brands and sponsors, each a list and a record. A Kit record includes its owners count; the owners list is a Collection read filtered by `catalogKitId`.
- **Brands and sponsors:** read from the existing manufacturer and sponsor rows; no new entity.
- **Mappings:** read and written through Ingest (the existing mapping tables behind competition, manufacturer and Kit type). Saving a mapping re-queues the pages whose issue names that value.
- **Vision outcome names:** the plain words are display labels in the contract for the existing classes (`accepted`, `alias`, `coverage`, `model`, `transport`); the stored values do not change.
- **Conversations:** a Collection read that returns participants, UserJersey, Bids and counts, never message text. Message text is a separate route that refuses a Conversation without a report, requires a reason, and writes the audit record before it answers (proposed ADR-0075).
- **Login:** the existing identity routes; only the page changes.
- **Assistant:** deferred. AI SDK UI `useChat` in Admin SPA and a Nest route that returns a UI message stream, every writing tool behind approval. No spike before Milestone 10 is done; see `design-direction.md` for the drawn states.

### Decisions (Nicklas, 2026-12-01)

1. **Hide: yes.** New term **Hidden by Staff**, beside Take-down, whose definition does not change. ADR-0074 (proposed).
2. **Suspend: yes.** New term **Suspended**. For other Collectors it works as a block does: profile, UserJerseys and the Conversation are not shown. (The recommendation said "read-only, as a block"; the code hides a blocked Conversation for both, so the rule follows the code.) ADR-0074.
3. **Reading Conversations: reported ones only.** The Conversations page keeps its table and record; "Open messages" exists only where there is a report. ADR-0075 (proposed).
4. **Roles: owner and support.** `admin` stays the stored owner value. ADR-0076 (proposed).
5. **Master data editing: split.** Aliases and mappings now. Corrections, merges and image rights wait for a rule on how a hand edit survives the next run.
6. **Waitlist export: yes**, owner only, audited. The promise at signup is unchanged.
7. **Tracker: local files**, not Linear, for now.
8. **Design lock:** departures 1 to 11 in `design-direction.md` are approved as direction; 12 is limited by decision 3. `/to-design` still writes them into the lock before Milestone 9 starts.
9. **Assistant: deferred** until Milestone 10 is done.
10. **Image rights:** shown in Milestone 10, changed in none of these milestones.

## Testing Decisions

A good test crosses the HTTP contract with a Staff User and a Collector User, known rows in the test store, and asserts status codes, the response shape, and what a second caller can observe afterwards. It does not assert column names, object-store SDK calls, component trees or class names.

- **Seam (one, existing):** `packages/api-contract` `/v1` as implemented by Nest. Proposed; `/to-spec` step 2 asks Nicklas to confirm it.
- **Adapters behind it:** Postgres, the object store (memory fake and R2), the mailer (recording adapter), the ingest fetcher. Tests still enter through HTTP.
- **Every new mutation** gets: 401 without a session, 403 for a Collector, 403 for the wrong Staff role (from Milestone 6), 400 for a bad body, the happy path, and an assertion that the audit record exists (from Milestone 2).
- **Named regressions for Milestone 1:** Comp over a store Entitlement; Comp with a past date; two concurrent demotes of the last two Staff; Take-down when the row delete fails; list paging bounds; Apply on a dismissed Vision improve.
- **Visibility rules** (hide, suspend) are asserted through the Collector routes: Search, Peer profile, UserJersey detail, Conversation list.
- **Admin SPA:** no new seam for pixels. The fetching layer and the session-expiry path get behaviour tests with a fake API. Tests that read a source file and assert it contains a string are replaced, not added to.
- **Data table contract:** one shared test helper asserts, for every list endpoint, that search, each filter, sort and paging are applied by the server, that `total` and the facet counts hold across pages, and that an unknown filter key is a 400.
- **Catalog reads:** HTTP with seeded Club, NationalTeam, competition, Player, Kit, KitPhoto, manufacturer and sponsor rows; a Collector token gets 403 on every one; a Kit image is served only on the admin route.
- **Conversations:** the list and the record contain no message text for any role; the message route refuses a missing reason and writes the audit record.
- **Assistant:** a write tool without an approval does nothing; an approved one writes the audit record with the Staff member as actor; a support session is refused what the support role is refused.
- **Prior art:** `admin.test.ts`, `admin-collection.test.ts`, `admin-auth.test.ts`, `admin-billing.test.ts`, `conversation-moderation.test.ts`, `identity.test.ts`, `import-boundary.test.ts` under `apps/api/tests`.

## Out of Scope

- Bulk actions and multi-select; Admin dark mode; Danish Admin chrome; a phone-first layout (the rail folds into a drawer below 900 px, nothing more).
- More than one chart on screen at a time, mini-charts in tiles, and any chart outside Overview and the Vision Matcher page.
- Column reordering, column resizing and saved custom table views.
- The Assistant acting without approval, acting on a schedule, or reading Conversation messages.
- Refunds and store-side subscription changes; setting prices.
- Sending marketing or broadcast mail or push from Admin.
- Staff editing a Collector's UserJersey, profile or messages.
- Automated moderation (image or text classifiers).
- Splitting the large catalog admin service for its own sake; it is split only where a slice touches it.
- Retiring Catalog peek.

## Linear

- **Project:** none. Local tickets in `issues/` (decision 7). If this moves to Linear later: a feature on the existing KitCollective project.
- **Mode:** feature
- **Lead:** Nicklas
- **Priority:** None (not named)
- **Milestones** (each is one staging increment; none has an app surface the Scenario judge can run except where noted, so each records a Demo):
  1. Admin is correct. Complete when stories 1 to 24 hold on staging. Demo: a Comp on a paying Collector is refused, a revoked session lands on the login card, and the Collectors table pages.
  2. Staff audit log. Demo: a Take-down with a reason appears in the Audit table and on the Collector drill with actor and before/after.
  3. Moderation. Changes what a Collector sees (stories 40 and 44), so it takes Scenarios; count set in `/to-spec`. Demo: a report filed in the app appears in Reports, the UserJersey is hidden and restored, the Collector is suspended and cannot sign in.
  4. Ingest in Admin. Demo: a job is started for one club from Admin, paused, resumed, and one issue is resolved.
  5. Operations views. Demo: Waitlist export, Entitlements filtered to trials, one Collector's delivery history, and Overview numbers that match SQL.
  6. Staff roles. Demo: a support account cannot see the Offer save or the role control and gets 403 from the API.
  7. Master data editing. Deferred (decision 5).
  8. Settings and webhooks. Demo: the ingest budget is changed in Settings and shows in the audit log; a report filed in the app arrives at a test endpoint; a refund in the store sandbox ends the Entitlement without the app opening. Depends on Milestone 2. The incoming store and mail notifications can ship earlier on their own.
  9. Admin 2.0 shell and the pages that exist today. Complete when every page that ships today (master data lists and drills, Collectors, UserJerseys, Auth ops, Vision labels and improve, Offer, account, login) runs in the new shell on the shared data table, and the old shell is deleted. Demo: Find opens a Collector, the Collectors table is filtered to trials and sorted by join date, a Vision proposal is applied, and the Offer asks before it changes. Needs the design lock first (decision 8).
  10. Catalog in Admin. Demo: from a team to one of its Kits, to a Collector who owns it, to the Kit's brand, and Back the same way; a Kit without an image is found in the missing view.
  11. Assistant. Deferred (decision 9). Demo: "hide the jerseys fake_deals was reported for" ends in an approval card, and the approved action is in the audit log under the Staff member's name.

Design for the whole surface: `.scratch/admin-operations/admin-2-0-hifi.html` (prototype, example data, not connected to the API) and `.scratch/admin-operations/design-direction.md`. The first wireframe is kept beside them as `admin-2-0-wireframe.html`.

## Further Notes

- Milestones 3 to 8 can be built in the current shell or after Milestone 9. Building 9 first means every new page is built once; building it last means the product gets moderation sooner. Milestone 3 has the outside deadline, so the proposal is 1, 2, 3 in the current shell, then 9, then the rest in the new one.
- Order matters: Milestone 2 comes before 3 to 7 so every new action is audited from its first day. Milestone 1 can run in parallel with 2 where write scopes do not overlap.
- Milestone 3 is the one with an outside deadline: the stores expect an app with Collector content to act on reports.
- Review findings behind Milestone 1 came from a static read; nothing was run. Each slice should start by reproducing its defect in a failing test.
- Next: Nicklas approves the tickets in `issues/`; `/to-design` before Milestone 9.
