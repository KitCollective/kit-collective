import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/auth/AuthProvider";
import { pushDevice } from "./push";
import type { SortingNotice } from "./push-device";

export function useSortingNotice() {
  const { accessToken } = useAuth();
  const [notice, setNotice] = useState<SortingNotice>("none");

  useEffect(() => {
    if (!accessToken) {
      return;
    }
    let cancelled = false;
    void pushDevice.sortingNotice(accessToken).then((next) => {
      if (!cancelled) {
        setNotice(next);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [accessToken]);

  const turnOn = useCallback(() => {
    if (accessToken) {
      void pushDevice.turnOn(accessToken).then(setNotice);
    }
  }, [accessToken]);

  return { notice, turnOn };
}
