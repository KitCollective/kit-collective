import type { PushNative } from "./push-device";

/** No push in the browser. */
export const pushNative: PushNative = {
  platform: null,
  permission: async () => "denied",
  requestPermission: async () => "denied",
  token: async () => {
    throw new Error("No push on web");
  },
};

export const useTappedNotification = (): unknown => undefined;

export function forgetTappedNotification(): void {}
