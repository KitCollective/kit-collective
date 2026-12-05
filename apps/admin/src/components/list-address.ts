import { useCallback } from "react";
import { useSearchParams } from "react-router-dom";

/** Pages past this are not addresses Admin makes. */
const MAX_PAGE = 100_000;

function pageFrom(value: string | null): number {
  const number = value !== null && /^\d+$/.test(value) ? Number(value) : 1;
  return number >= 1 && number <= MAX_PAGE ? number - 1 : 0;
}

type AddressChange = {
  /** Values to set; null removes one. */
  set?: Record<string, string | null>;
  page?: number;
  /** Rewrites the current history entry instead of adding one. */
  replace?: boolean;
};

/** A list's view in the address: `change` returns to page one unless it names a page. */
export function useListAddress() {
  const [params, setParams] = useSearchParams();

  const change = useCallback(
    ({ set = {}, page = 0, replace = false }: AddressChange) => {
      setParams(
        (current) => {
          const next = new URLSearchParams(current);
          for (const [name, value] of Object.entries({
            ...set,
            page: page > 0 ? String(page + 1) : null,
          })) {
            if (value) {
              next.set(name, value);
            } else {
              next.delete(name);
            }
          }
          return next;
        },
        { replace },
      );
    },
    [setParams],
  );

  return { params, page: pageFrom(params.get("page")), q: params.get("q")?.trim() ?? "", change };
}

/** The value of an address parameter when it is one of `allowed`. */
export function oneOf<T extends string>(
  allowed: readonly T[],
  value: string | null,
): T | undefined {
  return allowed.find((option) => option === value);
}

/**
 * A filter the API takes one value of, on the data table's many-value filter: the value just
 * picked replaces the chosen one, and picking the chosen one again takes it off (ticket 47).
 */
export function onlyPicked(current: string | null, next: readonly string[]): string | null {
  return next.find((value) => value !== current) ?? null;
}
