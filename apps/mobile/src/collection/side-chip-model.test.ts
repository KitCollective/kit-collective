import { describe, expect, it } from "vitest";
import { sideChipAccessibilityLabel, sidePageHref } from "@/collection/side-chip-model";

describe("side chips", () => {
  it("open the side's page under Samling", () => {
    expect(sidePageHref("2f1c9a3e-club")).toBe("/(tabs)/collection/side/2f1c9a3e-club");
  });

  it("keep a key that is not a plain path segment in one segment", () => {
    expect(sidePageHref("a/b c")).toBe("/(tabs)/collection/side/a%2Fb%20c");
  });

  it("are read with their count", () => {
    expect(
      sideChipAccessibilityLabel({ kind: "side", key: "fck", label: "F.C. København", count: 3 }),
    ).toBe("F.C. København, 3 trøjer");
    expect(sideChipAccessibilityLabel({ kind: "all", key: "all", label: "Alle", count: 1 })).toBe(
      "Alle, 1 trøje",
    );
  });
});
