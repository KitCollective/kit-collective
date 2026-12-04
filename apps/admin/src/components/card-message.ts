import { type RefObject, useEffect } from "react";

/** The one message a sign-in, reset or verify card shows, and the field it is about (if any). */
export type CardMessage = {
  text: string;
  tone: "error" | "warning";
  field: string | null;
};

/** The id of the one message element; it sits above the fields (Admin 2.0 · Login and reset). */
export const CARD_MESSAGE_ID = "auth-card-message";

export function cardError(text: string, field: string | null = null): CardMessage {
  return { text, tone: "error", field };
}

/** Marks the field the message is about, and names the message as its description. */
export function fieldErrorProps(message: CardMessage | null, id: string) {
  return message?.field === id
    ? { "aria-invalid": true, "aria-describedby": CARD_MESSAGE_ID }
    : { "aria-invalid": undefined, "aria-describedby": undefined };
}

/** Moves focus to the field a new message is about. */
export function useFocusOnMessage(
  message: CardMessage | null,
  form: RefObject<HTMLFormElement | null>,
) {
  useEffect(() => {
    if (message?.field) {
      form.current?.querySelector<HTMLElement>(`#${message.field}`)?.focus();
    }
  }, [message, form]);
}
