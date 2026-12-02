import Constants from "expo-constants";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import { copy } from "@/locales";
import type { PushNative, PushPermission } from "./push-device";

// A push that arrives while the app is open is not shown. Since SDK 58 expo-notifications shows it
// unless the app opts out.
Notifications.setNotificationHandler(null);

function permissionOf(response: Notifications.NotificationPermissionsStatus): PushPermission {
  if (response.granted) {
    return "granted";
  }
  return response.canAskAgain ? "undetermined" : "denied";
}

export const pushNative: PushNative = {
  platform: Platform.OS === "ios" ? "ios" : Platform.OS === "android" ? "android" : null,
  async permission() {
    return permissionOf(await Notifications.getPermissionsAsync());
  },
  async requestPermission() {
    // Android 13 shows its prompt only once a channel exists.
    if (Platform.OS === "android") {
      await Notifications.setNotificationChannelAsync("default", {
        name: copy.notify.channelName,
        importance: Notifications.AndroidImportance.DEFAULT,
      });
    }
    return permissionOf(await Notifications.requestPermissionsAsync());
  },
  async token() {
    const projectId: unknown = Constants.expoConfig?.extra?.eas?.projectId;
    if (typeof projectId !== "string") {
      throw new Error("No EAS project id");
    }
    return (await Notifications.getExpoPushTokenAsync({ projectId })).data;
  },
};

/** The data of the tapped notification, also the one that started the app. */
export const useTappedNotification = (): unknown =>
  Notifications.useLastNotificationResponse()?.notification.request.content.data;

export function forgetTappedNotification(): void {
  Notifications.clearLastNotificationResponse();
}
