import { describe, expect, it } from "vitest";
import { createPushDevice, type PushPermission } from "../src/notify/push-device";
import { captureRoute, tappedTarget } from "../src/notify/tapped-target";

type Phone = {
  permission?: PushPermission;
  answer?: PushPermission;
  pushEnabled?: boolean;
  platform?: "ios" | null;
  tokenFails?: boolean;
  apiDown?: boolean;
};

function phone({
  permission = "granted",
  answer = "granted",
  pushEnabled = true,
  platform = "ios",
  tokenFails = false,
  apiDown = false,
}: Phone = {}) {
  const calls: string[] = [];
  let stored: string | null = null;
  let current = permission;
  const device = createPushDevice({
    native: {
      platform,
      permission: async () => current,
      requestPermission: async () => {
        calls.push("prompt");
        current = answer;
        return current;
      },
      token: async () => {
        if (tokenFails) {
          throw new Error("no push service");
        }
        return "ExponentPushToken[phone]";
      },
    },
    store: {
      load: async () => stored,
      save: async (token) => {
        stored = token;
      },
      clear: async () => {
        stored = null;
      },
    },
    api: {
      register: async (access, body) => {
        calls.push(`register ${access} ${body.token} ${body.platform}`);
      },
      unregister: async (access, token) => {
        if (apiDown) {
          throw new Error("offline");
        }
        calls.push(`unregister ${access} ${token}`);
      },
      pushEnabled: async () => pushEnabled,
      turnPushOn: async () => {
        calls.push("push on");
      },
    },
  });
  return { device, calls, stored: () => stored };
}

describe("this phone as a push destination", () => {
  it("registers after sign-in without ever prompting, and drops itself on log out", async () => {
    const { device, calls, stored } = phone();

    await device.register("access");
    await device.unregister("access");

    expect(calls).toEqual([
      "register access ExponentPushToken[phone] ios",
      "unregister access ExponentPushToken[phone]",
    ]);
    expect(stored()).toBeNull();
  });

  it("does nothing without permission, and nothing on web", async () => {
    for (const setup of [{ permission: "undetermined" as const }, { platform: null }]) {
      const { device, calls } = phone(setup);
      expect(await device.register("access")).toBe(false);
      expect(calls).toEqual([]);
    }
  });

  it("lets log out finish when the API cannot be reached", async () => {
    const { device, stored } = phone({ apiDown: true });
    await device.register("access");

    await expect(device.unregister("access")).resolves.toBeUndefined();
    expect(stored()).toBeNull();
  });

  it.each([
    ["promises when permission, switch and phone are in place", {}, "on"],
    ["offers before the system prompt was ever shown", { permission: "undetermined" }, "offer"],
    ["offers while the Collector's push switch is off", { pushEnabled: false }, "offer"],
    ["says nothing after a no in the system", { permission: "denied" }, "none"],
    ["promises nothing it cannot keep", { tokenFails: true }, "none"],
  ] as const)("%s", async (_name, setup, expected) => {
    expect(await phone(setup).device.sortingNotice("access")).toBe(expected);
  });

  it("registers no phone for the offer until the Collector takes it", async () => {
    const { device, calls } = phone({ permission: "undetermined", pushEnabled: false });

    await device.sortingNotice("access");
    expect(calls).toEqual([]);

    expect(await device.turnOn("access")).toBe("on");
    expect(calls).toEqual(["prompt", "register access ExponentPushToken[phone] ios", "push on"]);
  });

  it("leaves the push switch alone after a no", async () => {
    const { device, calls } = phone({ permission: "undetermined", answer: "denied" });

    expect(await device.turnOn("access")).toBe("none");
    expect(calls).toEqual(["prompt"]);
  });
});

describe("a tapped notification", () => {
  const id = "a0000000-0000-4000-8000-000000000001";

  it("opens the sorting it is about, and nothing for data it does not know", () => {
    expect(tappedTarget({ type: "sorting-done", sessionId: id })).toEqual({
      kind: "sorting",
      sessionId: id,
    });
    expect(tappedTarget({ type: "something-else", sessionId: id })).toBeNull();
    expect(tappedTarget(undefined)).toBeNull();
  });

  it("opens the stage at its rows for 'Dine trøjer er klar', and the overview for the sorting", () => {
    const ready = tappedTarget({ type: "jerseys-ready", sessionId: id });

    expect(ready).toEqual({ kind: "stage", sessionId: id });
    expect(ready && ready.kind !== "screens" ? captureRoute(ready) : null).toEqual({
      pathname: "/(capture)/stage",
      params: { sessionId: id, opensAt: "rows" },
    });
    expect(captureRoute({ kind: "sorting", sessionId: id })).toEqual({
      pathname: "/(capture)/overview",
      params: { sessionId: id },
    });
  });

  it.each([
    [
      { type: "conversation", conversationId: id, messageId: id },
      ["/(tabs)/inbox/[conversationId]"],
    ],
    [{ type: "jersey", jerseyId: id }, ["/(tabs)/search/[jerseyId]"]],
    [
      { type: "send-bid", jerseyId: id },
      ["/(tabs)/search/[jerseyId]", "/(tabs)/search/send-bid/[jerseyId]"],
    ],
  ])("opens the screens of %o", (data, paths) => {
    const target = tappedTarget(data);

    expect(target?.kind === "screens" ? target.hrefs.map((href) => href.pathname) : []).toEqual(
      paths,
    );
  });
});

describe("what Notifikationer can promise", () => {
  it("is on only with the system's yes and the Collector's", async () => {
    expect(await phone().device.state("token")).toBe("on");
    expect(await phone({ pushEnabled: false }).device.state("token")).toBe("off");
    expect(await phone({ permission: "undetermined" }).device.state("token")).toBe("off");
  });

  it("says blocked when the phone has turned push off, and nothing where push does not exist", async () => {
    const blocked = phone({ permission: "denied" });
    expect(await blocked.device.state("token")).toBe("blocked");
    expect(await phone({ platform: null }).device.state("token")).toBe("unavailable");
    expect(blocked.calls).not.toContain("prompt");
  });
});
