import { describe, expect, it } from "vitest";
import {
  adminCollectorJerseyDrillSchema,
  adminCollectorJerseyIndexSchema,
  adminCollectorListSchema,
  adminCollectorUserSchema,
  adminRoleUpdateRequestSchema,
  identityRoleErrorSchema,
} from "../src/index.js";

describe("adminCollectorListSchema", () => {
  it("accepts collector rows without passwordHash", () => {
    // The Collectors table's answer since tickets 43 and 44: totals, views, facets, and per row
    // the handle, plan and suspension.
    const list = {
      total: 1,
      totalAll: 1,
      views: { all: 1, plan: 0, suspended: 0 },
      facets: {
        plan: [{ value: "none" as const, count: 1 }],
        country: [{ value: "none", label: null, code: null, count: 1 }],
        role: [{ value: "user" as const, count: 1 }],
      },
      rows: [
        {
          id: "550e8400-e29b-41d4-a716-446655440000",
          email: "collector@example.com",
          role: "user" as const,
          jerseyCount: 2,
          createdAt: "2026-08-23T00:00:00.000Z",
          monogram: "CO",
          handle: "collector",
          plan: null,
          suspended: false,
        },
      ],
    };
    expect(adminCollectorListSchema.parse(list)).toEqual(list);
  });

  it("rejects passwordHash on collector rows", () => {
    expect(() =>
      adminCollectorListSchema.parse({
        total: 1,
        totalAll: 1,
        views: { all: 1, plan: 0, suspended: 0 },
        facets: { plan: [], country: [], role: [] },
        rows: [
          {
            id: "550e8400-e29b-41d4-a716-446655440000",
            email: "collector@example.com",
            role: "user",
            jerseyCount: 0,
            createdAt: "2026-08-23T00:00:00.000Z",
            monogram: "CO",
            handle: "collector",
            plan: null,
            suspended: false,
            passwordHash: "secret",
          },
        ],
      }),
    ).toThrow();
  });
});

describe("adminCollectorJerseyIndexSchema", () => {
  it("accepts the data table's rows with the owner, visibility and Hidden by Staff (ticket 46)", () => {
    const list = {
      total: 1,
      totalAll: 3,
      facets: {
        visibility: [{ value: "visible" as const, count: 1 }],
        state: [{ value: "hidden" as const, count: 1 }],
      },
      rows: [
        {
          id: "550e8400-e29b-41d4-a716-446655440001",
          userId: "550e8400-e29b-41d4-a716-446655440000",
          userEmail: "collector@example.com",
          userHandle: "collector",
          userRole: "user" as const,
          clubLabel: "FC Copenhagen",
          seasonLabel: "2024/25",
          type: "home" as const,
          visibility: "visible" as const,
          hiddenByStaff: true,
          createdAt: "2026-08-23T00:00:00.000Z",
        },
      ],
    };
    expect(adminCollectorJerseyIndexSchema.parse(list)).toEqual(list);
  });
});

describe("adminCollectorJerseyDrillSchema", () => {
  it("accepts admin photo paths", () => {
    const drill = {
      id: "550e8400-e29b-41d4-a716-446655440001",
      clubLabel: "FC Copenhagen",
      seasonLabel: "2024/25",
      type: "home" as const,
      size: "m" as const,
      condition: 7 as const,
      photos: [
        {
          id: "550e8400-e29b-41d4-a716-446655440002",
          role: "front" as const,
          photoPath:
            "/admin/collectors/550e8400-e29b-41d4-a716-446655440000/jerseys/550e8400-e29b-41d4-a716-446655440001/photos/550e8400-e29b-41d4-a716-446655440002",
        },
      ],
      hiddenByStaff: null,
    };
    expect(adminCollectorJerseyDrillSchema.parse(drill)).toEqual(drill);
  });
});

describe("adminRoleUpdateRequestSchema", () => {
  it("accepts role updates", () => {
    expect(adminRoleUpdateRequestSchema.parse({ role: "admin" })).toEqual({ role: "admin" });
  });
});

describe("identityRoleErrorSchema", () => {
  it("accepts stable role guard errors", () => {
    const error = {
      code: "SELF_DEMOTE" as const,
      message: "You cannot demote your own Staff access.",
    };
    expect(identityRoleErrorSchema.parse(error)).toEqual(error);
  });
});

describe("adminCollectorUserSchema", () => {
  it("accepts a collector user drill", () => {
    const user = {
      id: "550e8400-e29b-41d4-a716-446655440000",
      email: "collector@example.com",
      role: "user" as const,
      jerseyCount: 0,
      adminCount: 1,
      createdAt: "2026-08-23T00:00:00.000Z",
      monogram: "CO",
      handle: "collector",
      entitlement: {
        live: false,
        source: null,
        expires: null,
        trialUsed: false,
      },
      suspended: {
        at: "2026-12-02T12:00:00.000Z",
        by: { id: "550e8400-e29b-41d4-a716-446655440001", email: null },
        reason: "Spam in bids",
      },
    };
    expect(adminCollectorUserSchema.parse(user)).toEqual(user);
  });
});
