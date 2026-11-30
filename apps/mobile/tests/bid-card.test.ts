import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { bidCardAmountTypography } from "../src/components/bid-card-amount";

const bidCardPath = join(__dirname, "../src/inbox/bid-card.tsx");
const conversationViewPath = join(__dirname, "../src/components/conversation-view.tsx");
const localePath = join(__dirname, "../src/locales/da/inbox.ts");

describe("bidCardAmountTypography", () => {
  it("uses mono 20px with 24 line-height per design lock", () => {
    expect(bidCardAmountTypography()).toEqual({
      fontSize: 20,
      lineHeight: 24,
    });
  });
});

describe("BidCard (Revision 2026-10-10, KIT-297)", () => {
  it("renders from the thread view-model, with Accepter and Afvis only when incomingPending", () => {
    const source = readFileSync(bidCardPath, "utf8");
    const view = readFileSync(conversationViewPath, "utf8");

    expect(source).toMatch(/BidCardState/);
    expect(source).toMatch(/incomingPending: boolean/);
    expect(source).toMatch(/\{incomingPending \? \(/);
    expect(view).toMatch(/const incomingPending = item\.card\.actions === "answer"/);
    expect(source).toMatch(/accessibilityLabel=\{spokenName\}/);
    expect(source).toMatch(/label=\{copy\.inbox\.bidCard\.accept\}/);
    expect(source).toMatch(/label=\{copy\.inbox\.bidCard\.decline\}/);
    expect(source).toMatch(/label=\{copy\.inbox\.bidCard\.sendNewBid\}/);
    const locale = readFileSync(localePath, "utf8");
    expect(locale).toContain('accept: "Accepter"');
    expect(locale).toContain('decline: "Afvis"');
    expect(locale).toContain('sendNewBid: "Send nyt bud"');
    expect(source).toMatch(/spokenName=\{card\.accessibility\.accept\}/);
    expect(source).toMatch(/spokenName=\{card\.accessibility\.decline\}/);
    expect(source).toMatch(/spokenName=\{card\.accessibility\.sendNewBid\}/);
  });

  it("opens Send bud with the thread it was tapped in as returnTo (KIT-413)", () => {
    const source = readFileSync(bidCardPath, "utf8");

    expect(source).toContain("usePathname");
    expect(source).toMatch(/onNavigate\(sendBidHrefReturningTo\(sendNewBidHref, pathname\)\)/);
  });

  it("prints the amount, not in bidCardAmountTypography", () => {
    const source = readFileSync(bidCardPath, "utf8");

    expect(source).not.toMatch(/bidCardAmountTypography/);
    expect(source).toMatch(
      /<Text variant="numberXl">\{copy\.inbox\.amount\(card\.amount\)\}<\/Text>/,
    );
    expect(readFileSync(localePath, "utf8")).toMatch(
      /amount: \(amount: number \| string\) => `\$\{amount\} kr`/,
    );
  });

  it("leads with the jersey photo, aligned by the view-model", () => {
    const source = readFileSync(bidCardPath, "utf8");

    expect(source).toMatch(/<JerseyPhoto/);
    expect(source).toMatch(/bidCardStyle\(useKitTheme\(\), \{ align: card\.align/);
  });
});

describe("ConversationView (Revision 2026-10-10, KIT-297)", () => {
  it("wires accept and decline through respondBid", () => {
    const source = readFileSync(conversationViewPath, "utf8");

    expect(source).toMatch(/respondBid/);
    expect(source).toMatch(/handleRespondBid/);
  });

  it("builds the column from the thread view-model and never renders a system line as a bubble", () => {
    const source = readFileSync(conversationViewPath, "utf8");

    expect(source).toMatch(/threadItems\(detail\)/);
    expect(source).not.toMatch(/buildTimeline/);
    expect(source).toMatch(/item\.type === "system"[\s\S]*?testID="thread-system-line"/);
  });

  it("shows a 32px round initial in the header and reloads on focus", () => {
    const source = readFileSync(conversationViewPath, "utf8");
    const header = readFileSync(join(__dirname, "../src/inbox/conversation-chrome.tsx"), "utf8");

    expect(header).toMatch(/<Avatar name=\{handle\} label=\{handle\} size="sm" \/>/);
    expect(source).toMatch(/<ConversationHeader[\s\S]*?handle=\{detail\.peerHandle\}/);
    expect(source).toMatch(/useFocusEffect/);
  });
});
