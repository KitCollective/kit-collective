/**
 * The bulk overview as a grid (board Bulk 3): a tile per jersey, a pill only on the ones that
 * need an answer, and one size and condition for all of them. Pure.
 */
import type { JerseyCondition, JerseySize } from "@kit/domain";
import { markPath } from "@/catalog/side-mark";
import { copy } from "@/locales";
import { shortSeason } from "@/profile/profile-view-model";
import { canSave, hasCatalogSide } from "./captureSession";
import type { CaptureJerseyDraft, CaptureSessionState } from "./captureSessionTypes";

/** What a jersey needs from the Collector before it can be hung up, most basic first. */
export type JerseyQuestion = "piles" | "side" | "season" | "type";

export function jerseyQuestion(draft: CaptureJerseyDraft): JerseyQuestion | null {
  if (draft.needsCheck) {
    return "piles";
  }
  if (!hasCatalogSide(draft)) {
    return "side";
  }
  if (!draft.seasonId) {
    return "season";
  }
  return draft.kitTypeSelected ? null : "type";
}

/**
 * A jersey "Hæng N trøjer op" would hang now: named, nothing left to ask, and savable. Samling's
 * "N klar til at hænge op" counts the same.
 */
export function readyToHang(draft: CaptureJerseyDraft): boolean {
  return hasCatalogSide(draft) && jerseyQuestion(draft) === null && canSave(draft);
}

export type BulkTile = {
  draftId: string;
  photoUri: string;
  /** The season under the photo, or what stands in for it. */
  caption: string;
  /** The club or national team, once the jersey has one. */
  crestName: string | null;
  /** Where the side's mark is served; null without a side. */
  crestPath: string | null;
  question: JerseyQuestion | null;
  pill: string | null;
  /** Vision has not finished with this jersey. */
  reading: boolean;
  accessibilityLabel: string;
};

export type BulkOverviewView = {
  title: string;
  tiles: BulkTile[];
  askingLine: string | null;
  firstAsking: { draftId: string; question: JerseyQuestion } | null;
  readingLine: string | null;
  hungLine: string | null;
  dockTitle: string;
  /** What every unsaved jersey has in common; null when they differ or have none. */
  size: JerseySize | null;
  condition: JerseyCondition | null;
  hang: { label: string; enabled: boolean; draftIds: string[] };
};

function front(draft: CaptureJerseyDraft): string {
  const photo = draft.photos.find((entry) => (entry.role ?? "front") === "front");
  return (photo ?? draft.photos[0])?.uri ?? "";
}

function tile(draft: CaptureJerseyDraft, position: number, reading: boolean): BulkTile {
  const crestName = draft.clubLabel ?? draft.nationalTeamLabel;
  const question = reading ? null : jerseyQuestion(draft);
  const caption = draft.seasonLabel
    ? shortSeason(draft.seasonLabel)
    : crestName
      ? copy.capture.bulk.seasonUnknown
      : copy.capture.common.jerseyNumber(position);
  const pill = question ? copy.capture.bulk.pill[question] : null;
  return {
    draftId: draft.id,
    photoUri: front(draft),
    caption,
    crestName,
    crestPath: markPath(draft),
    question,
    pill,
    reading,
    accessibilityLabel: [
      crestName ?? copy.capture.common.jerseyNumber(position),
      draft.seasonLabel,
      reading ? copy.capture.identity.reading : pill,
    ]
      .filter(Boolean)
      .join(", "),
  };
}

function common<T>(values: T[]): T | null {
  const [first] = values;
  return first !== undefined && values.every((value) => value === first) ? first : null;
}

export function bulkOverviewView(
  state: CaptureSessionState,
  { readingIds }: { readingIds: ReadonlySet<string> },
): BulkOverviewView {
  const drafts = state.drafts.filter((draft) => draft.photos.length > 0);
  const tiles = drafts.map((draft, index) => tile(draft, index + 1, readingIds.has(draft.id)));
  const asking = tiles.filter((entry) => entry.question !== null);
  const readingCount = tiles.filter((entry) => entry.reading).length;
  const settled = drafts.filter(
    (draft) => !readingIds.has(draft.id) && jerseyQuestion(draft) === null,
  );
  const hungCount = state.savedDrafts?.length ?? 0;
  const [first] = asking;

  return {
    title: copy.capture.bulk.title(tiles.length),
    tiles,
    askingLine:
      asking.length > 0
        ? copy.capture.bulk.asking(asking.length, common(asking.map((entry) => entry.question)))
        : null,
    firstAsking: first?.question ? { draftId: first.draftId, question: first.question } : null,
    readingLine: readingCount > 0 ? copy.capture.bulk.reading(readingCount) : null,
    hungLine: hungCount > 0 ? copy.capture.bulk.hung(hungCount) : null,
    dockTitle: copy.capture.bulk.sameForAll(settled.length),
    size: common(drafts.map((draft) => (draft.sizeSelected ? draft.size : null))),
    condition: common(drafts.map((draft) => (draft.conditionSelected ? draft.condition : null))),
    hang: {
      label: copy.capture.bulk.hang(settled.length),
      enabled: settled.length > 0 && settled.every(canSave),
      draftIds: settled.map((draft) => draft.id),
    },
  };
}
