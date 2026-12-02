import { useEffect, useRef, useState } from "react";
import { useAuth } from "../auth/AuthProvider.js";
import { apiFetch } from "./client.js";

type Settled<T> = { key: string; data: T | null; error: string | null };

type ApiResource<T> = {
  data: T | null;
  error: string | null;
  loading: boolean;
  /** Puts a newer copy in place of `data`, unless another resource is shown by then. */
  replace: (data: T) => void;
};

type ApiResourceOptions = {
  failure: string;
  /** Runs before every read. */
  before?: () => Promise<void>;
  /** A change reads the same path again. */
  revision?: number;
};

/**
 * One GET as page state. Data and error belong to the path they were read from: while another
 * path loads both are null, and an answer to an earlier path is dropped. A null path reads nothing.
 */
export function useApiResource<T>(
  path: string | null,
  schema: { parse: (body: unknown) => T },
  { failure, before, revision = 0 }: ApiResourceOptions,
): ApiResource<T> {
  const { token } = useAuth();
  const [settled, setSettled] = useState<Settled<T> | null>(null);
  const latest = useRef({ schema, failure, before });
  latest.current = { schema, failure, before };
  const key = path === null || !token ? null : `${revision} ${path}`;

  useEffect(() => {
    if (path === null || key === null || !token) {
      return;
    }
    const abort = new AbortController();
    const settle = (data: T | null, error: string | null) => {
      if (!abort.signal.aborted) {
        setSettled({ key, data, error });
      }
    };

    async function read(readPath: string, bearer: string) {
      await latest.current.before?.();
      if (abort.signal.aborted) {
        return;
      }
      const body = await apiFetch(readPath, { token: bearer, signal: abort.signal });
      settle(latest.current.schema.parse(body), null);
    }

    read(path, token).catch((error) =>
      settle(null, error instanceof Error ? error.message : latest.current.failure),
    );
    return () => {
      abort.abort();
      // Coming back to this path reads it again instead of showing what it was.
      setSettled(null);
    };
  }, [path, key, token]);

  const current = settled?.key === key ? settled : null;
  return {
    data: current?.data ?? null,
    error: current?.error ?? null,
    loading: key !== null && current === null,
    replace: (data) =>
      setSettled((shown) => (shown?.key === key ? { ...shown, data, error: null } : shown)),
  };
}
