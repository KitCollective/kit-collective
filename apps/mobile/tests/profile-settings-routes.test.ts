import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// Wiring with no seam below the router: which pages exist and which rows the one list holds.
const profileDir = join(__dirname, "../app/(tabs)/profile");
const read = (file: string) => readFileSync(join(profileDir, file), "utf8");

const REMOVED_PAGES = [
  "kontoindstillinger",
  "sprog",
  "moerk-tilstand",
  "push-notifikationer",
  "email-notifikationer",
];

describe("Settings as one list (Trøjerummet ticket 31)", () => {
  it.each(REMOVED_PAGES)("%s is gone from the router", (page) => {
    expect(existsSync(join(profileDir, `${page}.tsx`))).toBe(false);
    expect(read("_layout.tsx")).not.toContain(`name="${page}"`);
    expect(read("indstillinger.tsx")).not.toContain(`/(tabs)/profile/${page}`);
  });

  it("gives every row that holds a choice its current value", () => {
    const settings = read("indstillinger.tsx");
    const rows = settings.split("<ListRow").slice(1);
    for (const key of ["email", "birthday", "language", "appearance", "blocked"]) {
      const row = rows.find((candidate) => candidate.includes(`title={SETTINGS_COPY.${key}}`));
      expect(row, key).toMatch(/variant="value"[\s\S]*?value=\{/);
    }
    const loginWith = rows.find((row) => row.includes("title={SETTINGS_COPY.loginWith}"));
    expect(loginWith).toContain("status={loginMethods(user.linkedAccounts)}");
  });

  it("opens Blokerede samlere and asks before lifting a block", () => {
    expect(read("indstillinger.tsx")).toContain('router.push("/(tabs)/profile/blocked")');
    expect(read("blocked.tsx")).toContain("<UnblockSheet");
  });
});
