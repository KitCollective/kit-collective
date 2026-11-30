import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";

export type Loaded<T> = { status: "loading" } | { status: "error" } | { status: "ready"; value: T };

/**
 * Loads on every visit and on `reload`. A later failure keeps what is already shown; only a first
 * load that fails is an error. `load` must be stable (wrap it in useCallback).
 */
export function useLoaded<T>(load: () => Promise<T>): { state: Loaded<T>; reload: () => void } {
  const [state, setState] = useState<Loaded<T>>({ status: "loading" });

  const run = useCallback(() => {
    let active = true;
    void load().then(
      (value) => active && setState({ status: "ready", value }),
      () =>
        active &&
        setState((previous) => (previous.status === "ready" ? previous : { status: "error" })),
    );
    return () => {
      active = false;
    };
  }, [load]);

  useFocusEffect(run);

  const reload = useCallback(() => {
    setState((previous) => (previous.status === "ready" ? previous : { status: "loading" }));
    run();
  }, [run]);

  return { state, reload };
}
