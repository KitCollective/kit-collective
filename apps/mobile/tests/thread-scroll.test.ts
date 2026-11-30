import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { isNearEnd, opensAtNewest } from "@/inbox/thread-scroll";
import type { ThreadItem } from "@/inbox/thread-view-model";

const items: ThreadItem[] = [
  { type: "system", id: "a", text: "x" },
  { type: "system", id: "b", text: "y" },
];

describe("opensAtNewest", () => {
  it("shows the newest message when no message was asked for", () => {
    expect(opensAtNewest(items, null)).toBe(true);
  });

  it("stays on the message that was asked for", () => {
    expect(opensAtNewest(items, "a")).toBe(false);
  });

  it("shows the newest message when the one asked for is gone", () => {
    expect(opensAtNewest(items, "missing")).toBe(true);
  });
});

describe("isNearEnd", () => {
  const view = (offsetY: number) => ({
    contentOffset: { y: offsetY },
    layoutMeasurement: { height: 600 },
    contentSize: { height: 2000 },
  });

  it("is true at the end and just above it", () => {
    expect(isNearEnd(view(1400))).toBe(true);
    expect(isNearEnd(view(1360))).toBe(true);
  });

  it("is false once the Collector has scrolled up to read", () => {
    expect(isNearEnd(view(900))).toBe(false);
  });

  it("is true when everything fits on the screen", () => {
    expect(
      isNearEnd({
        contentOffset: { y: 0 },
        layoutMeasurement: { height: 600 },
        contentSize: { height: 200 },
      }),
    ).toBe(true);
  });
});

// The list itself has no seam outside React Native, so its wiring is read from the source.
describe("the thread list", () => {
  const view = readFileSync(join(__dirname, "../src/components/conversation-view.tsx"), "utf8");

  it("follows new content to the end", () => {
    expect(view).toContain("onContentSizeChange={showNewest}");
    expect(view).toContain("onLayout={showNewest}");
  });

  // Asked for in the same pass as the layout, the scroll is dropped on the device.
  it("waits for the next frame before scrolling to the end", () => {
    expect(view).toMatch(/requestAnimationFrame\(\(\) => listRef\.current\?\.scrollToEnd/);
  });

  it("goes to the end again after the Collector sends", () => {
    expect(view).toMatch(/if \(result\.sent\) \{\s*followsNewest\.current = true;/);
  });
});
