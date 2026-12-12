# Vision runs on vision_log as the queue

Nicklas, 2026-12-12 (the ticket ENG-40, its section "Decision (made)": the Vision queue is built on Postgres and BullMQ goes). Written down in ENG-40. Status: accepted. It replaces the Vision part of the jobs lock in `.scratch/Architecture/tech-stack.md` §9 (BullMQ and Redis for Vision); match keeps BullMQ until its own ticket. It follows the pattern ADR-0072 chose for the ingest queue.

Bulk upload from the gallery is the main way into the app, so Vision runs very often. Before this, identity and stack reads went to BullMQ when `REDIS_URL` was set, and otherwise ran in the API process with `setImmediate`: no cap on how many ran at once, and a job waiting there was lost on a restart. The inline endpoints put the photo bytes in the job payload, which sat in Redis when it was there. A grouping step swallowed its errors and left its job `pending`, and nothing ever closed a job that stayed `pending`, so the app could wait on a ghost. Whether staging and production set `REDIS_URL` was not known from the repository.

## Decision

1. **No second system.** A Vision job waits on its own `vision_log` row. New columns: `attempts` (tries made), `next_run_at` (when it may run), `locked_until` (the lease of the worker that runs it), `last_error` (a short code) and `payload` (what to run: photo-store keys and ids). No Redis anywhere in the Vision path.
2. **Claim with a lease.** A worker claims the row that has waited longest with `FOR UPDATE SKIP LOCKED`, sets `locked_until` (5 minutes) and counts a try. Claiming clears `next_run_at`, so a job queued again while it runs (a new batch for a grouping) is claimed again once the run lets it go. A lease that has run out, because the process stopped, makes the job claimable again: a restart loses nothing.
3. **One pool, one size.** Each API process runs one pool for identity reads, stack reads and grouping steps, `VISION_WORKER_CONCURRENCY` at once (default 4). It is per process: two API containers run twice that.
3a. **Two job types inside the one pool.** The type comes from `kind` through one typed mapping, not from a column: `grouping` is the type `group`, `identity` (stack reads included) is the type `identify`. Each type has its own lease, its own count of claimed jobs and an optional limit on how many of it run at once, all set through the queue's options, with no new environment variable. The defaults are the lease above for both and the pool size as the limit, so the queue behaves as it did without types. A claim looks only at the types still under their limit, so a type at its limit never keeps the other from being claimed; the pool size still caps the sum. The claim stays `FOR UPDATE SKIP LOCKED`, and a job whose own lease has run out is claimed again.
4. **Retry every kind the same way.** A failure that may pass (408, 5xx, a timeout, a call that never reached the provider) is tried again after 2 s, 4 s and 8 s, each with ±25% jitter, four tries in all. A failure that will not pass ends the job at once.
5. **402 and 429 pause, they do not spend tries.** When the provider says it is out of credit (402) or busy (429), the process claims nothing for 60 s, the job waits until then, and the try is given back. ENG-41 brings the provider-wide pause and the cost ceiling; until then this pause is per process.
6. **The dead letter is `failed` with a code.** A job that fails its last try ends `failed` with `last_error` set; there is no separate dead status. Codes: `http_<status>`, `timeout`, `network`, `error` (a failure that will not pass) and `stale`. A code is never photo data or model text.
7. **A sweeper closes ghosts.** Once a minute each process closes as `failed` (`stale`) every job still `pending` 30 minutes after it last moved that no live lease holds. A grouping fed in batches that the app never finished ends this way, and so does a row whose work was in Redis or in a process before this queue existed.
8. **Photo bytes never travel in a payload.** The endpoints that receive photos store them in the Vision photo store first (R2, or memory where R2 is not configured) and the row keeps only their keys. A job drops its photos when it ends.
9. **BullMQ leaves Vision.** The Vision processor, its queue registration and the in-process fallback are removed. The Redis connection moves to the match module, which keeps its BullMQ queue until its own ticket.

## Consequences

- Job state, tries and failures are queryable with SQL, as for the ingest queue.
- A restart delays the jobs that were running by up to the lease (5 minutes); jobs that were waiting start at once.
- Without R2 the photo store is memory: a restart there loses the photos of a waiting job, which then ends `failed` (`error`). Staging and production need R2 for the restart guarantee.
- A job retried or paused for 30 minutes is closed as `stale`, so the app always gets an answer.
- On the first deploy, `pending` rows older than 30 minutes are closed as `stale`: their work cannot run again.
- Identity reads sent inline now get four tries, not one.
- The admin Vision page has a read-only view of failed jobs: each job's type, code, tries and when it was queued and failed, the last to fail first. It never shows the payload, photo keys, model text or the Collector, and offers no retry or delete.
