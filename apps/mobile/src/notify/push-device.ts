/** This phone as a push destination. The native module, storage and API are passed in. */

export type PushPermission = "granted" | "undetermined" | "denied";

/**
 * What Notifikationer can promise about push: `on` reaches this phone, `off` has not had the
 * Collector's yes, `blocked` is turned off in the phone's settings.
 */
export type PushState = "on" | "off" | "blocked" | "unavailable";

/** What the sorting screen may say: a promise, an offer, or nothing. */
export type SortingNotice = "on" | "offer" | "none";

export type PushNative = {
  /** Null where there is no push at all (web). */
  platform: "ios" | "android" | null;
  permission(): Promise<PushPermission>;
  requestPermission(): Promise<PushPermission>;
  token(): Promise<string>;
};

export type PushDeviceDeps = {
  native: PushNative;
  store: {
    load(): Promise<string | null>;
    save(token: string): Promise<void>;
    clear(): Promise<void>;
  };
  api: {
    register(
      accessToken: string,
      device: { token: string; platform: "ios" | "android" },
    ): Promise<void>;
    unregister(accessToken: string, token: string): Promise<void>;
    /** The Collector's own push switch under Notifikationer. */
    pushEnabled(accessToken: string): Promise<boolean>;
    turnPushOn(accessToken: string): Promise<void>;
  };
};

export function createPushDevice({ native, store, api }: PushDeviceDeps) {
  /** Tells the API about this phone. Never asks for permission. */
  async function register(accessToken: string): Promise<boolean> {
    const platform = native.platform;
    if (!platform) {
      return false;
    }
    try {
      if ((await native.permission()) !== "granted") {
        return false;
      }
      const token = await native.token();
      await api.register(accessToken, { token, platform });
      await store.save(token);
      return true;
    } catch {
      return false;
    }
  }

  /** On log out. A failure leaves the token to move with the next Collector who signs in. */
  async function unregister(accessToken: string | null): Promise<void> {
    try {
      const token = await store.load();
      if (!token) {
        return;
      }
      await store.clear();
      if (accessToken) {
        await api.unregister(accessToken, token);
      }
    } catch {
      // Logging out must not fail on this.
    }
  }

  async function sortingNotice(accessToken: string): Promise<SortingNotice> {
    if (!native.platform) {
      return "none";
    }
    try {
      const permission = await native.permission();
      if (permission === "denied") {
        return "none";
      }
      if (permission === "undetermined" || !(await api.pushEnabled(accessToken))) {
        return "offer";
      }
      return (await register(accessToken)) ? "on" : "none";
    } catch {
      return "none";
    }
  }

  /** The Collector asked to be told: the system prompt, this phone, then their push switch. */
  async function turnOn(accessToken: string): Promise<SortingNotice> {
    try {
      const permission = await native.requestPermission();
      if (permission !== "granted" || !(await register(accessToken))) {
        return "none";
      }
      await api.turnPushOn(accessToken);
      return "on";
    } catch {
      return "none";
    }
  }

  /** Never asks for permission. */
  async function state(accessToken: string): Promise<PushState> {
    if (!native.platform) {
      return "unavailable";
    }
    const permission = await native.permission();
    if (permission === "denied") {
      return "blocked";
    }
    if (permission === "undetermined" || !(await api.pushEnabled(accessToken))) {
      return "off";
    }
    // A phone that cannot register just now keeps its switches: the next start tries again.
    await register(accessToken);
    return "on";
  }

  return { register, unregister, sortingNotice, state, turnOn };
}
