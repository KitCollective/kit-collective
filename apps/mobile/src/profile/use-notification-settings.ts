import type { NotificationPrefs, NotificationPrefsUpdate } from "@kit/api-contract";
import { useCallback, useEffect, useState } from "react";
import { AppState } from "react-native";
import { fetchNotificationPrefs, updateNotificationPrefs } from "@/api/identity";
import { useAuth } from "@/auth/AuthProvider";
import { pushDevice } from "@/notify/push";
import type { PushState } from "@/notify/push-device";
import { changePushSwitch } from "./notifications-view-model";

export function useNotificationSettings(onFailed: () => void) {
  const { accessToken } = useAuth();
  const [prefs, setPrefs] = useState<NotificationPrefs | null>(null);
  const [push, setPush] = useState<PushState>("unavailable");
  const [failed, setFailed] = useState(false);

  const reload = useCallback(async () => {
    if (!accessToken) {
      return;
    }
    setFailed(false);
    try {
      const [next, state] = await Promise.all([
        fetchNotificationPrefs(accessToken),
        pushDevice.state(accessToken),
      ]);
      setPrefs(next);
      setPush(state);
    } catch {
      setFailed(true);
    }
  }, [accessToken]);

  useEffect(() => {
    void reload();
    // The Collector comes back from the phone's settings with a new answer. Only from the
    // background: the system's own prompt makes the app inactive while a switch is being saved.
    let wasAway = false;
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "background") {
        wasAway = true;
      } else if (state === "active" && wasAway) {
        wasAway = false;
        void reload();
      }
    });
    return () => subscription.remove();
  }, [reload]);

  const save = useCallback(
    async (update: NotificationPrefsUpdate) => {
      if (!accessToken) {
        throw new Error("no session");
      }
      return updateNotificationPrefs(accessToken, update);
    },
    [accessToken],
  );

  async function changeMail(topic: keyof NotificationPrefs["email"], on: boolean) {
    try {
      setPrefs(await save({ email: { [topic]: on } }));
    } catch {
      onFailed();
    }
  }

  async function changePush(topic: keyof NotificationPrefs["push"], on: boolean) {
    if (!accessToken) {
      return;
    }
    try {
      const result = await changePushSwitch(
        { topic, on, push },
        {
          turnPushOn: () => pushDevice.turnOn(accessToken),
          pushState: () => pushDevice.state(accessToken),
          save,
        },
      );
      setPush(result.push);
      if (result.prefs) {
        setPrefs(result.prefs);
      }
    } catch {
      onFailed();
    }
  }

  return {
    prefs,
    push,
    failed,
    reload,
    changePush,
    changeMail,
  };
}
