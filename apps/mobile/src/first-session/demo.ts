import type { KitType } from "@kit/domain";
import { KIT_TYPE_LABELS_DA } from "@kit/domain";
import { BRAND_MOMENTS } from "@/first-session/brand-moments";
import type { DemoExampleId } from "@/first-session/session";

export type DemoRowKey = "club" | "season" | "type";

export const DEMO_ROW_KEYS: readonly DemoRowKey[] = ["club", "season", "type"];

export type ExampleJersey = {
  id: DemoExampleId;
  clubLabel: string;
  seasonLabel: string;
  type: KitType;
};

/**
 * The fixed result the demo plays. The demo never calls Vision or the API:
 * these labels are the whole answer. The club is made up and has no crest.
 */
export const EXAMPLE_JERSEYS: readonly ExampleJersey[] = [
  { id: "example-1", clubLabel: "Eksempel FC", seasonLabel: "2011/12", type: "home" },
  { id: "example-2", clubLabel: "Eksempel FC", seasonLabel: "2006/07", type: "away" },
  { id: "example-3", clubLabel: "Eksempel FC", seasonLabel: "1978/79", type: "home" },
  { id: "example-4", clubLabel: "Eksempel FC", seasonLabel: "1996/97", type: "third" },
  { id: "example-5", clubLabel: "Eksempel FC", seasonLabel: "1985/86", type: "away" },
];

export function exampleById(id: DemoExampleId): ExampleJersey {
  const found = EXAMPLE_JERSEYS.find((jersey) => jersey.id === id);
  if (!found) {
    throw new Error(`Unknown demo example: ${id}`);
  }
  return found;
}

export function demoRowValue(jersey: ExampleJersey, row: DemoRowKey): string {
  switch (row) {
    case "club":
      return jersey.clubLabel;
    case "season":
      return jersey.seasonLabel;
    case "type":
      return KIT_TYPE_LABELS_DA[jersey.type];
  }
}

/**
 * Measured Vision time in whole seconds, from real runs on the eval set.
 * `null` until measured: the counter stays hidden (design lock: a shown time
 * must be measured, never chosen).
 */
export const DEMO_MEASURED_SECONDS: number | null = null;

export function demoSecondsLabel(measuredSeconds: number | null): string | null {
  if (measuredSeconds === null || !Number.isFinite(measuredSeconds) || measuredSeconds <= 0) {
    return null;
  }
  return `Læst på ${measuredSeconds} sek.`;
}

/** Gap between one row resolving and the next. Not in the lock: flagged, provisional. */
export const DEMO_ROW_STEP_MS = 400;

export type DemoTimeline = {
  showsScanLine: boolean;
  /** When each row resolves, in ms from the screen opening, in resolve order. */
  rowAtMs: readonly [number, number, number];
  /** When the last row has resolved. */
  doneAtMs: number;
};

export function demoTimeline(reduceMotion: boolean): DemoTimeline {
  // With the scan line the first row resolves when the first pass ends.
  const firstRowAt = reduceMotion ? DEMO_ROW_STEP_MS : BRAND_MOMENTS.visionAtWork.scanPassMs;
  const rowAtMs: [number, number, number] = [
    firstRowAt,
    firstRowAt + DEMO_ROW_STEP_MS,
    firstRowAt + DEMO_ROW_STEP_MS * 2,
  ];
  return { showsScanLine: !reduceMotion, rowAtMs, doneAtMs: rowAtMs[2] };
}

/** Rows resolved `elapsedMs` after the screen opened, one at a time. */
export function demoResolvedRows(timeline: DemoTimeline, elapsedMs: number): DemoRowKey[] {
  return DEMO_ROW_KEYS.filter((_, index) => elapsedMs >= (timeline.rowAtMs[index] ?? Infinity));
}
