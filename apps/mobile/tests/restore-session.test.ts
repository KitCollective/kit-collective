import type { IdentityMe, IdentitySession } from "@kit/api-contract";
import { describe, expect, it } from "vitest";
import { identityAuthErrorFromResponse } from "../src/auth/identity-auth-error";
import { restoreSession } from "../src/auth/restore-session";

// The restore rules do not depend on the profile's fields, only on getting one.
// SAFETY: restoreSession reads only accessToken from the session.
const STORED = { accessToken: "stored-token" } as IdentitySession;
// SAFETY: the profile is passed through to the caller and never read.
const COLLECTOR = { id: "collector-1" } as IdentityMe;

function launch(fetchUser: () => Promise<IdentityMe>, stored: IdentitySession | null = STORED) {
  let kept = stored;
  const restored = restoreSession({
    readSession: async () => kept,
    fetchUser,
    deleteSession: async () => {
      kept = null;
    },
  });
  return restored.then((result) => ({ result, kept }));
}

function apiRejectsWith(error: Error) {
  return async () => {
    throw error;
  };
}

/** The error the identity API client raises for this HTTP status. */
function apiAnswers(status: number) {
  return apiRejectsWith(
    identityAuthErrorFromResponse(new Response(null, { status }), { fallbackMessage: "nope" }),
  );
}

describe("restoring the stored session at launch", () => {
  it("signs the Collector in when the API accepts the session", async () => {
    const { result, kept } = await launch(async () => COLLECTOR);

    expect(result).toEqual({ status: "signed-in", session: STORED, user: COLLECTOR });
    expect(kept).toBe(STORED);
  });

  it("keeps the stored session when the API cannot be reached", async () => {
    const { result, kept } = await launch(apiRejectsWith(new TypeError("Network request failed")));

    expect(result).toEqual({ status: "unreachable" });
    expect(kept).toBe(STORED);
  });

  it.each([429, 500, 502, 503])("keeps the stored session on HTTP %i", async (status) => {
    const { result, kept } = await launch(apiAnswers(status));

    expect(result).toEqual({ status: "unreachable" });
    expect(kept).toBe(STORED);
  });

  it("signs out and deletes a session the API rejects", async () => {
    const { result, kept } = await launch(apiAnswers(401));

    expect(result).toEqual({ status: "signed-out" });
    expect(kept).toBeNull();
  });

  it("is signed out with nothing stored", async () => {
    const { result } = await launch(async () => COLLECTOR, null);

    expect(result).toEqual({ status: "signed-out" });
  });
});
