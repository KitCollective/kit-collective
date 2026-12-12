import { describe, expect, it } from "vitest";
import { adminVisionFailedJobListSchema } from "../src/index.js";

const row = {
  jobId: "00000000-0000-4000-9000-000000000001",
  type: "identify",
  code: "http_503",
  attempts: 4,
  createdAt: "2026-12-01T09:00:00.000Z",
  updatedAt: "2026-12-01T09:05:00.000Z",
};

const list = (rows: unknown[]) => ({
  total: rows.length,
  totalAll: rows.length,
  views: { saves: 0, proposals: 0, failed: rows.length },
  rows,
});

describe("adminVisionFailedJobListSchema", () => {
  it("accepts a failed job of each type, with or without a code", () => {
    expect(
      adminVisionFailedJobListSchema.parse(list([row, { ...row, type: "group", code: null }])).rows,
    ).toHaveLength(2);
  });

  it.each([
    ["payload", { identityPhotos: [{ key: "vision-identity/a/0.jpg" }] }],
    ["photoKeys", ["vision-identity/a/0.jpg"]],
    ["model", "gemini"],
    ["userId", "00000000-0000-4000-8000-000000000001"],
  ])("refuses a row that carries %s", (field, value) => {
    expect(
      adminVisionFailedJobListSchema.safeParse(list([{ ...row, [field]: value }])).success,
    ).toBe(false);
  });

  it("refuses a type that is not a queue job type", () => {
    expect(
      adminVisionFailedJobListSchema.safeParse(list([{ ...row, type: "identity" }])).success,
    ).toBe(false);
  });
});
