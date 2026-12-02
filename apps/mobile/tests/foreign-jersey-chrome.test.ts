import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { buildTheme } from "@/kit-theme/theme";
import { ownBidRowStyle } from "@/search/foreign-jersey-style";
import { copy } from "../src/locales";

const root = join(__dirname, "..");

function read(path: string): string {
  return readFileSync(join(root, path), "utf8");
}

const screen = () => read("app/(tabs)/search/[jerseyId].tsx");

describe("foreign jersey detail screen chrome (KIT-290)", () => {
  it("is one column: the photo pager, no thumb strip, no bottom sheet, no pager dots", () => {
    const source = screen();

    expect(source).toContain("ForeignJerseyPhotos");
    expect(source).not.toContain("JerseyThumbStrip");
    expect(source).not.toContain("bottomSheet");
    expect(source).not.toContain("pagerDot");
  });

  it("drops the closed-bidding helper: a jersey that is not open for bid has no dock", () => {
    expect(screen()).not.toContain("BIDDING_CLOSED_HELPER");
    expect(screen()).not.toContain("Ejer har lukket for bud");
    expect(JSON.stringify(copy.search)).not.toContain("Ejer har lukket for bud");
  });

  it("docks Send bud outside the scroll body, behind the dock state", () => {
    const source = screen();
    const scrollClose = source.indexOf("</SearchScroll>");
    const dock = source.indexOf("<SearchDock");
    const send = source.indexOf('testID="send-bid-open"');

    expect(scrollClose).toBeGreaterThan(-1);
    expect(dock).toBeGreaterThan(scrollClose);
    expect(send).toBeGreaterThan(dock);
    expect(source).toContain("peerJerseyDockState");
    expect(source).toContain("/(tabs)/search/send-bid/");
  });

  it("reloads the jersey on every focus, so a sent bid shows the own bid row (KIT-291)", () => {
    const source = screen();

    expect(source).toContain("useFocusEffect");
    expect(source).toContain("fetchPeerJersey");
    expect(source).toContain("myPendingBid: peerJersey.myPendingBid");
  });

  it("docks the own bid row, not Send bud, and opens the thread of that Bud (KIT-291)", () => {
    const source = screen();
    const scrollClose = source.indexOf("</SearchScroll>");
    const row = source.indexOf("<OwnBidRow");

    expect(row).toBeGreaterThan(scrollClose);
    expect(source).toContain('dockState.kind === "own-pending"');
    expect(source).toContain("/(tabs)/inbox/${dockState.conversationId}");
    // The detail is a modal over the Søg tab; the Søg stack closes before the thread opens.
    expect(source.indexOf("router.dismissAll()")).toBeGreaterThan(-1);
    expect(source.indexOf("router.dismissAll()")).toBeLessThan(
      source.indexOf("router.push(`/(tabs)/inbox/"),
    );
  });

  it("shows the sent-bid Toast once from a handoff, through a host on this screen (KIT-291)", () => {
    const source = screen();

    expect(source).toContain("consumeBidSent");
    expect(source).toContain("<Toast");
    // Every host keeps the locked toastConfig: an error Toast routes to the last mounted host.
    expect(source).toContain("config={{ ...toastConfig, ...bidSentToastConfig }}");
  });

  it("puts the owner row last in the column, after the facts", () => {
    const source = screen();
    const facts = source.indexOf("<ForeignJerseyFacts");

    expect(facts).toBeGreaterThan(-1);
    expect(source.indexOf("<ForeignJerseyOwnerRow")).toBeGreaterThan(facts);
  });

  it("reads no other Collector's bid amount", () => {
    expect(screen()).not.toContain("latestBidAmountDkk");
  });

  it("gives Favorit to the photos through the favorite prop", () => {
    expect(screen()).toContain("favorite={");
  });
});

describe("own bid row and sent-bid Toast chrome (KIT-291)", () => {
  it.each(["light", "dark"] as const)("is a quiet block as high as a Button (%s)", (scheme) => {
    const theme = buildTheme({ scheme, reduceMotion: false });
    const { row } = ownBidRowStyle(theme);

    expect(row.backgroundColor).toBe(theme.color.fillSecondary);
    expect(row.minHeight).toBe(theme.size.button);
    expect(row.borderRadius).toBe(theme.radius.lg);
    expect(read("src/search/own-bid-row.tsx")).toContain("chevron-forward");
  });

  it("shows the sent-bid message in the shared neutral Toast", () => {
    const source = read("src/search/bid-sent-toast.tsx");

    expect(source).toContain("<ToastBody message=");
    expect(source).not.toContain('variant="error"');
    expect(source).not.toContain("Prøv igen");
    expect(source).not.toMatch(/retry/);
  });
});

describe("foreign jersey photos favorite (KIT-290)", () => {
  it("has a Favorit round button between Back and More", () => {
    const source = read("src/search/foreign-jersey-photos.tsx");
    const favorite = source.indexOf('testID="jersey-detail-favorite"');

    expect(source).toContain("copy.search.jersey.removeFavorite");
    expect(source).toContain("copy.search.jersey.saveFavorite");
    expect(copy.search.jersey.removeFavorite).toBe("Fjern favorit");
    expect(copy.search.jersey.saveFavorite).toBe("Gem favorit");
    expect(favorite).toBeGreaterThan(source.indexOf('testID="jersey-detail-back"'));
    expect(favorite).toBeLessThan(source.indexOf('testID="jersey-detail-more"'));
  });

  it("leaves the own detail with Back and More only", () => {
    const source = read("app/(tabs)/collection/[jerseyId].tsx");

    expect(source).not.toContain("favorite=");
  });
});

describe("Avatar sm (KIT-290, KIT-394)", () => {
  it("adds the 44 size with initials in type.label and keeps lg and md", () => {
    const source = read("src/components/avatar.tsx");

    expect(source).toMatch(/AvatarSize = "lg" \| "md" \| "sm"/);
    expect(source).toMatch(/sm:\s*theme\.size\.hitTarget/);
    expect(source).toMatch(/lg:\s*theme\.size\.avatar\.lg/);
    expect(source).toMatch(/md:\s*theme\.size\.row/);
    expect(source).toContain('size === "sm" ? "label" : "headingSm"');
  });
});

describe("foreign jersey route presentation (KIT-290)", () => {
  it("hides the Tab bar by presenting the jersey route as a full-screen modal", () => {
    const source = read("app/(tabs)/search/_layout.tsx");

    expect(source).toContain("name={FOREIGN_JERSEY_ROUTE}");
    expect(source).toContain('presentation: "fullScreenModal"');
  });

  it("names a full-screen presentation for routes above the jersey route", () => {
    const source = read("app/(tabs)/search/_layout.tsx");

    expect(source).toContain("sitsAboveForeignJersey");
    expect(source).toContain("navigation.getState()");
  });

  it("declares the index screen before the jersey route so Søg stays the initial route", () => {
    const source = read("app/(tabs)/search/_layout.tsx");

    expect(source.indexOf('name="index"')).toBeGreaterThan(-1);
    expect(source.indexOf('name="index"')).toBeLessThan(
      source.indexOf("name={FOREIGN_JERSEY_ROUTE}"),
    );
  });
});
