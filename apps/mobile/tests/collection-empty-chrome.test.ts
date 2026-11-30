import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const collectionPath = join(__dirname, "../app/(tabs)/collection/index.tsx");
const copyPath = join(__dirname, "../src/locales/da/collection.ts");
const captureCopyPath = join(__dirname, "../src/locales/da/capture.ts");
const tabLayoutPath = join(__dirname, "../app/(tabs)/_layout.tsx");
const collectionHeaderPath = join(__dirname, "../src/components/collection-header.tsx");
const sheetPath = join(__dirname, "../src/components/capture-source-sheet.tsx");
const chooserPath = join(__dirname, "../src/capture/capture-chooser.tsx");
const postSavePath = join(__dirname, "../src/components/post-save-sheet.tsx");

describe("Collection empty chrome", () => {
  it("shows the empty rail with two ways to start, from the Samling copy", () => {
    const source = readFileSync(collectionPath, "utf8");
    const copy = readFileSync(copyPath, "utf8");

    expect(copy).toContain('title: "Stativet er tomt"');
    expect(copy).toContain('camera: "Tag billeder"');
    expect(copy).toContain('gallery: "Vælg fra fotos"');
    expect(source).toContain("title={copy.collection.empty.title}");
    expect(source).toContain("label: copy.collection.empty.camera");
    expect(source).toContain("label: copy.collection.empty.gallery");
    expect(source).toContain("collection-empty-camera");
    expect(source).toContain("collection-empty-gallery");
    expect(source).not.toContain("ButtonDock");
  });

  it("offers a retry when the collection cannot be fetched", () => {
    const source = readFileSync(collectionPath, "utf8");

    expect(readFileSync(copyPath, "utf8")).toContain('retry: "Prøv igen"');
    expect(source).toContain("label: copy.collection.error.retry");
    expect(source).toContain("collection-retry");
  });
});

describe("Native tab bar chrome", () => {
  it("renders NativeTabs with the five locked tabs in order", () => {
    const layout = readFileSync(tabLayoutPath, "utf8");

    expect(layout).toContain("NativeTabs");
    expect(layout).not.toContain("FloatingTabBar");
    const order = [...layout.matchAll(/<NativeTabs\.Trigger\s+name="([^"]+)"/g)].map((m) => m[1]);
    expect(order).toEqual(["collection", "inbox", "search", "wishlist", "profile"]);
    // Søg (search) is the center tab.
    expect(order[2]).toBe("search");
    // NativeTabs would inset the first UIScrollView on focus. Outer overviews
    // no longer use PagerView; keep the Trigger opt-out so lists stay manual.
    expect([...layout.matchAll(/disableAutomaticContentInsets/g)]).toHaveLength(5);
    expect([...layout.matchAll(/contentStyle=\{tabContentStyle\}/g)]).toHaveLength(5);
  });

  it("renders tab icons a little under the system SF default", () => {
    const layout = readFileSync(tabLayoutPath, "utf8");
    const icon = readFileSync(join(__dirname, "../src/components/tab-bar-icon.tsx"), "utf8");
    const metrics = readFileSync(join(__dirname, "../src/components/tab-bar-metrics.ts"), "utf8");

    expect(layout).toContain("useTabBarIconSrc");
    expect(icon).toContain("TAB_BAR_ICON_SIZE");
    expect(icon).toContain("Promise.all");
    expect(metrics).toContain("export const TAB_BAR_ICON_SIZE = 22");
  });

  it("pages parent overviews with the finger and keeps drills on the stack", () => {
    const collection = readFileSync(collectionPath, "utf8");
    const inbox = readFileSync(join(__dirname, "../app/(tabs)/inbox/index.tsx"), "utf8");
    const search = readFileSync(join(__dirname, "../app/(tabs)/search/index.tsx"), "utf8");
    const wishlist = readFileSync(join(__dirname, "../app/(tabs)/wishlist/index.tsx"), "utf8");
    const profile = readFileSync(join(__dirname, "../app/(tabs)/profile/index.tsx"), "utf8");
    const jersey = readFileSync(join(__dirname, "../app/(tabs)/collection/[jerseyId].tsx"), "utf8");
    const swipe = readFileSync(join(__dirname, "../src/navigation/place-swipe.ts"), "utf8");
    const layout = readFileSync(tabLayoutPath, "utf8");
    const pager = readFileSync(join(__dirname, "../src/navigation/place-pager.tsx"), "utf8");
    const warmup = readFileSync(join(__dirname, "../src/navigation/place-home-warmup.ts"), "utf8");

    for (const source of [collection, inbox, search, wishlist, profile]) {
      expect(source).toContain("PlacePagerScreen");
    }
    expect(jersey).not.toContain("PlacePagerScreen");
    expect(swipe).toContain("inboxYieldsToPlaceSwipe");
    expect(swipe).toContain("inboxOuterPanShouldActivate");
    expect(layout).toContain("prefetchPlaceOverviews");
    expect(layout).toContain("place-home-warmup");
    expect(pager).toContain("GestureDetector");
    expect(pager).toContain("inboxOuterPanShouldActivate");
    expect(pager).not.toContain("blocksExternalGesture");
    expect(pager).toContain("requireExternalGestureToFail");
    expect(pager).toContain("inboxInnerConsumesSwipe");
    expect(inbox).not.toContain("InboxInnerPager");
    expect(inbox).not.toContain("inboxPagerNative");
    expect(inbox).not.toContain("react-native-pager-view");
    const innerPager = readFileSync(
      join(__dirname, "../src/navigation/inbox-inner-pager.tsx"),
      "utf8",
    );
    expect(innerPager).toContain("inboxOuterPanShouldActivate");
    expect(innerPager).not.toContain("react-native-pager-view");
    expect(pager).toContain("placePagerSnapIndex");
    expect(pager).toContain("placePagerHoldUntilAfterBlur");
    expect(pager).toContain("scheduleOnRN(commitPlace");
    expect(pager).not.toContain("react-native-pager-view");
    expect(pager).toContain("PLACE_ORDER.map");
    expect(pager).not.toContain("setSettling");
    const pagerScreen = readFileSync(
      join(__dirname, "../src/navigation/place-pager-screen.tsx"),
      "utf8",
    );
    expect(pagerScreen).toContain("focused={focused}");
    expect(pagerScreen).toContain("PlaceHomeLiveProvider");
    expect(pager).toContain("withSpring");
    expect(pager).toContain("theme.canvas");
    expect(pagerScreen).toContain("theme.canvas");
    const screenHeader = readFileSync(
      join(__dirname, "../src/components/screen-header.tsx"),
      "utf8",
    );
    expect(screenHeader).toContain("useStableSafeAreaInsets");
    expect(collection).toContain("<Screen>");
    expect(readFileSync(join(__dirname, "../src/ui/layout.tsx"), "utf8")).toContain(
      "useStableSafeAreaInsets",
    );
    expect(warmup).toContain("collection/index");
    expect(warmup).toContain("inbox/index");
    expect(inbox).toContain("usePlaceOverview");
    expect(search).toContain("usePlaceOverview");
  });

  it("uses one stack push animation for in-app drills", () => {
    const collectionLayout = readFileSync(
      join(__dirname, "../app/(tabs)/collection/_layout.tsx"),
      "utf8",
    );
    const profileLayout = readFileSync(
      join(__dirname, "../app/(tabs)/profile/_layout.tsx"),
      "utf8",
    );
    const inboxLayout = readFileSync(join(__dirname, "../app/(tabs)/inbox/_layout.tsx"), "utf8");
    const searchLayout = readFileSync(join(__dirname, "../app/(tabs)/search/_layout.tsx"), "utf8");
    const motion = readFileSync(join(__dirname, "../src/navigation/stack-motion.ts"), "utf8");

    expect(motion).toContain('return reduceMotion ? "fade" : "default"');
    expect(motion).toContain("stackRouteMotion");
    expect(collectionLayout).toContain("stackScreenMotion(reduceMotion)");
    expect(collectionLayout).toContain('name="index" options={{ animation: "none" }}');
    expect(profileLayout).toContain("stackScreenMotion(reduceMotion)");
    expect(profileLayout).toContain('animation: "none"');
    expect(inboxLayout).toContain("stackRouteMotion(route.name, reduceMotion)");
    expect(inboxLayout).toContain("theme.canvas");
    expect(searchLayout).toContain("stackRouteMotion(route.name, reduceMotion)");
    expect(searchLayout).toContain("theme.canvas");
    expect(profileLayout).not.toContain('"fade"');
  });

  it("makes capture the Samling header action, not a tab", () => {
    const layout = readFileSync(tabLayoutPath, "utf8");
    const header = readFileSync(collectionHeaderPath, "utf8");
    const collection = readFileSync(collectionPath, "utf8");

    // Capture is never a tab.
    expect(layout).not.toContain('name="add"');
    expect(layout).not.toContain('name="capture"');
    // It lives as the top-right header button on Samling.
    expect(header).toContain("label: copy.collection.header.add");
    expect(readFileSync(copyPath, "utf8")).toContain('add: "Tilføj trøje"');
    expect(header).toContain('icon: "add"');
    expect(collection).toContain("captureChooser.open()");
    // The bookmark is gone — wishlist is its own tab now.
    expect(header).not.toContain("bookmark-outline");
  });

  it("gives wishlist its own tab screen and moves capture out of the tabs", () => {
    expect(existsSync(join(__dirname, "../app/(tabs)/wishlist/index.tsx"))).toBe(true);
    // Capture flow lives in its own modal group, no longer under (tabs)/add.
    expect(existsSync(join(__dirname, "../app/(capture)/capture.tsx"))).toBe(true);
    expect(existsSync(join(__dirname, "../app/(capture)/confirm.tsx"))).toBe(true);
    expect(existsSync(join(__dirname, "../app/(tabs)/add"))).toBe(false);
  });

  it("opens the capture chooser as a Sheet with two direct-action tiles and a Vision row", () => {
    const sheet = readFileSync(sheetPath, "utf8");

    // The caption comes from the Vision view-model: "… Vision sorterer dem." / "… Du sorterer selv."
    expect(sheet).toContain("sentence={vision.caption}");
    // The sheet never asks single versus bulk: the photo count decides.
    expect(sheet).not.toContain("Op til tre billeder");
    // Tiles are direct actions (role button), not a radio group.
    expect(sheet).toContain('accessibilityRole="button"');
    expect(sheet).toContain("copy.capture.source.options[option.source]");
    expect(sheet).toContain('source: "camera"');
    expect(sheet).toContain('source: "gallery"');
    const captureCopy = readFileSync(captureCopyPath, "utf8");
    expect(captureCopy).toContain('camera: { title: "Tag billeder"');
    expect(captureCopy).toContain('gallery: { title: "Vælg billeder"');
    expect(captureCopy).not.toContain("Op til tre billeder");
    expect(captureCopy).not.toContain("Næste billede");
    expect(captureCopy).not.toContain('"Næste"');
    expect(captureCopy).not.toContain("Vælg en mulighed for at fortsætte.");
    expect(sheet).toContain('icon: "image-outline"');
    expect(sheet).toContain('icon: "camera-outline"');
    // Tapping a tile is the commit — no Næste dock, no preselect, no "vælg en mulighed" caption.
    expect(sheet).toContain("onConfirm(option.source)");
    expect(sheet).not.toContain('label="Næste"');
    expect(sheet).not.toContain('accessibilityRole="radio"');
    expect(sheet).not.toContain("Vælg en mulighed for at fortsætte.");
    // The Vision row: a Switch, the quota line, and the upgrade link once the allowance is spent.
    expect(sheet).toContain("<Switch");
    expect(sheet).toContain("capture-vision-quota");
    expect(sheet).toContain("capture-vision-upgrade");
    // No cross on the sheet; a footer Annuller cancels.
    expect(sheet).toContain("label={copy.capture.common.cancel}");
    expect(captureCopy).toContain('cancel: "Annuller"');
  });

  it("keeps one chooser face for the plus and the post-Save re-entry", () => {
    const chooser = readFileSync(chooserPath, "utf8");
    const postSave = readFileSync(postSavePath, "utf8");

    expect(chooser).toContain("CaptureSourceSheet");
    expect(chooser).toContain("startCaptureFromSource");
    // iOS waits for the Sheet Modal to leave before presenting the system picker.
    expect(chooser).toContain("onModalHide");
    expect(chooser).toContain('Platform.OS === "ios"');
    // Post-Save re-opens the same Sheet instead of a full-screen Add place.
    expect(postSave).toContain("useCaptureChooser");
    expect(postSave).not.toContain('pathname: "/(tabs)/add"');
    expect(existsSync(join(__dirname, "../app/(tabs)/add/index.tsx"))).toBe(false);
  });

  it("routes capture into the (capture) modal group, not the tabs", () => {
    const flow = readFileSync(join(__dirname, "../src/capture/captureSourceFlow.ts"), "utf8");

    expect(flow).toContain('"/(capture)/capture"');
    // Upload billeder routes through the (capture) loading screen (which then lands on
    // /(capture)/confirm) so the collector sees a transition, never the tabs.
    expect(flow).toContain('"/(capture)/loading"');
    expect(flow).not.toContain('"/(tabs)/add');
  });

  it("presents the capture group as a full-screen modal, not an iOS page sheet", () => {
    const root = readFileSync(join(__dirname, "../app/_layout.tsx"), "utf8");

    expect(root).toContain('name="(capture)"');
    expect(root).toContain('presentation: "fullScreenModal"');
    expect(root).not.toContain('presentation: "modal"');
  });
});
