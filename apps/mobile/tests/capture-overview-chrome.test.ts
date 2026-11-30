import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { copy } from "../src/locales";

const read = (path: string): string => readFileSync(join(__dirname, path), "utf8");

describe("bulk overview wiring", () => {
  const overview = read("../app/(capture)/overview.tsx");
  const layout = read("../app/(capture)/_layout.tsx");
  const saveHook = read("../src/capture/useConfirmSave.ts");
  const collection = read("../app/(tabs)/collection/index.tsx");
  const landing = read("../src/capture/use-capture-landing.ts");

  it("registers the overview route in the capture stack", () => {
    expect(layout).toContain('name="overview"');
  });

  it("gives the overview route a fade under reduced motion, with no travel", () => {
    expect(layout).toMatch(
      /name="overview"\s+options=\{\{ headerShown: false, animation: stackScreenMotion\(reduceMotion\) \}\}/,
    );
  });

  it("runs grouping on the overview and lists tiles from the pure derivation", () => {
    expect(overview).toContain("useConfirmGrouping");
    expect(overview).toContain("bulkOverviewView(state, { readingIds })");
    expect(overview).toContain("<SortingScreen");
    expect(overview).toContain("inboxRow(state)");
    expect(read("../src/capture/sorting-screen.tsx")).toContain('testID="overview-progress"');
    expect(overview).toContain('testID="overview-primary"');
    expect(overview).toContain('testID="overview-tertiary"');
  });

  it("opens a tapped tile where its question is answered, else Confirm", () => {
    expect(overview).toContain("openTile(tile)");
    expect(overview).toContain('pathname: "/(capture)/check"');
    expect(overview).toContain('pathname: "/(capture)/piles"');
    expect(overview).toContain('pathname: "/(capture)/confirm"');
    expect(layout).toContain('name="check"');
    expect(layout).toContain('name="piles"');
  });

  it("applies size and condition to the set and hangs it with one action", () => {
    expect(overview).toContain("applySharedSize(current, value)");
    expect(overview).toContain("applySharedCondition(current, value)");
    expect(overview).toContain("onPress={() => void hangUp()}");
  });

  it("sends Luk, the tertiary button, Android back and any removal through one exit", () => {
    expect(overview).toContain("leaveOverviewSession");
    expect(overview).toContain("useConfirmExit(sessionId, state, isSessionResolved, leaveSession)");
    expect(overview).toContain('BackHandler.addEventListener("hardwareBackPress"');
    expect(overview).toContain('addListener("beforeRemove"');
    expect(read("../app/(capture)/confirm.tsx")).toContain("leaveOverviewSession(sessionId)");
  });

  it("returns to the overview after the last Gem og næste", () => {
    expect(saveHook).toContain('outcome.status === "overview-continue"');
    expect(saveHook).toContain('pathname: "/(capture)/overview"');
    expect(saveHook).toContain("router.dismissTo");
    expect(saveHook).toContain("copy.capture.confirm.saveAndNext");
    expect(copy.capture.confirm.saveAndNext).toBe("Gem og næste");
  });

  it("shows one parked row on Samling, between the header and the crest filter", () => {
    const header = collection.search(/<CollectionHeader\s+count=\{totalJerseyCount\}/);
    const parked = collection.indexOf("<DraftResumeRow />", header);
    const crests = collection.indexOf("<CrestFilterBar", header);
    expect(header).toBeGreaterThan(-1);
    expect(parked).toBeGreaterThan(header);
    expect(crests).toBeGreaterThan(parked);
  });

  it("lands on the overview or Confirm by the pure entry decision", () => {
    expect(landing).toContain("shouldOpenBulkOverview");
    expect(landing).toContain('"/(capture)/overview"');
    expect(landing).toContain('"/(capture)/confirm"');
  });
});
