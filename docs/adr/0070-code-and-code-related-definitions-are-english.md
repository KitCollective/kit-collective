# Code and code-related definitions are English

Nicklas, 2026-11-28. Status: accepted. Terms: `CONTEXT.md`.

The product is Danish-first, and Danish words had spread from the screens into the domain vocabulary, route names, identifiers and docs. English is universal for anyone, person or agent, who reads the code.

## Decision

1. **Code and code-related definitions are English**: identifiers, file, folder and route names, API and database names, testIDs, test titles, comments, domain terms and living docs.
2. **Product copy stays Danish.** What a user sees in the app or in mail does not change, and is quoted exactly where docs or tests name it.
3. **Vendor words keep the vendor's spelling** (`kader`, `erfolge`).
4. **Collector Inbox and Optio Inbox** are two terms: **Inbox** is the collector's messages place, **Optio Inbox** is Optio's page of items waiting on the approver.
5. **No redirects** for old Danish deep links: the app is not launched.

## Term mapping

This note supersedes the Danish term names in earlier ADRs, which are not rewritten.

| Earlier name | Term now |
| --- | --- |
| Samling | Collection |
| Søg | Search |
| Bud, åben for bud | Bid, open for bids |
| Indbakke | Inbox |
| Inbox (Optio) | Optio Inbox |
| Ønske, Ønsker | Wishlist |
| Profil, Peer Profil | Profile, Peer profile |
| Favorit | Favorite |
| Handel | Deal |
| genveje | collection shortcuts |
| stamdata | master data |
| Tjek (draft) | needs-check draft |

## Consequences

- The earlier exemption for shipped Expo route slugs is gone; the guard checks route files too.
- Existing Danish names in code are renamed in separate changes (`.scratch/english-naming/inventory.md`). Until then, code may use a name that this table has replaced.
- Specs under `.scratch/` are frozen history and keep their wording.
