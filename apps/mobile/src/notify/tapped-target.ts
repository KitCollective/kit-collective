import { pushDataSchema } from "@kit/api-contract";
import { type MailLinkHref, mailLinkStack } from "@/links/mail-link";

export type TappedTarget =
  | { kind: "sorting"; sessionId: string }
  /** "Dine trøjer er klar": the add flow's stage, opened at its rows (beat 4). */
  | { kind: "stage"; sessionId: string }
  | { kind: "screens"; hrefs: MailLinkHref[] };

/** Where a tapped push about a capture session opens. */
export function captureRoute(target: Extract<TappedTarget, { sessionId: string }>) {
  if (target.kind === "stage") {
    return {
      pathname: "/(capture)/stage" as const,
      params: { sessionId: target.sessionId, opensAt: "rows" as const },
    };
  }
  return { pathname: "/(capture)/overview" as const, params: { sessionId: target.sessionId } };
}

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
      return { kind: "sorting", sessionId: push.sessionId };
    case "jerseys-ready":
      return { kind: "stage", sessionId: push.sessionId };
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
