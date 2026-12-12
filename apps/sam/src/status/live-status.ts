/**
 * The StatusSource that reads real threads from the T3 hub, read only: list the threads by status
 * and ask the running and waiting ones whether a question is open. Nothing is read from a message,
 * so no message text and no ticket text can reach a card: only a thread's title and its pull request.
 *
 *   Venter på dig        a thread that waits for the product owner, or has an open question
 *   Kører                a thread that starts, runs or is queued
 *   Færdigt siden sidst  a thread that finished since the previous status, with a pull request
 *
 * A hub that does not answer makes read() throw HubUnavailableError: no answer is better than a
 * status that claims nothing runs.
 */
import { createHash } from "node:crypto";
import {
  type DoneEntry,
  type NeedsYouEntry,
  type PullRequest,
  type RunningEntry,
  renderCard,
} from "../cards/index.js";
import type { Clock } from "../clock.js";
import type { Logger } from "../log.js";
import type { Status, StatusSource } from "../slack/status.js";
import type { Json, T3Client, T3Result, ThreadStatus } from "../t3-client/index.js";

const RUNNING_STATUSES: readonly ThreadStatus[] = ["preparing", "queued", "starting", "running"];
/** At most this many threads are asked for open questions per status read. */
const MAX_QUESTION_CHECKS = 20;
const PAGE = 50;
const FIRST_WINDOW_MS = 24 * 60 * 60 * 1000;

export class HubUnavailableError extends Error {
  constructor() {
    super("the T3 hub did not answer the status read");
    this.name = "HubUnavailableError";
  }
}

/** Told after every read whether the hub answered. The hub watch implements it. */
export interface HubObserver {
  observe(answered: boolean): void;
}

interface ThreadRow {
  threadId: string;
  title: string;
  updatedAt: number;
  pullRequest: PullRequest | undefined;
}

function isRecord(value: Json | undefined): value is { readonly [key: string]: Json } {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** A thread's pull request: the open one if there is one, else the first. Title is the thread's. */
function pullRequestOf(
  row: { readonly [key: string]: Json },
  title: string,
): PullRequest | undefined {
  const list = Array.isArray(row.pullRequests) ? row.pullRequests : [];
  const pulls = list.filter(isRecord);
  const pick = pulls.find((pr) => pr.state === "open") ?? pulls[0];
  if (pick === undefined) return undefined;
  const { repository, number } = pick;
  return typeof repository === "string" && typeof number === "number"
    ? { repo: repository, number, title }
    : undefined;
}

/** The threads in a list answer. A row that cannot be read is left out, never thrown over. */
function rowsOf(value: Json): ThreadRow[] {
  const threads = isRecord(value) && Array.isArray(value.threads) ? value.threads : [];
  return threads.flatMap((thread): ThreadRow[] => {
    if (!isRecord(thread) || typeof thread.threadId !== "string") return [];
    const title = typeof thread.title === "string" ? thread.title : "";
    const updated =
      typeof thread.updatedAt === "string" ? Date.parse(thread.updatedAt) : Number.NaN;
    return [
      {
        threadId: thread.threadId,
        title,
        updatedAt: Number.isNaN(updated) ? 0 : updated,
        pullRequest: pullRequestOf(thread, title),
      },
    ];
  });
}

/** An opaque entry id for a card button: the thread id hashed, so a button value names no thread. */
function opaqueId(threadId: string): string {
  return createHash("sha256").update(`sam-t3-thread:${threadId}`).digest("hex").slice(0, 32);
}

/** True when the renderer takes what it is given; it refuses a pull request it cannot link. */
function renders(render: () => unknown): boolean {
  try {
    render();
    return true;
  } catch {
    return false;
  }
}

export function createLiveStatusSource(options: {
  client: T3Client;
  clock: Clock;
  log: Logger;
  observer?: HubObserver;
}): StatusSource {
  const { client, clock, log, observer } = options;
  let lastRead: number | undefined;

  /** The answer of one call, or a throw when the hub did not give one. */
  function value(result: T3Result): Json {
    if (result.ok) return result.value;
    // A hub that answered with an error is still there; only silence counts as not answering.
    observer?.observe(result.failure !== "unreachable" && result.failure !== "timeout");
    throw new HubUnavailableError();
  }

  return {
    async read(): Promise<Status> {
      const now = clock.now().getTime();
      const since = lastRead ?? now - FIRST_WINDOW_MS;

      const [running, waiting, completed] = await Promise.all([
        client.listThreads({ statuses: RUNNING_STATUSES, limit: PAGE }),
        client.listThreads({ statuses: ["waiting"], limit: PAGE }),
        client.listThreads({ statuses: ["completed"], limit: PAGE }),
      ]);
      const runningRows = rowsOf(value(running));
      const waitingRows = rowsOf(value(waiting));
      const completedRows = rowsOf(value(completed));

      // Open questions: only a thread that runs or waits can have one.
      const asked = new Set<string>();
      for (const row of [...waitingRows, ...runningRows].slice(0, MAX_QUESTION_CHECKS)) {
        const pending = value(await client.readPendingRequests(row.threadId));
        if (
          isRecord(pending) &&
          Array.isArray(pending.requestIds) &&
          pending.requestIds.length > 0
        ) {
          asked.add(row.threadId);
        }
      }

      const needsYou = [
        ...waitingRows,
        ...runningRows.filter((row) => asked.has(row.threadId)),
      ].map((row): NeedsYouEntry => {
        const entry: NeedsYouEntry = {
          kind: "your-step",
          id: opaqueId(row.threadId),
          ...(row.pullRequest === undefined ? {} : { pullRequest: row.pullRequest }),
        };
        return renders(() => renderCard("needs-you", { entries: [entry] }))
          ? entry
          : { kind: "your-step", id: entry.id };
      });
      const running_ = runningRows
        .filter((row) => !asked.has(row.threadId))
        .map((row): RunningEntry => {
          const entry: RunningEntry = {
            id: opaqueId(row.threadId),
            ...(row.pullRequest === undefined ? {} : { pullRequest: row.pullRequest }),
          };
          return renders(() => renderCard("running", { entries: [entry] }))
            ? entry
            : { id: entry.id };
        });
      const doneSinceLast = completedRows.flatMap((row): DoneEntry[] => {
        if (row.updatedAt <= since || row.pullRequest === undefined) return [];
        const entry: DoneEntry = { pullRequest: row.pullRequest };
        return renders(() => renderCard("done-since-last", { entries: [entry] })) ? [entry] : [];
      });

      observer?.observe(true);
      lastRead = now;
      // The counts only: no title, no address.
      log.info("t3 status read", {
        needsYou: needsYou.length,
        running: running_.length,
        doneSinceLast: doneSinceLast.length,
      });
      return { needsYou, running: running_, doneSinceLast };
    },
  };
}
