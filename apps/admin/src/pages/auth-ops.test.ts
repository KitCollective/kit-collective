import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const here = dirname(fileURLToPath(import.meta.url));

describe("Admin Auth ops chrome", () => {
  it("keeps Auth ops in the Security place of the rail, not a dash iframe", () => {
    const security = readFileSync(join(here, "SecurityPage.tsx"), "utf8");
    const collectors = readFileSync(join(here, "CollectorsPage.tsx"), "utf8");
    const shell = readFileSync(join(here, "../components/AdminShell.tsx"), "utf8");
    const places = readFileSync(join(here, "../components/places.ts"), "utf8");
    const routes = readFileSync(join(here, "../AdminRoutes.tsx"), "utf8");
    const account = readFileSync(join(here, "AccountPage.tsx"), "utf8");
    const drill = readFileSync(join(here, "CollectorUserDrillPage.tsx"), "utf8");

    // Ticket 49: Sign-ins and Detections are the Security page's two views.
    expect(security).toContain('"Sign-ins"');
    expect(security).toContain('"Detections"');
    expect(security).toContain("/admin/auth/events");
    expect(security).toContain("/admin/auth/security");
    expect(security).not.toContain("dash.better-auth.com");
    expect(security).not.toContain("<iframe");
    expect(collectors).not.toContain("/admin/auth/");

    // Admin 2.0 (ticket 41): Auth events and Auth security are the Security place in the rail.
    expect(places).toContain('label: "Security", path: "/security"');
    expect(routes).toContain('<Route path="/security" element={<SecurityPage />} />');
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

  it("keeps Saves and proposals as the two views of the Vision Matcher place (ticket 48)", () => {
    const collectors = readFileSync(join(here, "CollectorsPage.tsx"), "utf8");
    const vision = readFileSync(join(here, "VisionMatcherPage.tsx"), "utf8");
    const places = readFileSync(join(here, "../components/places.ts"), "utf8");
    const routes = readFileSync(join(here, "../AdminRoutes.tsx"), "utf8");

    expect(vision).toContain("/admin/vision/labels");
    expect(vision).toContain("/admin/vision/improve");
    expect(collectors).not.toContain("/admin/vision/");

    expect(places).toContain('label: "Vision Matcher", path: "/vision"');
    expect(routes).toContain('<Route path="/vision" element={<VisionMatcherPage />} />');
  });
});
