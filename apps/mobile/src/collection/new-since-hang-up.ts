import type { PromptStore } from "@/profile-prompt/dismissal";

/**
 * What the latest hang-up put in Samling, so those jerseys come first and carry "Ny"
 * (docs/design-system.md, Trøjerummet 5 → Revision 2026-12-03 · Samling 2.1, A "After a
 * hang-up"). One record per Collector, replaced by the next hang-up. Pure over a key-value store.
 *
 * How long "Ny" lasts: until the next visit to Samling after the one where it was first seen.
 * A visit is one focus of the Samling tab: it starts when Samling's screen gains focus (from
 * another tab, or when a capture presented over it closes) and holds while the Collector steps
 * into one of Samling's own sub-pages (a jersey, a side page) and back (`visitOnFocus`). The
 * first visit that reads the record claims it; a later visit clears it.
 */

/** The visit a focus of Samling belongs to: the same one on the way back from a sub-page. */
export function visitOnFocus(
  current: string | null,
  backFromSubPage: boolean,
  newVisitId: () => string,
): string {
  return current !== null && backFromSubPage ? current : newVisitId();
}

type HangUpRecord = {
  jerseyIds: string[];
  hungAt: number;
  /** The visit that first showed these jerseys; null until Samling has been seen. */
  seenInVisit: string | null;
};

const NOTHING_NEW: ReadonlySet<string> = new Set();

export function newSinceHangUpKey(userId: string): string {
  return `kit.newSinceHangUp.${userId}`;
}

/** Only ids the API confirmed as saved. Returns false when storage fails. */
export async function recordHangUp(
  store: PromptStore,
  userId: string,
  jerseyIds: readonly string[],
  hungAt: number,
): Promise<boolean> {
  const record: HangUpRecord | null =
    jerseyIds.length > 0 ? { jerseyIds: [...jerseyIds], hungAt, seenInVisit: null } : null;
  return write(store, userId, record);
}

/** The jerseys to mark "Ny" in this visit. Claims the record on its first visit. */
export async function newIdsForVisit(
  store: PromptStore,
  userId: string,
  visitId: string,
): Promise<ReadonlySet<string>> {
  const record = await read(store, userId);
  if (!record) {
    return NOTHING_NEW;
  }
  if (record.seenInVisit === null) {
    await write(store, userId, { ...record, seenInVisit: visitId });
  } else if (record.seenInVisit !== visitId) {
    await write(store, userId, null);
    return NOTHING_NEW;
  }
  return new Set(record.jerseyIds);
}

async function read(store: PromptStore, userId: string): Promise<HangUpRecord | null> {
  try {
    const raw = await store.get(newSinceHangUpKey(userId));
    if (!raw) {
      return null;
    }
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) {
      return null;
    }
    const ids = "jerseyIds" in parsed && Array.isArray(parsed.jerseyIds) ? parsed.jerseyIds : [];
    const jerseyIds = ids.filter((id): id is string => typeof id === "string");
    if (jerseyIds.length === 0) {
      return null;
    }
    return {
      jerseyIds,
      hungAt: "hungAt" in parsed && typeof parsed.hungAt === "number" ? parsed.hungAt : 0,
      seenInVisit:
        "seenInVisit" in parsed && typeof parsed.seenInVisit === "string"
          ? parsed.seenInVisit
          : null,
    };
  } catch {
    return null;
  }
}

/** A null record is stored as an empty string: the store has no delete. */
async function write(
  store: PromptStore,
  userId: string,
  record: HangUpRecord | null,
): Promise<boolean> {
  try {
    await store.set(newSinceHangUpKey(userId), record ? JSON.stringify(record) : "");
    return true;
  } catch {
    return false;
  }
}
