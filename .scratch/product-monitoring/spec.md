# Product monitoring: Sentry and PostHog in the app, read in Admin

Approved by Nicklas 2026-12-04, from `/grill-with-docs` the same day. Decisions: `decisions.md` in this folder and ADR-0078. Terms: **Product event**, **Event catalogue**, **Error report**, **Product health** in `CONTEXT.md`. Tickets are local (`issues/`), as for Admin operations; Linear is not used.

## Problem Statement

Nicklas cannot see how Collectors use KitCollective or when it breaks for them. There is no error tracking, so a crash on a Collector's phone or a failing endpoint is found only if someone writes in. There is no product analytics, so questions the product team must answer (where people give up adding a jersey, whether Vision suggestions are accepted, which searches find nothing, who comes back) have no data. The app already asks every Collector for an "Analyse" consent and stores it, but nothing uses it.

## Solution

Sentry reports errors and slow paths from the API and the app, without personal data, and e-mails Nicklas when a new or regressed error appears in production. PostHog receives Product events from the app and from Nest, only from Collectors who said yes to Analyse, drawn from one Event catalogue that ties each event to a product question. Counts stay in our database; PostHog answers behaviour. Admin, which is where Staff work, shows the numbers that matter through Nest: a Product health place for top errors, drop-off and searches that found nothing, and, when Admin's Overview exists, the product's own measures and new errors.

## User Stories

### Milestone 1: Errors are reported

1. As Nicklas, I want every unhandled error in the API reported to Sentry with its stack, release and route, so that I can fix a failure without a Collector writing in.
2. As Nicklas, I want every crash and unhandled error in the app reported to Sentry with its stack, release and screen, so that phone-only failures are visible.
3. As Nicklas, I want stack traces from the app and the API to show our own source, so that a report points at a line I can read.
4. As Nicklas, I want each report tagged with the app version, the build and the commit, so that I know which release broke and which fixed it.
5. As Nicklas, I want development, staging and production reported to separate environments, so that test noise never hides a production error.
6. As a Collector, I want no e-mail, handle, IP address, message text or photo of mine to reach Sentry, so that an error report is not a copy of my data.
7. As Nicklas, I want a report to carry the Collector's internal id only, so that I can see how many people an error hits without knowing who they are.
8. As Nicklas, I want a sample of requests and screens traced, so that slow endpoints and slow screens show up before Collectors complain.
9. As Nicklas, I want the app's start time and slow screens measured, so that a heavier release is noticed.
10. As Nicklas, I want an e-mail when a new error or a resolved one that came back appears in production, so that I hear of it the same day.
11. As Nicklas, I want no e-mail for development or staging, so that alerts mean something.
12. As a Collector, I want the app to work exactly as before when Sentry cannot be reached, so that monitoring never breaks the product.
13. As Nicklas, I want an expected refusal (a 4xx the API answers on purpose) not reported as an error, so that the list is real failures.
14. As a Collector who deletes my account, I want the error data tied to my id removed, so that deletion means deletion.
15. As Nicklas, I want the privacy policy to name Sentry, what it receives and why, so that the policy is true before reports start.

### Milestone 2: Product events, with consent

16. As a Collector, I want nothing about how I use the app sent anywhere until I say yes to Analyse, so that my choice is respected from the first second.
17. As a Collector, I want the Analyse choice to say what is sent, to whom and where, so that I can decide knowingly.
18. As a Collector who says no, I want no events sent at all, not even anonymous ones, so that no means no.
19. As a Collector who changes my mind, I want sending to stop at once and what was collected about me deleted, so that withdrawing is real.
20. As a Collector who says yes later, I want events to start from that moment, so that turning it on is simple.
21. As a Collector who signs out, I want the next person on the phone not to be counted as me, so that shared phones stay separate.
22. As Nicklas, I want Staff accounts and Test Collectors never counted, so that the numbers are real Collectors.
23. As Nicklas, I want every Product event to come from one Event catalogue in code, each with the product question it answers, so that we track what we decided and nothing else.
24. As Nicklas, I want events named `object_action` in the past tense with only ids, numbers and closed values as properties, so that no free text or personal data leaks into analytics.
25. As Nicklas, I want business events (a jersey saved, a bid sent, a plan started) sent from Nest after it checks the stored consent, so that they are complete and cannot be blocked.
26. As Nicklas, I want UI events (a screen shown, a step left) sent from the app, so that behaviour inside a flow is visible.
27. As Nicklas, I want sign-in method, first jersey, time to first jersey, jersey #2 under 45 seconds and a finished first session tracked, so that activation can be read.
28. As Nicklas, I want each step of adding a jersey (start, photo, sorting, data, save), camera or gallery, photo count, bulk size, drafts left, and save or upload failures tracked, so that the worst step is known.
29. As Nicklas, I want Vision suggestions shown, accepted, corrected or refused per field, the time to a suggestion and "no suggestion" tracked, so that Vision quality is seen from the Collector's side.
30. As Nicklas, I want the most corrected clubs and seasons visible, so that catalog gaps are found.
31. As Nicklas, I want the collection opened, filters and sides used, a jersey detail opened and a visibility change tracked, so that I see how the collection is used.
32. As Nicklas, I want searches, a click after a search, catalog pages opened and searches that found nothing tracked, so that missing catalog content becomes a list.
33. As Nicklas, I want a wish added, a Match found, a Match opened and a Match push opened tracked, so that Wishlist value can be read.
34. As Nicklas, I want a bid sent (as an amount band), the time to an answer, accepted, declined or expired, a Conversation started and a message sent (as a count) tracked, so that the trading loop can be read without message text.
35. As Nicklas, I want the paywall shown and from where, a trial started, a plan bought, a lapse and a renewal tracked, so that KitCollective+ conversion can be read.
36. As Nicklas, I want return on day 1, 7 and 30 and active days per week, so that retention is known.
37. As Nicklas, I want push allowed, a push opened per kind, a mail link opened and a push kind turned off tracked, so that notifications are tuned by data.
38. As Nicklas, I want a report filed (its reason) and a Collector blocked tracked, so that trust problems show early.
39. As Nicklas, I want events kept for 12 months and then gone, so that we keep what we use.
40. As a Collector who deletes my account, I want my PostHog person deleted, so that deletion reaches analytics.
41. As a Collector, I want the privacy policy to name PostHog, what it receives, for how long and that I can ask for it through "Skriv til os", so that I know my rights.
42. As a Collector, I want no session replay or heatmap of my screens, so that my photos and messages are never recorded.

### Milestone 3: Product health in Admin

43. As Staff, I want a Product health place under System, so that errors and behaviour are read where I work.
44. As Staff, I want the top errors of production with how many Collectors each hits and when it was last seen, so that I pick what to fix.
45. As Staff, I want drop-off per step of adding a jersey over 7, 30 or 90 days, so that the worst step is plain.
46. As Staff, I want the searches that found nothing, most frequent first, so that catalog gaps become work.
47. As Staff, I want each row to open the same thing in Sentry or PostHog, so that details are one click away.
48. As Staff, I want Product health to say when Sentry or PostHog is not connected or cannot be read, rather than show zeros, so that a missing number is not mistaken for a good one.
49. As Nicklas, I want Admin to read these numbers only through Nest with server-only keys, so that no key is readable in Admin.
50. As Staff, I want new production errors since the last release and crash-free sessions under a target counted under "What needs me" on Overview, so that a bad release is noticed (lands with Admin Milestone 5).
51. As Staff, I want jersey #2 under 45 seconds, add-a-jersey completion, Vision accept, bid answer rate and day-7 retention as measures on Overview, one chart at a time, so that direction is visible (lands with Admin Milestone 5).
52. As Staff, I want Settings → Connections to show whether Sentry and PostHog are connected, never their keys (lands with Admin Milestone 8).

## Implementation Decisions

- **Two adapters in Nest, the mailer's pattern.** An **Error reports** adapter (Sentry, or a recording fake) and a **Product events** adapter (PostHog server SDK, or a recording fake), each chosen by environment like the mailer. Tests use the recording fakes.
- **Error reports in Nest:** a global exception filter reports unhandled errors and 5xx answers, never an expected 4xx. A scrubber removes e-mail, handle, IP, request bodies and headers other than an allow-list before sending; the user is set as the internal id only. Tracing at 10%.
- **Product events in Nest:** one `ProductEvents` module with a single `record(userId, event)` interface. It reads the stored Analyse consent and the user's role and Test Collector status; it sends nothing for no consent, Staff or a Test Collector. Business events are recorded where the domain already acts (Save, bid, plan, report, block, Match), after the change commits.
- **Event catalogue:** a typed catalogue shared by Nest and the app (in the domain package): each event's name, its closed properties and the product question it answers. Neither side can send an event that is not in it; the type checker enforces the properties.
- **App analytics:** the existing analysis loader becomes the gate around PostHog's React Native SDK: it loads after a yes, opts out and stops on a no, resets on sign-out, and identifies with the internal id. Autocapture, session replay and heatmaps are off; screens are captured from the router; flow steps from the add-a-jersey flow and the other surfaces send catalogue events.
- **Consent change:** a change to Analyse goes through the existing consent endpoint; on a withdrawal Nest asks PostHog to delete the person. The consent text names what is sent and to whom; the Danish copy is approved by Nicklas.
- **Account deletion:** the existing deletion asks PostHog to delete the person and Sentry to drop data for the user id. A failed call is retried and never blocks the deletion.
- **App errors:** Sentry's React Native SDK with the same scrubbing rules, release and dist from EAS, source maps uploaded by EAS; Nest source maps uploaded from CI. Both run in the EU region; DSNs and the PostHog project key ship in the app, the Sentry auth token and PostHog personal key stay in CI, EAS and Coolify.
- **Alerts:** Sentry e-mails Nicklas on a new or regressed production issue. No tickets are created.
- **Product health read:** a **Product health** module in Nest reads a fixed set from Sentry's and PostHog's APIs with server-only keys and answers `/v1/admin/product-health` (Staff only, read, no audit record). Each answer says per source whether it is connected and readable. Admin shows it in the Admin 2.0 data table, one chart at a time where a chart is needed; no embedded dashboards.
- **Counts:** any number Postgres can count (jerseys, bids, plans) is counted there; PostHog numbers are only behaviour (funnels, drop-off, time, paths, retention).
- **Environments:** separate Sentry environments and separate PostHog projects for development, staging and production.

## Testing Decisions

- A good test asserts what a Collector, Staff or the receiving service can observe: what was sent, to whom, and what was not. Never the SDK's internals.
- **Seam 1, Nest over HTTP** (prior art: the API tests against a real Postgres with the recording mailer): an action through `/v1` with consent on records the catalogue event in the recording Product events adapter; with consent off, for Staff or a Test Collector it records nothing; a 5xx records an Error report without personal data; a 4xx records none; account deletion and consent withdrawal reach the adapters' delete.
- **Seam 2, the app's analysis gate** (prior art: the mobile unit tests around `analysis-loader` and the first-session consent): with a fake PostHog client, nothing before yes, events after, opt-out on no, reset on sign-out, and the add-a-jersey steps send their catalogue events.
- **Seam 3, `/v1/admin/product-health` over HTTP** with fake Sentry and PostHog read adapters, and Admin behaviour tests against a fake API (prior art: the Admin Ingest tests).
- The Event catalogue's types are checked by the compiler on both sides; one test asserts every catalogue event names its product question.

## Out of Scope

- Analytics or error tracking in Admin or on the web (landing and shared jerseys).
- Session replay, heatmaps, autocapture, feature flags and experiments.
- PostHog data in the in-app "Mine data" export (by request only).
- Creating tickets from Sentry.
- Counting in PostHog what Postgres counts.
- Overview's numbers and Settings → Connections are built by Admin Milestones 5 and 8; this effort supplies their source.

## Linear

Linear is not used; tickets are local in `issues/`. The milestones stay the unit of a staging increment.

- **Project:** Product monitoring
- **Mode:** kickoff (its own effort)
- **Lead:** Nicklas
- **Priority:** None (not named)
- **Milestones:**
  1. Errors are reported (stories 1 to 15). Complete when the API and the app report to Sentry's EU region per environment, without personal data, with readable stacks and releases, and production e-mails Nicklas. Demo: a forced error on staging appears in Sentry with our source line and no personal data, and a forced production-tagged error sends the e-mail.
  2. Product events, with consent (stories 16 to 42). Complete when the Event catalogue exists and every row of the KPI catalogue sends its events from Nest or the app, only after Analyse is yes, with withdrawal and deletion working and the texts approved. Demo: on staging, a Collector who says no sends nothing; one who says yes adds a jersey and the five steps and `jersey_saved` appear in PostHog; withdrawing deletes the person.
  3. Product health in Admin (stories 43 to 49; 50 to 52 land with Admin Milestones 5 and 8). Complete when the place shows top errors, drop-off and searches with no result from staging data, says when a source is not connected, and links out. Demo: Product health lists a forced error and the drop-off from Milestone 2's demo.

## Further Notes

- Milestone 2 changes what a Collector sees (the Analyse text), so by `/to-spec` it would take Scenarios; the Scenario judge runs on the retired bb workflow and Linear milestones, so it records a Demo instead. Flagged.
- Milestone 1 can start now, beside Admin Milestone 9. Milestone 3 needs Admin Milestone 9's shell and data table.
- `CONTEXT.md` **Triage** still calls the Linear state the "Inbox for Sentry"; that line is stale and is left for Nicklas.
