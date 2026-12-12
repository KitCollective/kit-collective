import { describe, expect, it } from "vitest";
import { adminVisionImproveListSchema } from "../src/index.js";

const proposedRow = {
  id: "550e8400-e29b-41d4-a716-446655440100",
  kind: "alias" as const,
  status: "proposed" as const,
  count: 3,
  fingerprint: "alias:club:fck:side",
  suggested: { clubLabel: "FCK" },
  selected: {
    clubId: "550e8400-e29b-41d4-a716-446655440001",
    clubLabel: "F.C. Copenhagen",
  },
  lastSeenAt: "2026-09-15T00:00:00.000Z",
};

/** The list around the rows: counts for the two views and each state (ticket 48). */
const listOf = (rows: unknown[]) => ({
  total: 1,
  totalAll: 1,
  views: { saves: 0, proposals: 1, failed: 0 },
  facets: { status: [{ value: "proposed" as const, count: 1 }] },
  rows,
});

describe("adminVisionImproveListSchema", () => {
  it("accepts proposed rows without visionRaw", () => {
    const list = listOf([proposedRow]);
    expect(adminVisionImproveListSchema.parse(list)).toEqual(list);
  });

  it("rejects visionRaw on an improve row", () => {
    expect(() =>
      adminVisionImproveListSchema.parse(
        listOf([{ ...proposedRow, visionRaw: '{"photo":"base64"}' }]),
      ),
    ).toThrow();
  });
});
