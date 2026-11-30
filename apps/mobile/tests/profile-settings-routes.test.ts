import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { copy } from "../src/locales";

// Wiring with no seam below the router: which pages exist and which rows the one list holds.
const profileDir = join(__dirname, "../app/(tabs)/profile");
const read = (file: string) => readFileSync(join(profileDir, file), "utf8");

const REMOVED_PAGES = [
  "kontoindstillinger",
  "sprog",
  "moerk-tilstand",
  "push-notifikationer",
  "email-notifikationer",
  // Replaced by Data og samtykke and Mine data (ticket 33).
  "cookie-indstillinger",
  "administrer-kontodata",
];

describe("Settings as one list (Trøjerummet ticket 31)", () => {
  it.each(REMOVED_PAGES)("%s is gone from the router", (page) => {
    expect(existsSync(join(profileDir, `${page}.tsx`))).toBe(false);
    expect(read("_layout.tsx")).not.toContain(`name="${page}"`);
    expect(read("indstillinger.tsx")).not.toContain(`/(tabs)/profile/${page}`);
  });

  it("gives every row that holds a choice its current value", () => {
    expect(copy.settings).toMatchObject({
      email: "E-mail",
      birthday: "Fødselsdato",
      language: "Sprog",
      appearance: "Udseende",
      blocked: "Blokerede samlere",
      loginWith: "Log ind med",
    });
    const settings = read("indstillinger.tsx");
    const rows = settings.split("<ListRow").slice(1);
    for (const key of ["email", "birthday", "language", "appearance", "blocked"]) {
      const row = rows.find((candidate) => candidate.includes(`title={copy.settings.${key}}`));
      expect(row, key).toMatch(/variant="value"[\s\S]*?value=\{/);
    }
    const loginWith = rows.find((row) => row.includes("title={copy.settings.loginWith}"));
    expect(loginWith).toContain("status={loginMethods(user.linkedAccounts)}");
  });

  it("opens Blokerede samlere and asks before lifting a block", () => {
    expect(read("indstillinger.tsx")).toContain('router.push("/(tabs)/profile/blocked")');
    expect(read("blocked.tsx")).toContain("<UnblockSheet");
  });
});
