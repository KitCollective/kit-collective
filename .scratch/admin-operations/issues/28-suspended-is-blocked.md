# 28 · A suspended Collector is gone for everyone else

Status: draft
Blocked by: 27
write-scope: apps/api/src/moderation/**, apps/api/src/collection/**, apps/api/src/identity/identity.service.ts, apps/api/src/notify/**, apps/api/src/match/**, apps/api/tests/**, .scratch/admin-operations/**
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
