# Danish copy and privacy page outline

Approved by Nicklas 2026-12-04; the privacy page is approved as an outline, not as final text. Companion to [spec.md](spec.md). `[...]` marks facts we do not have yet.

## Consent text

**Text A with the personalisation sentence is approved** (Nicklas, 2026-12-04); the tracking sentence in it was approved the same day. The text bundles newsletter and tracking: **lawyer to confirm** (spec.md).

Directly under the button on both forms. No checkbox. Submitting the form is the consent.

### Approved

> Kommer til iPhone og Android. Når du skriver dig op, siger du ja til, at KitCollective må sende dig markedsføring pr. e-mail: besked når appen er klar og vores nyhedsbrev om appen, fodboldtrøjer og historier fra samlingerne, tips til din samling og tilbud på KitCollective Plus. For at give dig en bedre oplevelse registrerer vi, om du åbner vores mails og klikker på links, og kan se det for din e-mailadresse. Får du en konto, må indholdet tilpasses din samling og dine ønsker. Du kan altid trække dit samtykke tilbage. [Privatliv](/privatliv)

The sender is the brand KitCollective; the legal entity is named in the footer, the privacy page and every mail. Proposals B and C were not chosen.

### Detail list (`/privatliv#nyhedsbrev`)

> Nyhedsbrevet fra KitCollective kan handle om:
> - appen: lancering og nye funktioner
> - fodboldtrøjer, klubber og historier fra samlingerne
> - trøjer, andre samlere viser frem
> - tips til at fotografere og holde orden i din samling
> - KitCollective Plus: indhold, priser og tilbud
>
> Vi sender kun om KitCollective, ikke reklamer for andre firmaer. Du skal være fyldt 13 år. Du kan altid melde fra.

## Waitlist copy that changes

| Place | Today | Proposed |
| --- | --- | --- |
| Line under both forms | Kommer til iPhone og Android. Vi skriver kun, når appen er klar. | the consent text above |
| Closing small print | Vi bruger kun din e-mail til at give besked om lanceringen. Afmeld med ét klik. | removed; the consent text and Privatliv link under the form cover it |
| Success | Du er på listen. Vi skriver, når appen er klar. | Næsten færdig. Tjek din mail, og bekræft din tilmelding. Har du allerede bekræftet, kommer der ingen ny mail. |

The hero intro ("så får du besked den dag, appen er klar") can stay.

## Confirmation mail

- **Subject:** Bekræft din tilmelding til KitCollective
- **Preview:** Ét tryk, så er du tilmeldt.
- **Body:**
  > Nogen har skrevet denne e-mailadresse op til KitCollective.
  >
  > Du siger ja til: "[exact consent text of the version]"
  >
  > **[Bekræft tilmelding]**
  >
  > Linket virker i 7 dage. Var det ikke dig, så gør ingenting. Så får du ingen mails fra os.
  >
  > [JURIDISK NAVN] · CVR [nr.] · [adresse] · [Privatliv]

## Pages

| State | Text | Button |
| --- | --- | --- |
| Confirm | Bekræft, at du vil have besked om appen og nyhedsbrevet fra KitCollective pr. e-mail. For at give dig en bedre oplevelse registrerer vi, om du åbner vores mails og klikker på links, og kan se det for din e-mailadresse. | Bekræft tilmelding |
| Confirmed | Du er på listen. Du kan altid melde fra via linket i hver mail. | Meld fra |
| Link expired | Linket virker ikke længere. Skriv dig op igen på forsiden. | Til forsiden |
| Unsubscribe | Vil du melde fra? Så får du hverken nyhedsbrev eller besked om appen. | Meld fra |
| Unsubscribed | Du er meldt fra. Vi sender dig ikke flere mails. | Til forsiden |

## Tracking fallback (only if the lawyer rejects the bundled sentence)

Remove the sentence from the signup text and put an unticked, optional box above **Bekræft tilmelding**:

> Ja, KitCollective må måle, om jeg åbner mails og klikker på links, og knytte det til min e-mailadresse. Medarbejdere hos KitCollective kan se det. Det er frivilligt, og jeg kan altid slå det fra.

It then needs its own withdrawal on the unsubscribe page.

## Analyse text for Collectors (approved 2026-12-04, relayed by the research session)

Today: "Hjælper os med at forbedre appen." Proposed (same as `.scratch/newsletter/spec.md`), in the first session and in Data og samtykke:

> For at give dig en bedre oplevelse registrerer vi, hvordan du bruger appen, og om du åbner vores mails og klikker på links. Medarbejdere hos KitCollective kan se det for din konto. Du kan altid slå det fra.

Gap still open: product-monitoring ticket 06 requires this text to name PostHog and the EU. Adding "(via PostHog i EU)" after "hvordan du bruger appen" would change the approved text, so it needs a new yes.

## Privacy page outline (`/privatliv`, Danish)

Version 1 covers the website, waitlist and newsletter. The app needs its own sections before store release (`apps/mobile/src/links/legal-links.ts` still has no URL). Items follow GDPR art. 13.

1. **Hvem vi er:** [JURIDISK NAVN], CVR [nr.], [adresse], [kontaktmail]. No data protection officer (confirm).
2. **Venteliste:** e-mail, where on the page, time, text version. Purpose: the launch notice and the newsletter. Basis: consent. Unconfirmed signups deleted after 30 days. Signups from before the new text: launch notice only, deleted [30 days] after it.
3. **Nyhedsbrev** (anchor `#nyhedsbrev`): the detail list above; e-mail and consent history; basis: consent; content may be adapted to the collection and wishes of account holders. Kept until withdrawal.
4. **Dokumentation for samtykke:** what the ledger holds; kept while used and 2 years after; basis: legitimate interest and legal claims (lawyer to confirm). Unconfirmed requests deleted after 30 days.
5. **Teknisk drift:** IP address used briefly to limit abuse; server logs and their retention [verify].
6. **Cookies og måling:** the landing page loads no analytics and self-hosts fonts (from `Base.astro`; verify on the deployed site). Mail: delivery, bounces, complaints and unsubscribes are recorded. Purpose of the tracking: a better user experience. Opens and clicks only with consent, **tied to the person and visible to Staff per person**, kept [13 months], withdrawable at any time. Basis: consent. Collectors: given through **Analyse** in the app. Waitlist signups: given with the signup, confirmed from the mail; withdrawn by unsubscribing (lawyer to confirm). The app section also covers PostHog under the same Analyse consent (ADR-0078).
7. **Hvem der modtager data:** processors [verify each, with region and data processing agreement]: Hetzner (servers), Cloudflare (network, storage), Amazon Web Services SES (mail). Later: listmonk, self-hosted; PostHog (EU) with the app section. No sale of data.
8. **Overførsel uden for EU/EØS:** [verify per processor; name the safeguard and how to get a copy].
9. **Dine rettigheder:** access, correction, deletion, restriction, objection (including to direct marketing and profiling), portability, withdrawal at any time without affecting earlier processing.
10. **Klage:** Datatilsynet, Carl Jacobsens Vej 35, 2500 Valby, dt@datatilsynet.dk.
11. **Skal du give oplysningerne?** No; without an e-mail we cannot write to you. No automated decisions with legal effect.
12. **Alder:** newsletter from 13 years.
13. **Ændringer:** date and version; a new purpose is announced first, and new marketing categories need new consent.
