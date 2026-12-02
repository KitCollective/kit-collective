import type { UserLocale } from "@kit/domain";
import { da } from "./da";
import { en } from "./en";

/** The shape every locale must fill. A second language is typed as this. */
export type Copy = typeof da;

/** The languages that have text. A stored choice outside this list reads Danish. */
export type CopyLocale = "da" | "en";

const catalogs: Record<CopyLocale, Copy> = { da, en };

let active: CopyLocale = "da";
const listeners = new Set<() => void>();

/** The language the app reads in now. */
export function getLocale(): CopyLocale {
  return active;
}

/** The BCP 47 tag for dates, times, case and sorting in the language read now. */
export function localeTag(): "da-DK" | "en-GB" {
  return active === "en" ? "en-GB" : "da-DK";
}

/** Switches the language. A choice with no text yet (sv, no) reads Danish. */
export function setLocale(locale: UserLocale): void {
  const next: CopyLocale = locale === "en" ? "en" : "da";
  if (next === active) {
    return;
  }
  active = next;
  for (const listener of [...listeners]) {
    listener();
  }
}

/** For `useSyncExternalStore`: called after every change of language. */
export function subscribeLocale(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function isGroup(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/** The entries of a catalog group, or none when the value is not a group. */
function fieldsOf(value: unknown): Record<string, unknown> {
  return isGroup(value) ? value : {};
}

function resolve(path: readonly string[]): unknown {
  let node: unknown = catalogs[active];
  for (const key of path) {
    node = fieldsOf(node)[key];
  }
  return node;
}

/** A group of text that looks up the active language each time a key is read. */
const groups = new Map<string, unknown>();

function live(path: readonly string[]): unknown {
  const id = path.join(".");
  const known = groups.get(id);
  if (known) {
    return known;
  }
  const group = new Proxy<Record<string, unknown>>(
    {},
    {
      get(_target, key) {
        if (typeof key === "symbol") {
          return undefined;
        }
        const value = resolve([...path, key]);
        return isGroup(value) ? live([...path, key]) : value;
      },
      has: (_target, key) => typeof key === "string" && key in fieldsOf(resolve(path)),
      ownKeys: () => Reflect.ownKeys(fieldsOf(resolve(path))),
      getOwnPropertyDescriptor(_target, key) {
        if (typeof key === "symbol" || !(key in fieldsOf(resolve(path)))) {
          return undefined;
        }
        return {
          configurable: true,
          enumerable: true,
          writable: false,
          value: live([...path, key]),
        };
      },
    },
  );
  groups.set(id, group);
  return group;
}

/**
 * The text of the app, in the language chosen now (ADR-0072, ticket 34). Read it where it is
 * used, never into a constant: a group is a view on the active language, so a reference kept
 * from before a change still reads the new one. See README.md.
 */
export const copy: Copy =
  // SAFETY: a test checks every language has the keys of `Copy`, and the proxy reads the active one.
  live([]) as Copy;
