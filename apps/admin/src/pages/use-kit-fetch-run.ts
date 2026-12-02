import {
  type AdminKitFetchRun,
  adminKitFetchLatestSchema,
  adminKitFetchRunSchema,
} from "@kit/api-contract";
import { useEffect, useRef, useState } from "react";
import { apiFetch } from "../api/client.js";
import { useAuth } from "../auth/AuthProvider.js";

const POLL_MS = 3_000;

type Shown = {
  key: string;
  run: AdminKitFetchRun | null;
  /** The run was running while this page showed it. */
  watched: boolean;
  starting: boolean;
  startError: string | null;
  unread: boolean;
};

type KitFetch = Omit<Shown, "key"> & { busy: boolean; start: () => Promise<void> };

const NOTHING: Omit<Shown, "key"> = {
  run: null,
  watched: false,
  starting: false,
  startError: null,
  unread: false,
};

/**
 * The newest Fetch kits of one club and season, read again until it ends. All of it belongs to
 * that club and season: an answer about an earlier one is dropped. A null path reads nothing.
 */
export function useKitFetchRun(path: string | null, onSucceeded: () => void): KitFetch {
  const { token } = useAuth();
  const [stored, setStored] = useState<Shown | null>(null);
  const [starts, setStarts] = useState(0);
  const succeeded = useRef(onSucceeded);
  succeeded.current = onSucceeded;
  const key = path !== null && token ? path : null;
  const shownKey = useRef(key);
  shownKey.current = key;
  const watching = useRef<string | null>(null);
  /** The path a start was sent for, until it answers. */
  const sent = useRef<string | null>(null);

  function change(of: string, values: Partial<Shown>) {
    setStored((before) => ({
      ...(before?.key === of ? before : { ...NOTHING, key: of }),
      ...values,
    }));
  }

  // biome-ignore lint/correctness/useExhaustiveDependencies: `starts` reads again after a start.
  useEffect(() => {
    if (key === null || !token) {
      return;
    }
    const abort = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;

    async function read(readPath: string, bearer: string) {
      try {
        const body = await apiFetch(readPath, { token: bearer, signal: abort.signal });
        const { run } = adminKitFetchLatestSchema.parse(body);
        if (abort.signal.aborted) {
          return;
        }
        if (run?.state === "running") {
          watching.current = readPath;
        }
        const watched = watching.current === readPath;
        change(readPath, { run, watched, unread: false });
        if (run?.state !== "running") {
          watching.current = null;
          if (watched && run?.state === "succeeded") {
            succeeded.current();
          }
          return;
        }
      } catch {
        if (abort.signal.aborted) {
          return;
        }
        change(readPath, { unread: true });
        if (watching.current !== readPath) {
          return;
        }
      }
      timer = setTimeout(() => void read(readPath, bearer), POLL_MS);
    }

    void read(key, token);
    return () => {
      abort.abort();
      clearTimeout(timer);
    };
  }, [key, token, starts]);

  useEffect(
    () => () => {
      // Coming back to this path is a new visit: its banner and its old run are gone.
      watching.current = null;
      sent.current = null;
      setStored((before) => (before?.key === key ? null : before));
    },
    [key],
  );

  const shown = stored?.key === key ? stored : NOTHING;
  const running = shown.run?.state === "running";

  async function start() {
    if (key === null || !token || sent.current === key || running) {
      return;
    }
    sent.current = key;
    change(key, { starting: true, startError: null });
    try {
      const run = adminKitFetchRunSchema.parse(await apiFetch(key, { method: "POST", token }));
      if (shownKey.current === key) {
        watching.current = key;
        change(key, { run, starting: false });
        setStarts((count) => count + 1);
      }
    } catch (error) {
      if (shownKey.current === key) {
        change(key, {
          starting: false,
          startError: error instanceof Error ? error.message : "Failed to fetch kits",
        });
      }
    } finally {
      if (sent.current === key) {
        sent.current = null;
      }
    }
  }

  return { ...shown, busy: shown.starting || running, start };
}
