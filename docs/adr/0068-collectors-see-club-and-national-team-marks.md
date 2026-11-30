# Collectors see club and national team marks

Nicklas decided on 2026-11-28 that Collectors see the Club and NationalTeam mark on their jerseys (Trøjerummet).

`catalog_mark` records it as `visibility: public` for `club` and `national_team`. `rights` stays `unresolved`: the decision is to show the marks, not a claim that the rights are cleared, and buying access to the data does not by itself grant a right to display the marks. If that turns out to matter, set the rows back to `admin_only` and the app shows none.

Bytes are served by Nest to a signed-in Collector from our object store. No Transfermarkt image URL is stored or returned. League badges, honour trophies, KitPhoto and player portraits are unchanged, and so are Astro and Open Graph.

Status: accepted. Supersedes, for club and national team marks on signed-in app surfaces only, the ADR-0002 clause that keeps marks off collector surfaces until rights are cleared.

Superseded in part by ADR-0069: signed-in Collectors also see league marks. Honour trophies, KitPhoto and player portraits are still unchanged.
