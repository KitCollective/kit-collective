import { useCallback, useEffect, useState } from "react";
import { type SearchFailure, searchFailure } from "./search-view-model";

/**
 * Loads once the session is there, and again on `reload`. A later failure keeps what is already
 * shown. `load` must be stable (wrap it in useCallback).
 */
export function useSearchLoad<T>(load: () => Promise<T>, ready: boolean) {
  const [value, setValue] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [failure, setFailure] = useState<SearchFailure | null>(null);
  const [attempt, setAttempt] = useState(0);

  // biome-ignore lint/correctness/useExhaustiveDependencies: `attempt` asks for another go.
  useEffect(() => {
    if (!ready) {
      return;
    }
    let active = true;
    setLoading(true);
    setFailure(null);
    load()
      .then((next) => active && setValue(next))
      .catch((error: unknown) => active && setFailure(searchFailure(error)))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [load, ready, attempt]);

  const reload = useCallback(() => setAttempt((previous) => previous + 1), []);

  return { value, loading, failure, reload };
}
