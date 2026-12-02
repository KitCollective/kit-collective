import { afterEach, describe, expect, it, vi } from "vitest";
import { copy, getLocale, setLocale, subscribeLocale } from "@/locales";
import { da } from "@/locales/da";
import { en } from "@/locales/en";

/** Every path to a leaf, with the leaf's kind, so two languages can be compared. */
function leaves(value: unknown, path = ""): Map<string, string> {
  const found = new Map<string, string>();
  if (Array.isArray(value)) {
    found.set(`${path}.length`, String(value.length));
    value.forEach((item, index) => {
      for (const [key, kind] of leaves(item, `${path}[${index}]`)) found.set(key, kind);
    });
  } else if (value !== null && typeof value === "object") {
    for (const [name, item] of Object.entries(value)) {
      for (const [key, kind] of leaves(item, path ? `${path}.${name}` : name)) found.set(key, kind);
    }
  } else if (typeof value === "function") {
    found.set(path, `function/${value.length}`);
  } else {
    found.set(path, typeof value);
  }
  return found;
}

function read(root: unknown, path: string): unknown {
  return path
    .split(/[.[\]]+/)
    .filter(Boolean)
    .reduce<unknown>(
      (node, key) =>
        typeof node === "object" && node !== null ? Reflect.get(node, key) : undefined,
      root,
    );
}

afterEach(() => setLocale("da"));

describe("locale files", () => {
  it("English fills every key of the Danish text with the same kind of value", () => {
    expect(leaves(en)).toEqual(leaves(da));
  });

  it("English does not repeat a Danish sentence", () => {
    // Brand names are the same in both languages.
    const brandNames = ["premium.name", "settings.about.name"];
    const repeated = [...leaves(da).keys()].filter((path) => {
      const danish = read(da, path);
      return (
        !brandNames.includes(path) &&
        typeof danish === "string" &&
        danish.length > 12 &&
        danish === read(en, path)
      );
    });
    expect(repeated).toEqual([]);
  });
});

describe("the active language", () => {
  it("is Danish until a choice is made", () => {
    expect(getLocale()).toBe("da");
    expect(copy.navigation.tabs.inbox).toBe("Indbakke");
  });

  it("changes what copy reads without a restart", () => {
    setLocale("en");
    expect(copy.navigation.tabs.inbox).toBe("Inbox");
    expect(copy.profile.jerseyCount(2)).toBe("2 jerseys");
    expect(copy.profile.months[0]).toBe("January");
    setLocale("da");
    expect(copy.profile.jerseyCount(2)).toBe("2 trøjer");
  });

  it("reads a reference taken before the change", () => {
    const tabs = copy.navigation.tabs;
    setLocale("en");
    expect(tabs.search).toBe("Search");
    expect(Object.keys(copy.settings.languageNames)).toEqual(["da", "en", "sv", "no"]);
  });

  it("shows Danish for a stored choice that has no text", () => {
    setLocale("sv");
    expect(getLocale()).toBe("da");
    expect(copy.navigation.tabs.search).toBe("Søg");
  });

  it("tells listeners once per real change", () => {
    const listener = vi.fn();
    const stop = subscribeLocale(listener);
    setLocale("en");
    setLocale("en");
    setLocale("da");
    stop();
    setLocale("en");
    expect(listener).toHaveBeenCalledTimes(2);
  });
});
