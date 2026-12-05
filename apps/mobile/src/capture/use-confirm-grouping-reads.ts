/**
 * The server's read of each stack of a grouping job fed in batches (slice 3 of
 * `.scratch/stage-upload-first/spec.md`): the polling response carries `read: { jobId, status }`
 * on every stack the server reads, and `read.jobId` is an ordinary identity job. Pure: the
 * grouping hook keeps the latest groups, the stage asks these which jersey waits for the server
 * and which job holds its suggestions.
 */
import type { VisionGroupingStackRead } from "@kit/api-contract";

export type StackRead = VisionGroupingStackRead;

/** A stack as the polling response gives it. */
export type PolledStack = { photoIds: readonly string[]; read?: StackRead };

/** What the matching needs of the session: the jerseys and their photos' ids. */
type ReadSession = {
  photoIdByUri?: Readonly<Record<string, string>>;
  drafts: readonly {
    id: string;
    photos: readonly { uri: string; photoId?: string | null }[];
  }[];
};

function sameIds(left: readonly string[], right: ReadonlySet<string>): boolean {
  return left.length === right.size && left.every((id) => right.has(id));
}

/**
 * Each jersey's server read, by draft id. A read counts only for the jersey that holds exactly the
 * stack's photos: a jersey whose photos changed on the phone since is read again by the app.
 */
export function draftStackReads(
  state: ReadSession,
  groups: readonly PolledStack[],
): Map<string, StackRead> {
  const reads = new Map<string, StackRead>();
  for (const group of groups) {
    if (!group.read) {
      continue;
    }
    const wanted = new Set(group.photoIds);
    const draft = state.drafts.find((entry) =>
      sameIds(
        entry.photos.map((photo) => photo.photoId ?? state.photoIdByUri?.[photo.uri] ?? photo.uri),
        wanted,
      ),
    );
    if (draft) {
      reads.set(draft.id, group.read);
    }
  }
  return reads;
}

/** No stack's read is pending any more. Earlier shirts (prior groups) carry no read. */
export function stackReadsSettled(groups: readonly PolledStack[]): boolean {
  return groups.every((group) => group.read?.status !== "pending");
}

/** How long the server's reads have stood still: each newly answered read starts the count again. */
export type ReadsWait = { answered: number; quietMs: number };

/**
 * One on-screen poll step of the wait for the server's reads. The app gives up and reads what is
 * left itself only once no read has got an answer for a whole timeout: a server that is slow but
 * moving is waited for, so no stack is read twice.
 */
export function readsQuietMs(
  wait: ReadsWait,
  groups: readonly PolledStack[],
  stepMs: number,
): ReadsWait {
  const answered = groups.filter(
    (group) => group.read !== undefined && group.read.status !== "pending",
  ).length;
  return answered > wait.answered
    ? { answered, quietMs: 0 }
    : { answered: wait.answered, quietMs: wait.quietMs + stepMs };
}

/** Whether any stack carries a server read: the job is one the server reads itself. */
export function serverReadsStacks(groups: readonly PolledStack[]): boolean {
  return groups.some((group) => group.read !== undefined);
}

/**
 * While the server's reads are open, a jersey without an answer from them waits: the stage starts
 * no read of its own for a stack the server reads, or is about to (one still growing).
 */
export function serverReadWaits(
  draftId: string,
  { reads, readsOpen }: { reads: ReadonlyMap<string, StackRead>; readsOpen: boolean },
): boolean {
  if (!readsOpen) {
    return false;
  }
  const status = reads.get(draftId)?.status;
  return status === undefined || status === "pending";
}

/** The identity job that holds the jersey's suggestions, once the server's read has an answer. */
export function serverReadJob(
  draftId: string,
  reads: ReadonlyMap<string, StackRead>,
): string | null {
  const read = reads.get(draftId);
  return read && read.status !== "pending" ? read.jobId : null;
}

/** Changes when a server read gets an answer, so the read queue looks again. */
export function serverReadsKey(reads: ReadonlyMap<string, StackRead>): string {
  return [...reads]
    .filter(([, read]) => read.status !== "pending")
    .map(([draftId]) => draftId)
    .sort()
    .join(",");
}
