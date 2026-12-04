# 28 · A suspended Collector is gone for everyone else

Status: merged on development 2026-12-04
Blocked by: 27
write-scope: apps/api/src/moderation/**, apps/api/src/admin/admin-collection.service.ts, apps/api/src/collection/**, apps/api/src/identity/identity.service.ts, apps/api/src/notify/**, apps/api/src/match/**, apps/api/tests/**, .scratch/admin-operations/**
Stories: 41 (others), 42 (mail, push, Bids)

## What to build
For other Collectors a suspended Collector works as a blocked one does (ADR-0074, point 4). Suspending declines their pending Bids, and mail and push to and about them stop.

## Acceptance criteria
- [ ] `getBlockedPeerIds` and `isBlocked` treat a suspended User as blocked for every viewer, so Search, Peer profile, UserJersey detail, Wishlist match and the Conversation list leave them out. Each is asserted through a Collector route.
- [ ] Lifting the suspension shows them again; nothing was deleted.
- [ ] Suspending declines every pending Bid they sent or received, with the same decline and mail a Take-down uses; a lift does not reopen them.
- [ ] No mail and no push goes to a suspended User, and no push goes to anyone about their actions, while suspended.

## Seams
HTTP against a real Postgres with the recording mailer and the push gate's fake.

## Notes
- One rule, in the moderation service's two block reads; no second visibility rule (ADR-0074).
- The Bid decline runs in the suspend transaction from 27 if it can; if the decline path cannot share that transaction, say why in the PR.

## State 2026-12-02

Built on 27 (#605), so it carries 21 to 27 until they merge.

One rule in `apps/api/src/moderation/blocked-peers.ts`: `loadBlockedPeerIds` (a block either way, plus every Suspended User but the viewer) and `isBlockedPair` (a block either way, or the peer is Suspended). `ModerationService.getBlockedPeerIds` and `isBlocked` call them, and `MatchService` now calls the same function instead of its own copy of the block read, so Search, the Peer profile, the UserJersey detail, Wishlist Matches and the Conversation list leave a Suspended Collector out, as they do a blocked one. Nothing is deleted, so a lift shows them again.

Bids: `declinePendingBudsOfCollector` declines every pending Bud in a Conversation the Collector is part of, sent or received, inside the suspend transaction from 27; the audit record has `bidsDeclined`. A lift reopens none.

Mail and push: `NotifyService.send` and `prepare` send nothing to the e-mail of a Suspended User, so no mail reaches them but the sign-in code (Nicklas, 2026-12-02): typing it is how a suspended Collector learns that sign-in is refused (ticket 29), and the code route answers the same for any e-mail, so refusing it there would tell anyone that an address is suspended. `PushGate` sends nothing to a Suspended recipient, and its block check already refuses a push whose actor is Suspended.

The criteria say the declined Bids get "the same decline and mail a Take-down uses". They do not get a mail or a push. Every such mail goes between the Suspended Collector and the other side of the Bid: to the Suspended one it is refused by the mail rule, and to the other side it is about the Suspended one, which the block rule refuses (ADR-0074, point 4). The Take-down mail would also say the jersey was deleted, which is not true here. Whether the other side should be told, and in which words, is for Nicklas.

Not covered: the public showcase on the landing page has no viewer, so the block rule cannot apply there, and a Suspended Collector's jerseys still show in it. Favorites do not filter blocked owners today either, so a Favorite on a Suspended Collector's jersey still lists.

Tests: `suspend-others.test.ts` (9: each read before, during and after the suspension; Bids on both sides of a Conversation pair; no mail or push to either side; no mail and no push to them, and no push about them). `suspend-collector.test.ts` checks that a suspended Collector is mailed a code and that the code is refused. 11 mutations, all caught.
