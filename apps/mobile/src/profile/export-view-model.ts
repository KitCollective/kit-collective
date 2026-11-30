import type { CollectionJersey } from "@kit/api-contract";
import { JERSEY_SIZE_LABELS_DA } from "@kit/domain";
import { copy } from "@/locales";

/** How many jerseys the preview of the list shows. */
const PREVIEW_ROWS = 4;

export type ExportPreviewRow = {
  id: string;
  name: string;
  player: string | null;
  size: string;
  condition: string;
  photoPath: string | null;
};

export type ExportPreview = {
  title: string;
  rows: ExportPreviewRow[];
  /** Null when every jersey is in the preview. */
  more: string | null;
};

function previewRow(jersey: CollectionJersey): ExportPreviewRow {
  const player = [jersey.playerLabel, jersey.playerNumber].filter((part) => part != null);
  const photo = jersey.photos.find((item) => item.role === "front") ?? jersey.photos[0];
  return {
    id: jersey.id,
    name: `${jersey.clubLabel ?? jersey.nationalTeamLabel ?? ""} ${jersey.seasonLabel}`.trim(),
    player: player.length > 0 ? player.join(" ") : null,
    size: copy.settings.exportScreen.size(JERSEY_SIZE_LABELS_DA[jersey.size]),
    condition: copy.settings.exportScreen.condition(jersey.condition),
    photoPath: photo?.photoUrl ?? null,
  };
}

/** The date on the list, as the file writes it. */
export function exportDate(date: Date): string {
  return new Intl.DateTimeFormat("da-DK", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(date);
}

export function exportPreview(jerseys: CollectionJersey[]): ExportPreview {
  const more = jerseys.length - PREVIEW_ROWS;
  return {
    title: copy.settings.exportScreen.heading(jerseys.length),
    rows: jerseys.slice(0, PREVIEW_ROWS).map(previewRow),
    more: more > 0 ? copy.settings.exportScreen.more(more) : null,
  };
}
