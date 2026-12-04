# Product analytics run on consent, and our database stays the truth

Nicklas, 2026-12-04. Status: accepted. Terms: **Product event**, **Event catalogue**, **Error report**, **Product health** in `CONTEXT.md`. Effort: `.scratch/product-monitoring/`.

KitCollective has no analytics and no error tracking. The app already asks for an "Analyse" consent at first session and stores it on the server (`/identity/cookie-consent`), but nothing uses it. We want to find signals, ideas and bugs as a product team without turning a Collector's photos, messages or identity into analytics data.

## Decision

1. **PostHog in the app only, behind the Analyse consent.** No SDK loads and no event is sent, from the app or from Nest, before a Collector says yes. A no sends nothing, not even anonymous events. Withdrawing the consent stops sending at once and deletes the person in PostHog.
2. **Business events are sent from Nest, UI events from the app.** A saved jersey, a sent bid or a started plan is a **Product event** Nest sends with PostHog's server SDK after it checks the stored consent; screens and steps are sent by the app. Both come only from the **Event catalogue** in code.
3. **Our database stays the truth for counts.** How many jerseys, bids or plans exist is counted in Postgres, which also counts Collectors who said no. PostHog answers behaviour: funnels, drop-off, time and paths. Admin never shows a PostHog count where a database count exists.
4. **Sentry runs without consent and without personal data.** An **Error report** is needed to run the app (legitimate interest). It carries the user id, never an e-mail, handle, message text, photo, IP address or session replay. Sentry runs on the API and the app; Admin and the web are not instrumented.
5. **EU, separate environments, real Collectors only.** PostHog EU Cloud and Sentry's EU region. Development, staging and production are separate projects. Staff accounts and Test Collectors send no Product events.
6. **Deletion follows the account.** Deleting an account deletes the PostHog person and the Sentry data tied to the user id. PostHog keeps events for 12 months.
7. **Admin reads, never embeds.** Nest reads a fixed set of numbers from Sentry and PostHog with server-only keys; Admin shows them as **Product health** and on Overview. No dashboard is embedded and no key reaches Admin.

## Considered options

- *Anonymous analytics without consent*: fewer prompts, but device identifiers on a phone need consent in the EU, and "anonymous" person-less data cannot answer retention.
- *PostHog as the source of counts*: one tool, but it would undercount every Collector who said no, and two numbers for one thing erode trust in both.
- *Embedding PostHog and Sentry dashboards in Admin*: quick, but it needs their sessions or keys in the browser and breaks the Admin rule that no secret is readable there.

## Consequences

- The consent text and the privacy policy name PostHog and Sentry, what they receive, for how long, and that they are data processors in the EU; Nicklas approves the Danish text.
- The account deletion flow gains two calls; a failed call is retried and never blocks the deletion.
- A new Product event needs a change to the Event catalogue, reviewed like code.
- Sentry e-mails Nicklas on a new or regressed production error; nothing creates tickets on its own.
