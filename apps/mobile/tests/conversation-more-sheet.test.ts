import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const detailsRoutePath = join(__dirname, "../app/(tabs)/inbox/[conversationId]/details.tsx");
const detailsViewPath = join(__dirname, "../src/components/conversation-details-view.tsx");
const conversationRoutePath = join(__dirname, "../app/(tabs)/inbox/[conversationId]/index.tsx");
const conversationViewPath = join(__dirname, "../src/components/conversation-view.tsx");
const moreSheetsPath = join(__dirname, "../src/inbox/conversation-more-sheets.tsx");

describe("Conversation More Sheet replaces Detaljer (KIT-299)", () => {
  it("has no Detaljer route or view left", () => {
    expect(existsSync(detailsRoutePath)).toBe(false);
    expect(existsSync(detailsViewPath)).toBe(false);

    const route = readFileSync(conversationRoutePath, "utf8");
    expect(route).not.toMatch(/\/details/);
    expect(route).not.toMatch(/ConversationDetailsView/);
  });

  it("opens the More Sheet from the header instead of routing", () => {
    const view = readFileSync(conversationViewPath, "utf8");

    const header = readFileSync(join(__dirname, "../src/inbox/conversation-chrome.tsx"), "utf8");
    expect(header).toMatch(/testID="conversation-more"/);
    expect(view).toMatch(/handleOpenMore/);
    expect(view).not.toMatch(/router\.push\([^)]*details/);
  });

  it("asks in a confirm Sheet before Blokér and Slet samtale run", () => {
    const view = readFileSync(conversationViewPath, "utf8");

    // The More rows only open the confirm; the API calls live in the confirm handler.
    expect(view).toMatch(/chooseMoreAction\("block"\)/);
    expect(view).toMatch(/chooseMoreAction\("delete"\)/);
    expect(view).toMatch(/runConfirmed[\s\S]*blockConversation[\s\S]*hideConversation/);
    expect(view).toMatch(/Platform\.OS !== "ios"/);
    expect(view).toMatch(/onModalHide=\{runPendingMoreAction\}/);
  });

  it("shows a danger Banner in the thread column when an action fails", () => {
    const view = readFileSync(conversationViewPath, "utf8");

    expect(view).toMatch(/<Banner variant="error" title=\{moreError\} \/>/);
  });

  it("builds the rows from List row primitives, Slet samtale as destructive", () => {
    const sheets = readFileSync(moreSheetsPath, "utf8");

    expect(sheets).toMatch(/testID="conversation-more-profile"/);
    expect(sheets).toMatch(
      /conversation-more-report[\s\S]*conversation-more-block[\s\S]*conversation-more-delete/,
    );
    // The row reads "Slet samtale", so the danger colour is not the only signal.
    expect(sheets).toMatch(/variant="destructive"[\s\S]*?title=\{more\.rows\.delete\.title\}/);
  });

  it("confirms in a confirm Sheet with the view-model's copy", () => {
    const view = readFileSync(conversationViewPath, "utf8");
    const sheets = readFileSync(moreSheetsPath, "utf8");

    expect(view).toMatch(/<ConversationConfirmSheet[\s\S]*more\.confirm\[confirmKind\]/);
    expect(sheets).toMatch(/variant="confirm"[\s\S]*title=\{copy\.title\}/);
    expect(sheets).toMatch(/testID="conversation-confirm-submit"/);
  });
});
