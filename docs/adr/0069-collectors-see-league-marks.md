# Collectors see league marks

Nicklas decided on 2026-11-28 that Collectors see club and league logos (Trøjerummet, `docs/design-system.md`), and approved on 2026-11-30 that league marks are made visible. ADR-0068 recorded the club and national team half.

`catalog_mark` records `league` as `visibility: public`. `rights` stays `unresolved`, as in ADR-0068: the decision is to show the marks, not a claim that the rights are cleared. Bytes are served by Nest to a signed-in Collector from our object store, on the same route as club marks. Honour trophies, KitPhoto and player portraits are unchanged, and so are Astro and Open Graph.

Status: accepted. Supersedes, for league marks on signed-in app surfaces only, the ADR-0068 statement that league badges are unchanged and the ADR-0002 clause that keeps marks off collector surfaces until rights are cleared.
