import { describe, expect, it } from "vitest";
import { bidCardStyle } from "@/inbox/bid-card-style";
import { chatBubbleStyle } from "@/inbox/chat-bubble-style";
import { conversationViewStyle } from "@/inbox/conversation-view-style";
import { messageComposerStyle } from "@/inbox/message-composer-style";
import { buildTheme } from "@/kit-theme/theme";

const light = buildTheme({ scheme: "light", reduceMotion: false });
const dark = buildTheme({ scheme: "dark", reduceMotion: false });
const both = [
  ["light", light],
  ["dark", dark],
] as const;

describe("bidCardStyle", () => {
  it.each(both)("outlines only a Bud that waits for the Collector (%s)", (_name, theme) => {
    const waiting = bidCardStyle(theme, { align: "start", waiting: true });
    const answered = bidCardStyle(theme, { align: "start", waiting: false });

    expect(waiting.card.borderColor).toBe(theme.color.contentPrimary);
    expect(answered.card.borderColor).toBe(theme.color.borderSubtle);
  });

  it("sits on the sender's side", () => {
    expect(bidCardStyle(light, { align: "start", waiting: false }).card.alignSelf).toBe(
      "flex-start",
    );
    expect(bidCardStyle(light, { align: "end", waiting: false }).card.alignSelf).toBe("flex-end");
  });

  it("keeps one row for who and amount, and the two answers side by side, at usual sizes", () => {
    const usual = bidCardStyle(light, { align: "start", waiting: true });

    expect(usual.card.width).toBe(300);
    expect(usual.amountRow.flexDirection).toBe("row");
    expect(usual.actions.flexDirection).toBe("row");
  });

  it("takes the thread's width and stacks who, amount and answers at large text (rules 5, 6)", () => {
    const large = bidCardStyle(light, { align: "start", waiting: true, largeText: true });

    expect(large.card.width).toBe("100%");
    expect(large.amountRow.flexDirection).toBe("column");
    expect(large.actions.flexDirection).toBe("column");
  });
});

describe("chatBubbleStyle", () => {
  it.each(both)("fills mine dark and theirs quiet (%s)", (_name, theme) => {
    const outgoing = chatBubbleStyle(theme, { role: "outgoing" });
    const incoming = chatBubbleStyle(theme, { role: "incoming" });

    expect(outgoing.bubble.backgroundColor).toBe(theme.color.fillPrimary);
    expect(outgoing.textColor).toBe("contentInverse");
    expect(outgoing.row.alignItems).toBe("flex-end");
    expect(incoming.bubble.backgroundColor).toBe(theme.color.fillSecondary);
    expect(incoming.textColor).toBe("contentPrimary");
    expect(incoming.row.alignItems).toBe("flex-start");
  });
});

describe("messageComposerStyle", () => {
  it.each(both)("fills Send only when there is something to send (%s)", (_name, theme) => {
    const ready = messageComposerStyle(theme, { focused: false, canSend: true });
    const idle = messageComposerStyle(theme, { focused: false, canSend: false });

    expect(ready.send.backgroundColor).toBe(theme.color.fillPrimary);
    expect(ready.sendIconColor).toBe("contentInverse");
    expect(idle.send.backgroundColor).toBe(theme.color.fillSecondary);
    expect(idle.sendIconColor).toBe("contentDisabled");
  });

  it("keeps every control a full hit target", () => {
    const { send, input } = messageComposerStyle(light, { focused: false, canSend: true });

    expect(send.width).toBeGreaterThanOrEqual(light.size.hitTarget);
    expect(send.height).toBeGreaterThanOrEqual(light.size.hitTarget);
    expect(input.minHeight).toBeGreaterThanOrEqual(light.size.hitTarget);
    expect(input).not.toHaveProperty("height");
  });
});

describe("conversationViewStyle", () => {
  it("keeps the system line narrow and centred", () => {
    expect(conversationViewStyle(light).systemLine).toMatchObject({
      alignSelf: "center",
      maxWidth: 300,
    });
  });
});
