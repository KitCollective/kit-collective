import { pushDataSchema } from "@kit/api-contract";
import { type MailLinkHref, mailLinkStack } from "@/links/mail-link";

export type TappedTarget =
  | { kind: "sorting"; sessionId: string }
  | { kind: "screens"; hrefs: MailLinkHref[] };

/**
 * Where a tapped notification leads, or null when its data names nothing this app opens. A push
 * opens the same screens as the mail button about the same thing.
 */
export function tappedTarget(data: unknown): TappedTarget | null {
  const parsed = pushDataSchema.safeParse(data);
  if (!parsed.success) {
    return null;
  }
  const push = parsed.data;
  switch (push.type) {
    case "sorting-done":
    // Opens the capture session as sorting-done does; leaving with push makes it the rows beat.
    case "jerseys-ready":
      return { kind: "sorting", sessionId: push.sessionId };
    case "conversation":
      return {
        kind: "screens",
        hrefs: mailLinkStack({
          kind: "conversation",
          conversationId: push.conversationId,
          ...(push.messageId ? { messageId: push.messageId } : {}),
        }),
      };
    case "jersey":
      return {
        kind: "screens",
        hrefs: mailLinkStack({ kind: "foreign-jersey", jerseyId: push.jerseyId }),
      };
    case "send-bid":
      return {
        kind: "screens",
        hrefs: mailLinkStack({ kind: "send-bid", jerseyId: push.jerseyId }),
      };
  }
}
