# 09 · Search belongs to one table, and loading is not empty

Status: draft
Blocked by: 04, 05, 06, 07, 08
write-scope: apps/admin/src/**
Stories: 14, 15, 16, 17, 18

## What to build
Search is debounced and a stale answer is dropped. Each table owns its search; a table without server search shows no field. Table, tab, page, search and filters live in the URL. Drills show loading.

## Acceptance criteria
- [ ] Typing sends one request after a pause; a slower earlier answer never replaces a later one.
- [ ] A Master Data search is not applied on User Data.
- [ ] Auth events, detections and the Vision tables show no search field.
- [ ] Back and refresh return the same table, page, search and filters; changing search or filters returns to page one with one request.
- [ ] No drill shows its empty state while loading, and moving kit to kit never shows the wrong kit.

## Seams
Behaviour tests of one shared list hook with a fake API.
