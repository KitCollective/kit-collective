import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const here = dirname(fileURLToPath(import.meta.url));

describe("Admin Auth ops chrome", () => {
  it("keeps Auth ops in the Security place of the rail, not a dash iframe", () => {
    const collectors = readFileSync(join(here, "CollectorsPage.tsx"), "utf8");
    const shell = readFileSync(join(here, "../components/AdminShell.tsx"), "utf8");
    const places = readFileSync(join(here, "../components/places.ts"), "utf8");
    const routes = readFileSync(join(here, "../AdminRoutes.tsx"), "utf8");
    const account = readFileSync(join(here, "AccountPage.tsx"), "utf8");
    const drill = readFileSync(join(here, "CollectorUserDrillPage.tsx"), "utf8");

    expect(collectors).toContain('"auth-events"');
    expect(collectors).toContain('"auth-security"');
    expect(collectors).toContain("Auth events");
    expect(collectors).toContain("Auth security");
    expect(collectors).toContain("/admin/auth/events");
    expect(collectors).toContain("/admin/auth/security");
    expect(collectors).not.toContain("dash.better-auth.com");
    expect(collectors).not.toContain("<iframe");

    // Admin 2.0 (ticket 41): Auth events and Auth security are the Security place in the rail.
    expect(places).toContain('label: "Security", path: "/security"');
    expect(routes).toContain('tables={["auth-events", "auth-security"]}');
    expect(shell).toContain('navigate("/account")');
    expect(shell).not.toContain("Auth ops");

    expect(account).toContain("/identity/auth-events");
    expect(account).toContain("/identity/sessions/revoke-all");
    expect(account).toContain("Revoke sessions");
    expect(account).not.toContain("/admin/auth/security");
    expect(account).not.toContain("dash.better-auth.com");

    expect(drill).toContain("/auth-events");
    expect(drill).toContain("/sessions/revoke");
    expect(drill).toContain("Auth events");
    expect(drill).not.toContain("/admin/auth/security");
  });

  it("keeps Vision labels in the Vision Matcher place with class and user_action filters", () => {
    const collectors = readFileSync(join(here, "CollectorsPage.tsx"), "utf8");
    const shell = readFileSync(join(here, "../components/AdminShell.tsx"), "utf8");
    const places = readFileSync(join(here, "../components/places.ts"), "utf8");
    const routes = readFileSync(join(here, "../AdminRoutes.tsx"), "utf8");

    expect(collectors).toContain("Vision labels");
    expect(collectors).toContain('"vision-labels"');
    expect(collectors).toContain("/admin/vision/labels");
    expect(collectors).toContain('params.set("class"');
    expect(collectors).toContain('params.set("user_action"');
    expect(collectors).toContain("No Vision labels yet");
    expect(collectors).not.toContain("<iframe");

    expect(places).toContain('label: "Vision Matcher", path: "/vision"');
    expect(routes).toContain('tables={["vision-labels", "vision-improve"]}');
    expect(shell).not.toContain("Vision labels");
  });

  it("keeps Vision improve beside Vision labels in the Vision Matcher place", () => {
    const collectors = readFileSync(join(here, "CollectorsPage.tsx"), "utf8");
    const shell = readFileSync(join(here, "../components/AdminShell.tsx"), "utf8");
    const routes = readFileSync(join(here, "../AdminRoutes.tsx"), "utf8");

    expect(collectors).toContain("Vision improve");
    expect(collectors).toContain('"vision-improve"');
    expect(collectors).toContain("/admin/vision/improve");
    expect(collectors).toContain("Apply");
    expect(collectors).toContain("Dismiss");
    expect(collectors).toContain("No Vision improve yet");
    expect(collectors).not.toContain("<iframe");

    expect(routes).toContain('tables={["vision-labels", "vision-improve"]}');
    expect(shell).not.toContain("Vision improve");
  });
});
