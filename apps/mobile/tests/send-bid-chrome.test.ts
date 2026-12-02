import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { tabBarContentInset } from "../src/components/tab-bar-metrics";
import { buildTheme } from "../src/kit-theme/theme";
import { copy } from "../src/locales";
import { sendBidDockBottomPadding } from "../src/search/send-bid-layout";

const { space } = buildTheme({ scheme: "light", reduceMotion: false });

const screenPath = join(__dirname, "../app/(tabs)/search/send-bid/[jerseyId].tsx");
const dockPath = join(__dirname, "../src/search/search-dock.tsx");

function readScreen(): string {
  return readFileSync(screenPath, "utf8");
}

describe("send bid dock layout (KIT-270)", () => {
  it("clears the native tab bar while the number pad is closed", () => {
    expect(sendBidDockBottomPadding(false, 34)).toBe(tabBarContentInset(34));
    expect(sendBidDockBottomPadding(false, 83)).toBe(tabBarContentInset(83));
  });

  it("sits flush on the number pad while it is open", () => {
    expect(sendBidDockBottomPadding(true, 34)).toBe(space.sm);
    expect(sendBidDockBottomPadding(true, 83)).toBe(space.sm);
    expect(sendBidDockBottomPadding(true, 34, false)).toBe(space.sm);
  });

  it("adds no Tab bar inset while the number pad is closed and the Tab bar is hidden", () => {
    expect(sendBidDockBottomPadding(false, 34, false)).toBe(34);
    expect(sendBidDockBottomPadding(false, 0, false)).toBe(space.lg);
  });

  it("keeps the Tab bar inset when the Tab bar shows", () => {
    expect(sendBidDockBottomPadding(false, 34, true)).toBe(tabBarContentInset(34));
  });
});

describe("send bid screen chrome (KIT-270)", () => {
  it("lifts the dock above the number pad", () => {
    expect(readScreen()).toContain("<DockedBody");
    expect(readFileSync(dockPath, "utf8")).toMatch(
      /behavior=\{Platform\.OS === "ios" \? "padding" : undefined\}/,
    );
  });

  it("shows no large photo, so Dit bud clears the tab bar on open", () => {
    const source = readScreen();

    expect(source).not.toMatch(/aspectRatio:\s*4\s*\/\s*5/);
  });

  it("keeps the submit Button outside the scroll body", () => {
    const source = readScreen();
    const scrollClose = source.indexOf("</SearchScroll>");
    const submit = source.indexOf('testID="bid-submit"');

    expect(scrollClose).toBeGreaterThan(-1);
    expect(submit).toBeGreaterThan(scrollClose);
  });

  it("opens the number pad from the start with the shared amount field", () => {
    const source = readScreen();

    expect(source).toContain("<AmountField");
    expect(source).toMatch(/\bautoFocus\b/);
  });

  it("gives the number pad a Færdig control that dismisses it, while it is open", () => {
    const source = readScreen();

    // The shared field takes no input accessory, so the control sits in the header.
    expect(source).toMatch(/keyboardVisible\s*\? \{[\s\S]*?testID: "bid-keyboard-done"/);
    expect(source).toContain("label: copy.search.bid.keyboardDone");
    expect(copy.search.bid.keyboardDone).toBe("Færdig");
    expect(source).toContain("onPress: Keyboard.dismiss");
    expect(source).toContain("<SearchScroll dismissKeyboardOnDrag>");
  });

  it("shows a failed send above the button and keeps the amount", () => {
    const source = readScreen();

    expect(source).toContain("sendBidNotice(");
    expect(source.indexOf("<SendBidNotice")).toBeLessThan(source.indexOf('testID="bid-submit"'));
    expect(source).not.toMatch(/setAmount\(""\)/);
  });

  it("never adds a Tab bar inset: Send bud is below a root place", () => {
    const source = readScreen();

    expect(source).toContain("sendBidDockBottomPadding(keyboardVisible, insets.bottom, false)");
  });

  it("hands the sent bid to the detail for the Toast, then goes back", () => {
    const source = readScreen();

    expect(source).toContain("rememberBidSent");
    expect(source.indexOf("rememberBidSent")).toBeLessThan(source.indexOf("router.back()"));
  });

  it("returns to the thread named by returnTo, else goes back (KIT-413)", () => {
    const source = readScreen();

    expect(source).toMatch(/const \{ jerseyId, returnTo \} = useLocalSearchParams/);
    expect(source).toContain("sendBidExit(returnTo)");
    expect(source).toContain('exit.kind === "back"');
    expect(source).toContain("router.navigate(exit.href as Href)");
    // The Toast handoff belongs to the back branch only: the thread has no detail waiting for it.
    expect(source.indexOf('exit.kind === "back"')).toBeLessThan(source.indexOf("rememberBidSent("));
    expect(source.indexOf("rememberBidSent(")).toBeLessThan(source.indexOf("router.back();"));
  });

  it("summarises the jersey in a small row", () => {
    const source = readScreen();

    expect(source).toContain("buildSendBidSummary");
    expect(source).toContain("<SendBidSummaryRow");
  });

  it("does not show the last bid or any other collector's amount", () => {
    const source = readScreen();

    expect(source).not.toContain("latestBidAmountDkk");
    expect(source).not.toContain("Seneste bud");
    expect(JSON.stringify(copy.search)).not.toContain("Seneste bud");
  });

  it("remembers the sent-bid Toast only when back lands on this jersey's detail (KIT-291)", () => {
    const source = readScreen();

    expect(source).toContain("sitsDirectlyAboveForeignJerseyOf");
    expect(source).toMatch(/if \(peerJersey && landsOnJerseyDetail\) \{\s+rememberBidSent/);
  });

  it("uses the shared drill header for Back and the title", () => {
    expect(readScreen()).toMatch(/<DrillHeader\s+title=\{copy\.search\.bid\.send\}/);
    expect(copy.search.bid.send).toBe("Send bud");
  });

  it("sends the amount and the note together, and a failed send keeps both", () => {
    const source = readScreen();

    expect(source).toContain("sendBid(accessToken, jerseyId, sendBidRequest(amount, note))");
    expect(source).not.toMatch(/setNote\(""\)/);
  });

  it("brings the number pad back after the note's sheet", () => {
    const source = readScreen();

    expect(source).toContain("amountInput.current?.focus()");
    expect(source).toContain("onModalHide={showNumberPad}");
  });

  it("names the chips for a screen reader", () => {
    expect([-50, 50, 100].map(copy.search.bid.chipName)).toEqual([
      "Træk 50 kr fra",
      "Læg 50 kr til",
      "Læg 100 kr til",
    ]);
    expect([-50, 50, 100].map(copy.search.bid.chip)).toEqual(["− 50", "+ 50", "+ 100"]);
  });

  it("keeps the documented test ids", () => {
    const source = readScreen();

    expect(source).toContain('testID="bid-amount"');
    expect(source).toContain('testID="bid-submit"');
  });
});
