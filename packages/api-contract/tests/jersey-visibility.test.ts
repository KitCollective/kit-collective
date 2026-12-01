import { describe, expect, it } from "vitest";
import {
  collectionVisibilityPatchSchema,
  JERSEY_VISIBILITIES,
  jerseyVisibilityColumns,
  jerseyVisibilityFromColumns,
} from "../src/collection/visibility.js";

describe("Jersey visibility", () => {
  it("stores each step as one pair of the two columns", () => {
    expect(jerseyVisibilityColumns("private")).toEqual({ private: true, biddingEnabled: false });
    expect(jerseyVisibilityColumns("visible")).toEqual({ private: false, biddingEnabled: false });
    expect(jerseyVisibilityColumns("open_for_bids")).toEqual({
      private: false,
      biddingEnabled: true,
    });
  });

  it("reads each stored pair back as its step", () => {
    for (const visibility of JERSEY_VISIBILITIES) {
      expect(jerseyVisibilityFromColumns(jerseyVisibilityColumns(visibility))).toBe(visibility);
    }
  });

  it("reads private and open for bids together as private", () => {
    expect(jerseyVisibilityFromColumns({ private: true, biddingEnabled: true })).toBe("private");
  });

  it("accepts the three steps and nothing else", () => {
    for (const visibility of JERSEY_VISIBILITIES) {
      expect(collectionVisibilityPatchSchema.parse({ visibility })).toEqual({ visibility });
    }
    expect(collectionVisibilityPatchSchema.safeParse({ visibility: "public" }).success).toBe(false);
    expect(collectionVisibilityPatchSchema.safeParse({}).success).toBe(false);
    expect(
      collectionVisibilityPatchSchema.safeParse({ visibility: "private", private: true }).success,
    ).toBe(false);
  });
});
