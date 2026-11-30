import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { tabBarHidden } from "@/navigation/tab-bar-visibility";

describe("tabBarHidden", () => {
  it.each(["collection", "inbox", "search", "wishlist", "profile"])(
    "shows the Tab bar on the %s root",
    (place) => {
      expect(tabBarHidden(["(tabs)", place])).toBe(false);
    },
  );

  it.each([
    [["(tabs)", "inbox", "[conversationId]"]],
    [["(tabs)", "inbox", "peer", "[handle]"]],
    [["(tabs)", "collection", "[jerseyId]"]],
    [["(tabs)", "search", "club", "[clubId]"]],
    [["(tabs)", "profile", "indstillinger"]],
  ])("hides it below a root: %j", (segments) => {
    expect(tabBarHidden(segments)).toBe(true);
  });

  it("hides it on a view pushed on a root route, like Se alle on Søg", () => {
    expect(tabBarHidden(["(tabs)", "search"], { shelf: "open-for-bid" })).toBe(true);
    expect(tabBarHidden(["(tabs)", "search"], {})).toBe(false);
    expect(tabBarHidden(["(tabs)", "inbox"], { shelf: "open-for-bid" })).toBe(false);
  });

  it("says nothing about screens outside the tabs", () => {
    expect(tabBarHidden(["(capture)", "overview", "x"])).toBe(false);
    expect(tabBarHidden([])).toBe(false);
  });

  it("is what the tab layout gives the native bar", () => {
    const layout = readFileSync(join(__dirname, "../app/(tabs)/_layout.tsx"), "utf8");
    expect(layout).toContain("hidden={tabBarHidden(segments, params)}");
  });
});
