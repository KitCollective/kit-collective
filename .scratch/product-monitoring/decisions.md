# Product monitoring: decisions from /grill-with-docs (2026-12-04)

Input to `/to-spec`. Decided by Nicklas; ADR-0078 holds the hard-to-reverse ones. Terms: Product event, Event catalogue, Error report, Product health (`CONTEXT.md`).

## Scope
- Sentry on the API and the mobile app; PostHog in the mobile app only. The web (landing, shared jerseys) and Admin are not instrumented. Admin reads and shows.
- No Linear: Sentry e-mails Nicklas on a new or regressed production error; no tickets are created on their own.

## Consent and privacy
- The existing "Analyse" consent gates PostHog fully: nothing before yes, nothing after no, withdrawal stops sending and deletes the PostHog person.
- Sentry runs without consent and without personal data: user id only; no e-mail, handle, IP, message text, photos or replay.
- EU: PostHog EU Cloud, Sentry EU region. Both are data processors in the privacy policy; Nicklas approves the Danish texts.
- Consent helper text says what is sent: how the app is used (screens and actions), tied to the account, processed by PostHog in the EU.
- PostHog keeps events 12 months. Account deletion deletes the PostHog person and Sentry data for the user id.
- PostHog data is not in the in-app "Mine data" export; it is available on request through "Skriv til os".
- Separate projects/environments for development, staging and production. Staff and Test Collectors send no Product events.
- Keys: PostHog project key and Sentry DSN may ship in the app; PostHog personal API key and Sentry auth token are server-only (Coolify; EAS and CI for source maps). Admin never sees a key.

## Measurement
- Counts come from Postgres (the truth, includes Collectors who said no); PostHog answers behaviour (funnels, drop-off, time, paths).
- Business events from Nest (server SDK, after checking stored consent); UI events from the app.
- Events `object_action`, past tense, English; properties are ids, numbers, closed values; all in an Event catalogue in code.
- Session replay and heatmaps off. No PostHog feature flags or experiments now (Settings, Admin Milestone 8, switches features).
- Sentry tracing at 10%; releases tagged with app version and commit; source maps from EAS and CI.

## KPI catalogue (every row becomes a few catalogue events)
| Area | KPIs | Signals |
| --- | --- | --- |
| Activation | sign-in method; first jersey; jersey #2 under 45 s; time to first jersey; first session done | onboarding drop-off; consent yes/no share |
| Add a jersey | start → photo → sorting → data → save per step; camera vs gallery; photos; bulk size; drafts left | worst step; save failed; upload failed |
| Vision | suggestion shown; accepted / corrected / refused per field; time to suggestion; no suggestion | most corrected clubs and seasons |
| Collection | opened; filters and sides used; jersey detail opened; visibility changed | — |
| Search and catalog | searches; click after search; club, national team, kit and player pages | searches with no result |
| Wishlist and Match | wish added; match found; match opened; match push opened | long-unmatched wishes |
| Bids and Conversations | bid sent (amount band); time to answer; accepted / declined / expired; conversation started; message sent (count only) | bids tried on private jerseys; unanswered bids |
| KitCollective+ | paywall shown (from where); trial started; month/year bought; lapse; renewed | paywall closed without buying |
| Retention | day 1/7/30 return; active days per week; DAU/WAU | — |
| Notifications | push allowed; push opened per kind; mail link opened | push turned off per kind |
| Trust | report filed (reason); Collector blocked | — |
| Quality (Sentry) | crash-free sessions; errors per release; API error rate and latency; app start time; slow screens | new errors after a release |

## Admin
- Overview (Admin Milestone 5): "What needs me" gets new Sentry errors since the last release and crash-free sessions under a target; "How is it going" gets jersey #2 under 45 s, add-a-jersey completion, Vision accept, bid answer rate and day-7 retention (one chart at a time).
- Product health (new System place, after Admin Milestone 9): top errors, drop-off per add-a-jersey step, searches with no result; each links to Sentry or PostHog.
- Settings → Connections (Admin Milestone 8): Sentry and PostHog connected or not.

## Milestones
1. Sentry on API and mobile, releases, source maps, e-mail alerts. Can start now, beside Admin Milestone 9.
2. PostHog behind consent: Event catalogue, Nest and app events, consent text, privacy policy, deletion.
3. Product health in Admin (after Admin Milestone 9); Overview numbers land with Admin Milestone 5.

## Flagged
- `CONTEXT.md` **Triage** still calls the Linear state the "Inbox for Sentry"; Linear is not used, so that line is stale. Not changed here.
