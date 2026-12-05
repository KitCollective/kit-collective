# Apify learns Transfermarkt facts

Fase 0 stamdata for clubs, leagues, seasons, players, and squad numbers comes from Transfermarkt via Apify, not from a licensed match API.

Research (`catalog-seed-sources.md`) forbids Transfermarkt bots: ToS §11.1, reserved TDM, no unofficial API. We still use Apify because we need historical club-season-number depth that Sportmonks/API-Football do not sell cheaply for a Denmark-first catalog. Apify does not change Transfermarkt’s ToS.

Mitigations that stay locked: a separate seed repo (not Nest at request time); facts only (no market value, agent PII, or TM branding); our UUID is PK; their id hangs on `ExternalId`; re-run the mapper, do not reshape Nest.

Status: accepted. Live *transport* (Store actor vs kader HTML) is superseded by ADR-0015. Facts-only, ExternalId, and “not Nest” still hold. Supersedes the seed-sources “do not scrape Transfermarkt” recommendation for this pipeline only.

Superseded in part by ADR-0082: the Apify fetch is removed from the tree.

`tmLogoUrl` as a **persisted product URL** stays dropped. Club crests, league badges, and honour trophies may be stored as **admin-only object-store bytes** (`catalog_mark`, `rights: unresolved`, `visibility: admin_only`) the same way player portraits are — never hot-linked, never on collector / OG surfaces until rights are cleared. (Superseded in part by ADR-0068: signed-in Collectors see club and national team marks.)
