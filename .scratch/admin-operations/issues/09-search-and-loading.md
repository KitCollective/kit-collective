# 09 · Search belongs to one table, and loading is not empty

Status: merged on development 2026-12-02
Blocked by: 04, 05, 06, 07, 08
write-scope: apps/admin/src/**
Stories: 14, 15, 16, 17, 18

## What to build
Search is debounced and a stale answer is dropped. Each table owns its search; a table without server search shows no field. Table, tab, page, search and filters live in the URL. Drills show loading.

## Acceptance criteria
- [x] Typing sends one request after a pause; a slower earlier answer never replaces a later one.
- [x] A Master Data search is not applied on User Data.
- [x] Auth events, detections and the Vision tables show no search field.
- [x] Back and refresh return the same table, page, search and filters; changing search or filters returns to page one with one request.
- [x] No drill shows its empty state while loading, and moving kit to kit never shows the wrong kit.

## Seams
Behaviour tests of one shared list hook with a fake API.

## State 2026-12-01

Built. `useApiResource` is the one read hook: data and error belong to the path they came from, an earlier answer is dropped and its request is stopped. The list pages, Account and the drills use it; the club page keeps its own reads, which already drop an earlier answer.

`HeaderSearch` is rendered by the page that can search, into a place in the header. It waits 300 ms. A table without server search, a drill and the Offer render none, so the header shows no field there. A change of table drops the search.

The address holds table, page, search and filters of both lists, the page of a collector's jerseys, and the tab and season of a club. Typing rewrites the current history entry; a table, page or filter adds one. The Back link of a drill returns to the view the list last had in this shell; after a refresh on the drill the Back link goes to the plain list, the browser's Back still to the view. Signing in again after the session ended returns to the full address.

A list or section that could not be read says "Could not be loaded." instead of its empty state, and an empty search on Users or Jerseys says that nothing matches. These sentences are not in the design lock.

Not covered: a Fetch kits answer that lands after another club was opened is still shown there (ticket 11). Filters stay in the address over a change of table.

Tests in `use-api-resource.test.tsx`, `list-view.test.tsx`, `drill-loading.test.tsx` and `session.test.tsx`. The search step in two older tests now waits for the pause; the one on Auth security was dropped with its field.
