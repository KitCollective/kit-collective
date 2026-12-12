/**
 * What Sam reads from a Socket Mode envelope's payload, and nothing more. The payload is outside
 * input: every field is read as text, and a field that is missing or not text reads as "", which no
 * setting matches, so the envelope is ignored.
 *
 * The id is what the envelope is recorded under in processed_event: the event id for the Events
 * API (a retry carries the same one), the trigger id for a slash command or a click.
 */
import type { ClickEvent, MessageEvent } from "../approval/index.js";

export interface Origin {
  userId: string;
  appId: string;
  teamId: string;
  channelId: string;
}

export type Incoming =
  | { kind: "command"; id: string; origin: Origin; command: string }
  | { kind: "mention"; id: string; origin: Origin; text: string; fromBot: boolean }
  | { kind: "message"; id: string; origin: Origin; event: MessageEvent }
  | { kind: "click"; id: string; origin: Origin; event: ClickEvent; link: boolean }
  | { kind: "other"; id: string };

/** The value at the path, or undefined when any step is not an object or an array. */
function at(value: unknown, ...path: string[]): unknown {
  let current = value;
  for (const key of path) {
    if (typeof current !== "object" || current === null) return undefined;
    current = Reflect.get(current, key);
  }
  return current;
}

/** The text at the path, or "" when it is missing or not text. */
const text = (value: unknown, ...path: string[]): string => {
  const found = at(value, ...path);
  return typeof found === "string" ? found : "";
};

/** A bot wrote it, or a person's token was used through an app. */
function sentByBotOrApp(message: unknown): boolean {
  return (
    text(message, "subtype") === "bot_message" ||
    text(message, "bot_id") !== "" ||
    text(message, "app_id") !== "" ||
    at(message, "bot_profile") !== undefined
  );
}

function eventCallback(payload: unknown): Incoming {
  const id = `slack-event:${text(payload, "event_id")}`;
  const event = at(payload, "event");
  const context = {
    appId: text(payload, "api_app_id"),
    teamId: text(payload, "team_id"),
    channelId: text(event, "channel"),
  };
  const type = text(event, "type");

  if (type === "app_mention") {
    return {
      kind: "mention",
      id,
      origin: { ...context, userId: text(event, "user") },
      text: text(event, "text"),
      fromBot: sentByBotOrApp(event),
    };
  }
  if (type !== "message") return { kind: "other", id };

  // An edit carries the message as it is now; a removal the message as it was. Both count as edited.
  const subtype = text(event, "subtype");
  const message =
    subtype === "message_changed"
      ? at(event, "message")
      : subtype === "message_deleted"
        ? at(event, "previous_message")
        : event;
  const origin = { ...context, userId: text(message, "user") };
  return {
    kind: "message",
    id,
    origin,
    event: {
      kind: "message",
      ...origin,
      ts: text(message, "ts"),
      text: text(message, "text"),
      edited: subtype === "message_changed" || subtype === "message_deleted",
      fromBot: sentByBotOrApp(message),
    },
  };
}

function command(payload: unknown): Incoming {
  return {
    kind: "command",
    id: `slack-command:${text(payload, "trigger_id")}`,
    origin: {
      userId: text(payload, "user_id"),
      appId: text(payload, "api_app_id"),
      teamId: text(payload, "team_id"),
      channelId: text(payload, "channel_id"),
    },
    command: text(payload, "command"),
  };
}

function blockActions(payload: unknown): Incoming {
  const id = `slack-interaction:${text(payload, "trigger_id")}`;
  const actions = at(payload, "actions");
  if (!Array.isArray(actions) || actions.length !== 1) return { kind: "other", id };
  const origin = {
    userId: text(payload, "user", "id"),
    appId: text(payload, "api_app_id"),
    teamId: text(payload, "team", "id"),
    channelId: text(payload, "channel", "id"),
  };
  return {
    kind: "click",
    id,
    origin,
    event: {
      kind: "click",
      ...origin,
      actionId: text(actions, "0", "action_id"),
      value: text(actions, "0", "value"),
    },
    link: text(actions, "0", "url") !== "",
  };
}

/** The envelope's payload as Sam reads it, or undefined when it carries no id to record it under. */
export function parseEnvelope(payload: unknown): Incoming | undefined {
  const type = text(payload, "type");
  const incoming =
    type === "event_callback"
      ? eventCallback(payload)
      : type === "block_actions"
        ? blockActions(payload)
        : text(payload, "command") !== ""
          ? command(payload)
          : undefined;
  if (incoming === undefined || incoming.id.endsWith(":")) return undefined;
  return incoming;
}
