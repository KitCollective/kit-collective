import type { NotificationPrefs, NotificationPrefsUpdate } from "@kit/api-contract";
import { copy } from "@/locales";
import type { PushState } from "@/notify/push-device";

type PushTopic = keyof NotificationPrefs["push"];
type MailTopic = keyof NotificationPrefs["email"];

export type NotificationSwitch = {
  on: boolean;
  disabled: boolean;
  /** Topic and channel, for screen readers. */
  label: string;
  testID: string;
};

export type NotificationTopicRow = {
  key: string;
  title: string;
  push: (NotificationSwitch & { topic: PushTopic }) | null;
  mail: (NotificationSwitch & { topic: MailTopic }) | null;
};

export type NotificationSection = { title: string; rows: NotificationTopicRow[] };

type Topic = { key: string; title: string; push?: PushTopic; mail?: MailTopic };

function topics(): Array<{ title: string; topics: Topic[] }> {
  const words = copy.settings.notificationList;
  return [
    {
      title: words.trade,
      topics: [
        { key: "bids", title: words.bids, push: "bids", mail: "bids" },
        { key: "messages", title: words.messages, push: "messages", mail: "messages" },
      ],
    },
    {
      title: words.wishes,
      topics: [
        { key: "wishMatches", title: words.wishMatches, push: "wishMatches", mail: "wishMatches" },
        { key: "favoriteOpened", title: words.favoriteOpened, push: "favoriteOpened" },
      ],
    },
    { title: words.fromKit, topics: [{ key: "news", title: words.news, mail: "news" }] },
  ];
}

/**
 * The rows of Notifikationer. A push switch says what reaches this phone: without the Collector's
 * yes it stands off, and while the phone blocks push it shows the stored choice but cannot be moved.
 */
export function buildNotificationSections(
  prefs: NotificationPrefs,
  push: PushState,
): NotificationSection[] {
  const words = copy.settings.notificationList;
  const control = (title: string, channel: string, on: boolean, disabled: boolean, id: string) => ({
    on,
    disabled,
    label: `${title}, ${channel}`,
    testID: id,
  });

  return topics().map((section) => ({
    title: section.title,
    rows: section.topics.map((topic) => ({
      key: topic.key,
      title: topic.title,
      push: topic.push
        ? {
            topic: topic.push,
            ...control(
              topic.title,
              words.push,
              push !== "off" && push !== "unavailable" && prefs.push[topic.push],
              push === "blocked" || push === "unavailable",
              `notification-push-${topic.key}`,
            ),
          }
        : null,
      mail: topic.mail
        ? {
            topic: topic.mail,
            ...control(
              topic.title,
              words.mail,
              prefs.email[topic.mail],
              false,
              `notification-mail-${topic.key}`,
            ),
          }
        : null,
    })),
  }));
}

export type NotificationPorts = {
  /** The system prompt, this phone, then the Collector's yes. */
  turnPushOn(): Promise<"on" | "offer" | "none">;
  pushState(): Promise<PushState>;
  save(update: NotificationPrefsUpdate): Promise<NotificationPrefs>;
};

/**
 * One push switch moved. The first one turned on asks the phone for permission, and nothing is
 * saved without it; the Collector's other choices then show again. A yes that still leaves the
 * phone unregistered throws, so the switch does not just fall back without a word.
 */
export async function changePushSwitch(
  { topic, on, push }: { topic: PushTopic; on: boolean; push: PushState },
  ports: NotificationPorts,
): Promise<{ push: PushState; prefs: NotificationPrefs | null }> {
  if (on && push === "off" && (await ports.turnPushOn()) !== "on") {
    const state = await ports.pushState();
    if (state === "off") {
      throw new Error("push could not be turned on");
    }
    return { push: state, prefs: null };
  }
  const prefs = await ports.save({ push: { [topic]: on } });
  return { push: on ? "on" : push, prefs };
}
