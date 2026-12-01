import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/** Wiring that has no other seam: the screen cannot be rendered here. */
const screen = readFileSync(join(__dirname, "../../app/(tabs)/collection/[jerseyId].tsx"), "utf8");

describe("own jersey screen wiring", () => {
  it("has no style sheet and takes nothing from the old theme", () => {
    expect(screen).not.toContain("StyleSheet");
    expect(screen).not.toContain("style=");
    expect(screen).not.toContain("@/theme/tokens");
  });

  it("retries a failed load from the system error state", () => {
    expect(screen).toMatch(/onPress: retryLoad,\s*testID: "jersey-detail-load-retry"/);
  });

  it("saves Jersey visibility from the one control under the title, in one request", () => {
    expect(screen).toContain('testID="jersey-detail-visibility"');
    expect(screen).toContain("onChange={(step) => void visibilityChoices.choose(step)}");
    expect(screen).toContain("visibilityChoices.loaded(step)");
    expect(screen).toMatch(/<JerseyHeader[\s\S]*?\/>\s*<VisibilityControl/);
    expect(screen.match(/patchJerseyVisibility\(/g)).toHaveLength(1);
  });

  it("has no switch for private or open for bids", () => {
    expect(screen).not.toContain("jersey-detail-bidding");
    expect(screen).not.toContain("jersey-detail-private");
    expect(screen).not.toContain("patchJerseyBidding");
    expect(screen).not.toContain("patchJerseyPrivate");
  });

  it("deletes only from the confirm sheet", () => {
    expect(screen.match(/handleDelete\(\)/g)).toHaveLength(1);
    expect(screen).toContain("onConfirm={() => void handleDelete()}");
    expect(screen).toContain('onDelete={() => chooseMoreAction("delete")}');
  });
});

describe("own jersey page text", () => {
  it("shows the photo failure from the locale file", () => {
    expect(screen).toContain("setPhotoError(copy.jerseyDetail.photoAddError)");
  });
});
