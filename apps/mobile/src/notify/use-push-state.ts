import { useCallback, useEffect, useState } from "react";
import { AppState } from "react-native";
import { useAuth } from "@/auth/AuthProvider";
import { pushDevice } from "./push";
import type { PushState } from "./push-device";

/**
 * Whether a push reaches this phone now, looked at again whenever the app comes back to the
 * front (the Collector may have turned push on in the phone's settings). Null until known.
 * `turnOn` shows the system's question and answers with the state after it.
 */
export function usePushState() {
  const { accessToken } = useAuth();
  const [push, setPush] = useState<PushState | null>(null);

  const refresh = useCallback(async (): Promise<PushState | null> => {
    if (!accessToken) {
      return null;
    }
    try {
      const next = await pushDevice.state(accessToken);
      setPush(next);
      return next;
    } catch {
      return null;
    }
  }, [accessToken]);

  useEffect(() => {
    void refresh();
    const subscription = AppState.addEventListener("change", (next) => {
      if (next === "active") {
        void refresh();
      }
    });
    return () => subscription.remove();
  }, [refresh]);

  const turnOn = useCallback(async (): Promise<PushState | null> => {
    if (!accessToken) {
      return null;
    }
    await pushDevice.turnOn(accessToken);
    return refresh();
  }, [accessToken, refresh]);

  return { push, turnOn };
}
