import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { copy } from "../src/locales";

const profileDir = join(__dirname, "../app/(tabs)/profile");
const identityApiPath = join(__dirname, "../src/api/identity.ts");
const peerProfilePath = join(__dirname, "../app/(tabs)/search/peer/[handle].tsx");
const peerIdentityPath = join(__dirname, "../src/api/peer-profile.ts");

describe("Profil Auth events (KIT-177, trimmed by Trøjerummet ticket 31)", () => {
  it("has no login history on settings, and log out everywhere in the log out sheet", () => {
    const settings = readFileSync(join(profileDir, "indstillinger.tsx"), "utf8");
    const sheet = readFileSync(join(__dirname, "../src/profile/log-out-sheet.tsx"), "utf8");
    const identityApi = readFileSync(identityApiPath, "utf8");

    expect(settings).not.toContain("Login-historik");
    expect(JSON.stringify(copy.settings)).not.toContain("Login-historik");
    expect(settings).not.toContain("fetchAuthEvents");
    expect(settings).toContain("<LogOutSheet");
    expect(sheet).toContain("revokeAllSessions");
    for (const source of [settings, sheet]) {
      expect(source).not.toMatch(/auth.security/i);
      expect(source).not.toContain("Sentinel");
      expect(source).not.toContain("dash.better-auth.com");
    }

    expect(identityApi).toContain("/v1/identity/sessions/revoke-all");
    expect(identityApi).not.toContain("/admin/auth/security");
  });

  it("does not show Auth events on Peer Profil", () => {
    const peerScreen = readFileSync(peerProfilePath, "utf8");
    const peerApi = readFileSync(peerIdentityPath, "utf8");

    expect(peerScreen).not.toContain("auth-events");
    expect(peerScreen).not.toContain("fetchAuthEvents");
    expect(peerScreen).not.toContain("Login-historik");
    expect(peerApi).not.toContain("auth-events");
  });
});
