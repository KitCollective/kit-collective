import { describe, expect, it } from "vitest";
import { INBOX_LOADING_SECTIONS, inboxListStyle } from "@/inbox/inbox-list-style";
import { buildInbox, inboxSections } from "@/inbox/inbox-view-model";
import { buildTheme } from "@/kit-theme/theme";

const light = buildTheme({ scheme: "light", reduceMotion: false });

const waitingBid = {
  messageId: "11111111-1111-4111-8111-111111111111",
  conversationId: "22222222-2222-4222-8222-222222222222",
  userJerseyId: null,
  bidderHandle: "sofie.b",
  amountDkk: 550,
  createdAt: "2026-11-29T10:00:00.000Z",
  jersey: { clubLabel: "Arsenal", seasonLabel: "2011/12", type: "home" },
  thumbUrl: null,
};

const conversation = {
  id: "33333333-3333-4333-8333-333333333333",
  peerHandle: "mads_k",
  peerInitial: "M",
  peerAvatarUrl: null,
  latest: { kind: "text" as const, text: "Hej" },
  updatedAt: "2026-11-29T11:00:00.000Z",
  unread: true,
};

const time = () => "2 t";

describe("the Indbakke list", () => {
  it("lists the waiting Buds before the threads", () => {
    const view = buildInbox({ waiting: [waitingBid], conversations: [conversation] }, time);

    expect(inboxSections(view).map((section) => section.key)).toEqual(["waiting", "conversations"]);
  });

  it("leaves out a section with no rows", () => {
    const onlyThreads = buildInbox({ waiting: [], conversations: [conversation] }, time);
    const onlyBids = buildInbox({ waiting: [waitingBid], conversations: [] }, time);

    expect(inboxSections(onlyThreads).map((section) => section.key)).toEqual(["conversations"]);
    expect(inboxSections(onlyBids).map((section) => section.key)).toEqual(["waiting"]);
  });

  it("gives a waiting row its amount to print, and a person row none", () => {
    const view = buildInbox({ waiting: [waitingBid], conversations: [conversation] }, time);

    expect(view.waiting?.rows[0]?.amountLabel).toBe("550 kr");
    expect(view.waiting?.rows[0]?.accessibilityLabel).toContain("1 bud på 550 kr fra sofie.b");
    expect(view.conversations.rows[0]?.amountLabel).toBeNull();
  });
});

describe("the loading Indbakke", () => {
  it("has the shape of the board: two bid rows, then two person rows", () => {
    expect(INBOX_LOADING_SECTIONS).toEqual([
      { key: "waiting", rows: ["bid", "bid"] },
      { key: "conversations", rows: ["person", "person"] },
    ]);
  });

  it("clips the person placeholder to the avatar's circle", () => {
    const { loading } = inboxListStyle(light);

    expect(loading.circle).toMatchObject({
      width: light.size.avatar.md,
      height: light.size.avatar.md,
      borderRadius: light.radius.pill,
      overflow: "hidden",
    });
  });
});
