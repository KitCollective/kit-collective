import { NOTIFICATION_PREFS_DEFAULTS, type NotificationPrefsUpdate } from "@kit/api-contract";
import { describe, expect, it } from "vitest";
import type { PushState } from "../src/notify/push-device";
import {
  buildNotificationSections,
  changePushSwitch,
} from "../src/profile/notifications-view-model";

const rows = (push: PushState, prefs = NOTIFICATION_PREFS_DEFAULTS) =>
  buildNotificationSections(prefs, push).flatMap((section) => section.rows);

const row = (push: PushState, key: string, prefs = NOTIFICATION_PREFS_DEFAULTS) =>
  rows(push, prefs).find((candidate) => candidate.key === key);

describe("Notifikationer", () => {
  it("lists the topics under the board's headings, each with the channels it has", () => {
    const sections = buildNotificationSections(NOTIFICATION_PREFS_DEFAULTS, "on");

    expect(
      sections.map((section) => [
        section.title,
        section.rows.map((item) => [item.title, Boolean(item.push), Boolean(item.mail)]),
      ]),
    ).toEqual([
      [
        "Handel",
        [
          ["Nye bud og svar", true, true],
          ["Beskeder", true, true],
        ],
      ],
      [
        "Ønsker og favoritter",
        [
          ["Et ønske dukker op", true, true],
          ["Favorit åbner for bud", true, false],
        ],
      ],
      ["Fra KitCollective", [["Nyheder og tips", false, true]]],
    ]);
  });

  it("keeps news off until the Collector opts in", () => {
    expect(row("on", "news")?.mail?.on).toBe(false);
  });

  it("names each switch by topic and channel", () => {
    expect(row("on", "bids")?.push?.label).toBe("Nye bud og svar, Push");
    expect(row("on", "bids")?.mail?.label).toBe("Nye bud og svar, Mail");
  });

  it("shows push as off until the Collector has said yes, and mail as stored", () => {
    expect(row("off", "bids")?.push).toMatchObject({ on: false, disabled: false });
    expect(row("off", "bids")?.mail).toMatchObject({ on: true, disabled: false });
  });

  it("shows the stored push choice, locked, while the phone blocks push", () => {
    const prefs = {
      ...NOTIFICATION_PREFS_DEFAULTS,
      push: { ...NOTIFICATION_PREFS_DEFAULTS.push, messages: false },
    };

    expect(row("blocked", "bids", prefs)?.push).toMatchObject({ on: true, disabled: true });
    expect(row("blocked", "messages", prefs)?.push).toMatchObject({ on: false, disabled: true });
    expect(row("blocked", "bids", prefs)?.mail?.disabled).toBe(false);
  });
});

describe("moving a push switch", () => {
  const phone = (answer: "on" | "none", after: PushState = "blocked") => {
    const saved: NotificationPrefsUpdate[] = [];
    let prompts = 0;
    return {
      saved,
      prompts: () => prompts,
      ports: {
        turnPushOn: async () => {
          prompts += 1;
          return answer;
        },
        pushState: async () => after,
        save: async (update: NotificationPrefsUpdate) => {
          saved.push(update);
          return NOTIFICATION_PREFS_DEFAULTS;
        },
      },
    };
  };

  it("asks the phone first when push has not been allowed, then saves the switch", async () => {
    const { ports, saved, prompts } = phone("on");

    const result = await changePushSwitch({ topic: "bids", on: true, push: "off" }, ports);

    expect(prompts()).toBe(1);
    expect(saved).toEqual([{ push: { bids: true } }]);
    expect(result.push).toBe("on");
  });

  it("saves nothing when the phone says no, and shows what the phone now says", async () => {
    const { ports, saved } = phone("none");

    const result = await changePushSwitch({ topic: "bids", on: true, push: "off" }, ports);

    expect(saved).toEqual([]);
    expect(result).toEqual({ push: "blocked", prefs: null });
  });

  it("fails out loud when the phone could not be registered", async () => {
    const { ports, saved } = phone("none", "off");

    await expect(
      changePushSwitch({ topic: "bids", on: true, push: "off" }, ports),
    ).rejects.toThrow();
    expect(saved).toEqual([]);
  });

  it("does not ask again once push is on", async () => {
    const { ports, saved, prompts } = phone("on");

    await changePushSwitch({ topic: "messages", on: false, push: "on" }, ports);

    expect(prompts()).toBe(0);
    expect(saved).toEqual([{ push: { messages: false } }]);
  });
});
