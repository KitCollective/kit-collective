# Waitlist signup with newsletter consent

Status: **approved by Nicklas 2026-12-04**, spec and copy. Publishing still waits on the open points at the end. Revised 2026-12-04: a waitlist signup also joins the newsletter (Nicklas's decision), so there is no separate checkbox. Nothing built, filed, deployed or sent.
Input: `.scratch/Research/newsletter-listmonk-ses.md` (§6, §9 phase 0). Code read on `origin/development`.
Danish copy and the privacy page outline: [copy.md](copy.md). Not legal advice.
Tickets: [issues/README.md](issues/README.md).

## Problem

- The waitlist form collects an e-mail for the launch only. `CONTEXT.md` (**Waitlist signup**) says it is not consent to news mail. We may not later e-mail those people to ask (guidance ch. 7: asking for consent by e-mail is itself marketing).
- The privacy links are `href="#"` (`apps/web/src/components/Closing.astro`).
- The launch promise is weak too. The consent text must itself say that consent can be withdrawn (guidance 7.2). The hero form says nothing about withdrawal; only the closing section does ("Afmeld med ét klik"), and no unsubscribe exists yet.

## Decision

Signing up on the waitlist means joining the newsletter; the launch notice is part of it. One consent, given by submitting the form next to the consent text.

Accepted risk, for the lawyer: nobody can ask for the launch notice alone. The guidance wants consent to be voluntary (7.1) and GDPR favours separate consent per purpose. Our reading is that this is one purpose (e-mail from KitCollective, launch included) and that the waitlist withholds nothing of value, since the app is open to everyone at launch.

## Open and click tracking

Nicklas wants Staff to see, per person, which mails they get and open (research §5.6, `.scratch/newsletter/spec.md`). Delivery, bounce, complaint and unsubscribe need no consent. Opens and clicks do (EDPB Guidelines 2/2023 §3.1, cited from the research, not re-read here).

Nicklas, 2026-12-04 (relayed by the research session): tracking is covered under one general purpose, a better user experience. Applied as: **no separate tracking choice, also for waitlist signups**. The signup text gets this sentence (wording approved by Nicklas 2026-12-04; copy.md), because a purpose alone does not say that opens are recorded and seen per person:

> For at give dig en bedre oplevelse registrerer vi, om du åbner vores mails og klikker på links, og kan se det for din e-mailadresse.

**Risk, for the lawyer before publishing:** this bundles tracking with the newsletter consent. It is likely invalid (not a separate or free choice); opens recorded on it would then be unlawful, and the newsletter consent beside it weaker. The fallback is an optional unticked box on the confirm page.

What the build must hold:

- Opens and clicks are recorded only for an address confirmed under a text version that names them. Old signups and the confirmation mail are never tracked; their drill says "not tracked", never "not opened".
- One withdrawal ends the newsletter and the tracking.
- No separate ledger purpose: the `text_version` of the `confirmed` request decides. Waitlist mail history is owner only (ADR-0076). Proposed retention of events: 13 months.
- Collecting the consent belongs to this phase; recording opens does not.

### Collectors: decided

Nicklas, 2026-12-04 (relayed by the research session): "Ja, brug Analyse". Mail opens and clicks for Collectors are consented through the app's **Analyse** choice with extended text. The waitlist follows from the general purpose above. Not built in this spec; what the build must hold:

- A yes counts for mail only if given under a text that names mail. Store the Analyse text version; earlier yeses stay valid for what they said and cover no mail until the Collector is asked again.
- A no or a withdrawal stops mail tracking at once, along with PostHog (ADR-0078).
- Mail events live in our database, not PostHog, and Staff see them per person. Retention differs: 13 months proposed for mail, 12 for PostHog (decide whether to align).
- `.scratch/product-monitoring/` tickets 05 and 06 (draft) rewrite the same Analyse helper text. Write it once, with mail in it, before ticket 06 ships; otherwise Collectors are asked twice.
- ADR-0078 describes Analyse as the PostHog gate only; it needs a superseding or amending note.
- For the lawyer: one switch for app analytics and mail tracking is all or nothing. The text must say both, and the first-session sheet with "accept all" must show it.

## Rules this follows

Checked in the Ombudsman's [spam guidance](https://forbrugerombudsmanden.dk/media/bjajzdv1/vejledning-om-spamforbuddet-2021-a.pdf):

| Rule | Section |
| --- | --- |
| Consent text names the company (unless clear from context), the channel precisely ("e-mail") and the right to withdraw; withdrawal may not sit behind a link | 7.2 |
| Product categories must be clear; they may sit one click away | 7.2, 7.4 |
| Active, voluntary choice, separate from terms. No checkbox form is required (11.1) | 7.1, 7.3 |
| Send a confirmation mail stating what was consented to | 7.4 (p. 28) |
| Under 13 cannot consent | 7.9 |
| Withdrawal easy and free, at least by the same medium; confirm it | 8.1 |
| Unused consent can lapse (case by case) | 8.3 |
| Double opt-in recommended; IP address is not sufficient proof; keep the circumstances, the information shown and a picture of the form | 11.1 |
| Keep proof while used and 2 years after last use, also against erasure requests | 11.3 |

## Scope

In: consent text on both forms, double opt-in, append-only consent ledger, one-click withdrawal, privacy page, corrected waitlist copy.
Out: a checkbox on the signup form, listmonk, marketing SES account, campaigns, the app's `email_news` switch, recording opens and clicks, any mail to existing signups.

## Two kinds of signup

| | Signed up under the old text | Signed up under the new text |
| --- | --- | --- |
| `waitlist_signup.consent_text_version` (new, nullable) | null | the version shown |
| May get | the launch mail only | launch mail and newsletter, once confirmed |
| Unconfirmed | does not apply | gets nothing; row and request deleted after 30 days |

An old address that signs up again keeps its row (the null stays) and gets a `requested` event. If confirmed, the ledger covers it; if not, it stays launch-only.

## Behaviour

1. `POST /v1/waitlist` takes an optional `textVersion`. Unknown version: 400. Absent: stored as an old-style, launch-only signup, so the old page keeps working while the API ships first (the schema is `.strict()`). The answer stays 204 whether or not the address is known.
2. With a version: write the waitlist row, append `requested`, queue the confirmation mail.
3. Nothing counts as consent before `confirmed`.
4. One withdrawal stops everything, the launch mail included.

## Double opt-in

- **Mail:** a transactional kind in `apps/api/src/notify`, sent from the existing sender. No marketing content. It repeats the consent text.
- **Token:** 32 random bytes; only the hash stored; single use; valid 7 days.
- **Link:** `<site>/nyhedsbrev/bekraeft#<token>`. The fragment stays out of server logs. The page has a button that POSTs to `POST /v1/newsletter/confirm`, so mail scanners that open links cannot confirm.
- **Results:** confirmed (also for a repeated press), expired or unknown (offer to sign up again on the site).
- **No reminder** mail. Never-confirmed requests and their address in the ledger are purged after 30 days.
- **Abuse limits:** the existing per-IP cap, plus per address at most 1 confirmation mail per hour and 3 per 30 days. Nothing is sent to an address that is already confirmed, or that bounced or complained.
- **Withdrawal:** every newsletter, the launch mail and the post-confirmation page carry a link to `<site>/nyhedsbrev/afmeld#<token>` (non-expiring, signed). `POST /v1/newsletter/unsubscribe` appends `withdrawn`; the page confirms it. Marketing mail later adds `List-Unsubscribe` headers on the same endpoint (phase 1). A request by e-mail is honoured too.
- **Old signups:** their launch mail carries a withdrawal link too (purpose `launch`).

## Consent ledger

`marketing_consent_event`, insert only:

| Column | Note |
| --- | --- |
| `id`, `occurred_at` | server time |
| `email` | lower case; the subject. No foreign key to `waitlist_signup`, so deleting that list keeps the proof |
| `user_id` | nullable, empty in this phase |
| `purpose` | `newsletter` (launch included); `launch` only for withdrawals by old signups |
| `channel` | `email` |
| `event` | `requested`, `confirmation_sent`, `confirmed`, `withdrawn`, `suppressed` |
| `request_id` | ties one request to its confirmation and withdrawal |
| `surface` | `web:hero`, `web:closing`, `web:confirm-page`, `web:unsubscribe-page`, `mail:one-click`, `staff`, `ses:bounce`, `ses:complaint` |
| `text_version` | e.g. `newsletter-da-1` |

- Current state is the latest `confirmed`, `withdrawn` or `suppressed` event per (`email`, `purpose`); with none of them there is no consent. `requested` and `confirmation_sent` change nothing, so a repeat signup leaves a confirmed address confirmed and a withdrawn one withdrawn until the new request is confirmed. No mutable status column. (Approved 2026-12-04.)
- A database trigger rejects `UPDATE` and `DELETE`. The only exception is the retention job: unconfirmed after 30 days; everything else 2 years after last use (last send or withdrawal).
- Tokens live in a separate, mutable table (`request_id`, `token_hash`, `expires_at`, `used_at`).
- **Text versions** live in the repo, one immutable entry per version (consent text, detail list, confirmation mail text). A test fails if a published version changes. Each version is stored with a screenshot of both forms.
- No IP address and no user agent in the ledger.
- Existing `waitlist_signup` rows get no events and a null version. Before the form changes, save a screenshot of the current one as proof of what they saw.

## Web

- `WaitlistForm.astro`, so hero and closing match: the consent text sits directly under the button, readable before submit, in its own element that status messages do not replace.
- Remove "Vi skriver kun, når appen er klar" and "Vi bruger kun din e-mail til at give besked om lanceringen". New success message (copy.md).
- New pages: `/privatliv`, `/nyhedsbrev/bekraeft`, `/nyhedsbrev/afmeld`. Link `/privatliv` from the consent text, closing and footer.
- The hero has little room for the text. The layout needs a design pass before build.

## `CONTEXT.md` change (apply with the build)

Replace **Waitlist signup** with:

> An e-mail left on the public landing page (Astro) before the app is out, with where on the page it came from. Stored lower case in **`waitlist_signup`**, one row per e-mail. Not a Collector and not linked to a User. A signup also asks for the newsletter, launch notice included; it is **Newsletter consent** only once confirmed from the mail. A row without a consent text version was made under the old promise and may get the launch mail only. `POST /v1/waitlist` is public and capped per IP; a known e-mail gets the same answer as a new one.
> _Avoid_: creating a User or Identity from a signup; sending anything but the launch mail to a row without confirmed consent; telling the caller whether an e-mail was already on the list

Add **Newsletter consent** (confirmed permission for marketing e-mail from KitCollective to one address, withdrawable at any time) and **Consent ledger** (the insert-only history that proves it). Probably an ADR too.

## Acceptance

- A signup with a version gives exactly one `requested` and one confirmation mail; there is no consent until the button press.
- Opening the link without pressing changes nothing.
- A known and an unknown address get the same response.
- Old rows and unconfirmed rows can never be selected for the newsletter; unconfirmed new rows cannot be selected for the launch mail.
- Withdrawal takes effect at once and cannot be undone by anything but a new confirmed request.
- `UPDATE` or `DELETE` on the ledger fails.
- Neither old promise is on the page; no `href="#"` for Privatliv.

## Dependencies and open facts

- Production must be able to send to arbitrary addresses: SES production access and `MAILER_ADAPTER=ses` are **not verified**.
- Whether the landing page is live with `PUBLIC_WAITLIST_ENDPOINT` set is **not verified**.
- `apps/web/astro.config.mjs` says `kitcollective.dk`; mail and app links use `kitcollective.app`. Pick the canonical site before the links are built.
- The confirmation mail needs a look within the e-mail design lock.

## Decided

- Consent text: A with the personalisation sentence (copy.md). Content for account holders may be adapted to their collection and wishes.
- Unconfirmed new signups get nothing, the launch mail included; deleted after 30 days.

## Open for Nicklas

1. Legal entity name, CVR, postal address and a contact address for the privacy page.
2. Canonical domain and confirmation sender.
3. If SES cannot send yet: wait (recommended if days), or ship capture now and send confirmations when it can (weaker, and links go out late).
4. Lawyer review before publishing: the personalisation sentence sharing the one consent, the bundled newsletter consent, the bundled tracking sentence, the copy, the privacy page, and whether earlier hero signups may get the launch mail.
