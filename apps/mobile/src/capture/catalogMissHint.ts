import type { VisionJobResponse } from "@kit/api-contract";
import { copy } from "@/locales";

/** Picks the editable side hint from a catalogMiss job (club or national team). */
export function resolveVisionCatalogMissHint(job: VisionJobResponse): string | null {
  return job.nationalTeamHint ?? job.clubHint ?? null;
}

/** Banner copy for catalogMiss with an optional model hint. */
export function formatCatalogMissBannerMessage(hint: string | null): string {
  if (hint) {
    return copy.catalog.miss.banner(hint);
  }
  return copy.catalog.miss.bannerUnknown;
}

/** Shorter in-sheet copy when the club picker is open. */
export function formatCatalogMissSheetMessage(hint: string | null): string {
  if (hint) {
    return copy.catalog.miss.sheet(hint);
  }
  return copy.catalog.miss.sheetUnknown;
}
