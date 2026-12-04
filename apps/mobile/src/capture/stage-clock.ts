import { useEffect, useRef } from "react";

/** Runs `run` at `at` (ms since epoch), once per `at`. Null waits. */
export function useAt(at: number | null, run: () => void) {
  const runRef = useRef(run);
  runRef.current = run;
  useEffect(() => {
    if (at === null) {
      return;
    }
    const timer = setTimeout(() => runRef.current(), Math.max(0, at - Date.now()));
    return () => clearTimeout(timer);
  }, [at]);
}
