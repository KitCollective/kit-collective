import { type AdminConversationMessages, adminConversationMessagesSchema } from "@kit/api-contract";
import { useState } from "react";
import { apiFetch } from "../api/client.js";
import { useAuth } from "../auth/AuthProvider.js";
import { formatAuthDateTime } from "../pages/auth-event-labels.js";
import { formatBidStatus } from "../pages/conversation-labels.js";
import { Sheet } from "./Sheet.js";
import { useToast } from "./Toast.js";

/**
 * "Open messages" for a reported Conversation (ADR-0075): a Sheet asks for a reason, the API
 * records the read, and the messages show here until Staff leaves the page. Nothing is cached.
 */
export function OpenMessages({
  conversationId,
  names,
}: {
  conversationId: string;
  /** Who sent what, by Collector id. */
  names: ReadonlyMap<string, string>;
}) {
  const { token } = useAuth();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [reading, setReading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [read, setRead] = useState<AdminConversationMessages | null>(null);

  async function confirm() {
    if (!token) {
      return;
    }
    setReading(true);
    setError(null);
    try {
      const body = await apiFetch(`/admin/conversations/${conversationId}/messages`, {
        token,
        method: "POST",
        body: JSON.stringify({ reason: reason.trim() }),
      });
      setRead(adminConversationMessagesSchema.parse(body));
      setOpen(false);
      toast.show({
        message: "Messages opened.",
        audit: {
          action: "conversation.read",
          targetType: "conversation",
          targetId: conversationId,
        },
      });
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Failed to open the messages");
    } finally {
      setReading(false);
    }
  }

  return (
    <>
      {read ? (
        <ol className="message-log" aria-label="Messages">
          {read.messages.map((message) => (
            <li key={message.id} className="message-log-item">
              <p className="type-caption">
                {`${names.get(message.senderId) ?? "—"}, ${formatAuthDateTime(message.createdAt)}`}
              </p>
              <p className="type-body">{messageText(message)}</p>
            </li>
          ))}
        </ol>
      ) : (
        <div className="toolbar toolbar--actions">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => {
              setReason("");
              setError(null);
              setOpen(true);
            }}
          >
            Open messages
          </button>
        </div>
      )}

      <Sheet
        open={open}
        title="Open the messages?"
        description="A report names this conversation. Reading it is recorded in the audit log with your name and the reason."
        confirmLabel="Open messages"
        confirmTone="primary"
        confirming={reading}
        confirmDisabled={reason.trim().length === 0}
        onClose={() => {
          if (!reading) {
            setOpen(false);
          }
        }}
        onConfirm={() => void confirm()}
      >
        {error ? <div className="banner-error">{error}</div> : null}
        <div className="field">
          <label htmlFor="open-messages-reason">Reason</label>
          <textarea
            id="open-messages-reason"
            value={reason}
            maxLength={500}
            rows={3}
            required
            disabled={reading}
            onChange={(event) => setReason(event.target.value)}
          />
        </div>
      </Sheet>
    </>
  );
}

function messageText(message: AdminConversationMessages["messages"][number]): string {
  switch (message.kind) {
    case "bid":
      return `Bid: ${message.bidAmountDkk ?? 0} kr${
        message.bidStatus ? ` · ${formatBidStatus(message.bidStatus)}` : ""
      }`;
    case "image":
      return message.text ? `Photo · ${message.text}` : "Photo";
    case "system":
      return "System message";
    case "text":
      return message.text ?? "";
    default: {
      const exhaustive: never = message.kind;
      return exhaustive;
    }
  }
}
