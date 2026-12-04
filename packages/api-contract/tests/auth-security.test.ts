import { describe, expect, it } from "vitest";
import {
  adminDetectionQuerySchema,
  adminSignInQuerySchema,
  authSecurityDetectionsSchema,
} from "../src/index.js";

const detection = {
  id: "550e8400-e29b-41d4-a716-446655440010",
  kind: "credential_stuffing",
  userId: null,
  user: null,
  summary: "Credential stuffing",
  severity: "high",
  state: "open",
  reviewedAt: null,
  detectedAt: "2026-09-01T12:00:00.000Z",
};

describe("authSecurityDetectionsSchema", () => {
  it("accepts Auth security detections for Auth ops", () => {
    const list = {
      total: 1,
      unfilteredTotal: 3,
      facets: { severity: [{ value: "high", count: 1 }], state: [{ value: "open", count: 1 }] },
      rows: [detection],
    };
    expect(authSecurityDetectionsSchema.parse(list)).toEqual(list);
  });

  it("refuses a severity outside the closed list", () => {
    const list = {
      total: 1,
      unfilteredTotal: 1,
      facets: { severity: [], state: [] },
      rows: [{ ...detection, severity: "critical" }],
    };
    expect(authSecurityDetectionsSchema.safeParse(list).success).toBe(false);
  });
});

describe("the Security list queries (ticket 49)", () => {
  it("takes the Sign-ins filters and defaults to the newest first", () => {
    expect(adminSignInQuerySchema.parse({ event: ["login"], method: ["none"] })).toMatchObject({
      event: ["login"],
      method: ["none"],
      sort: "when",
      direction: "desc",
    });
    expect(adminSignInQuerySchema.safeParse({ event: ["signup"] }).success).toBe(false);
    expect(adminSignInQuerySchema.safeParse({ method: ["apple"] }).success).toBe(false);
  });

  it("takes the Detections filters", () => {
    expect(
      adminDetectionQuerySchema.parse({ severity: ["none"], state: ["reviewed"] }),
    ).toMatchObject({
      severity: ["none"],
      state: ["reviewed"],
      sort: "detected",
      direction: "desc",
    });
    expect(adminDetectionQuerySchema.safeParse({ state: ["closed"] }).success).toBe(false);
  });
});
