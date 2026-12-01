// @vitest-environment jsdom
import type { IdentityMe } from "@kit/api-contract";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider } from "../auth/AuthProvider.js";
import { useApiResource } from "./use-api-resource.js";

const STAFF: IdentityMe = {
  id: "00000000-0000-4000-8000-000000000001",
  email: "staff@example.com",
  role: "admin",
  handle: "staff_one",
  aboutMe: null,
  avatarUrl: null,
  entitlement: { live: false, source: null, expires: null, trialUsed: false },
  emailVerified: true,
  fullName: null,
  phone: null,
  birthday: null,
  linkedAccounts: [],
  countryId: null,
  countryLabel: null,
  city: null,
  showCity: false,
};

const schema = { parse: (body: unknown) => String(body) };

type Seen = { path: string | null; data: string | null; loading: boolean };

let reads: string[];
let signals: (AbortSignal | null | undefined)[];
let seen: Seen[];
let before: (() => Promise<void>) | undefined;
let root: Root;

function Probe({ path }: { path: string | null }) {
  const { data, loading } = useApiResource(path, schema, { failure: "Failed", before });
  seen.push({ path, data, loading });
  return null;
}

async function show(path: string | null) {
  await act(async () =>
    root.render(
      <AuthProvider>
        <Probe path={path} />
      </AuthProvider>,
    ),
  );
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

beforeEach(async () => {
  reads = [];
  signals = [];
  seen = [];
  before = undefined;
  sessionStorage.setItem(
    "kit.admin.session",
    JSON.stringify({ token: "staff-token", user: STAFF }),
  );
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("fetch", async (input: string, init?: RequestInit) => {
    const path = new URL(input).pathname.replace(/^\/v1/, "");
    if (path === "/identity/me") {
      return new Response(JSON.stringify(STAFF));
    }
    reads.push(path);
    signals.push(init?.signal);
    return new Response(JSON.stringify(path));
  });
  root = createRoot(document.createElement("div"));
  // Signs in, with nothing to read yet.
  await show(null);
  reads = [];
  signals = [];
  seen = [];
});

afterEach(async () => {
  await act(async () => root.unmount());
  sessionStorage.clear();
  vi.unstubAllGlobals();
});

describe("useApiResource", () => {
  it("never hands out the data of another path, not for one render", async () => {
    for (const path of ["/a", "/b", null, "/a"]) {
      await show(path);
    }
    expect(seen.filter(({ path, data }) => data !== null && data !== path)).toEqual([]);
    expect(seen.at(-1)).toEqual({ path: "/a", data: "/a", loading: false });
  });

  it("reads again, and is loading, when it comes back to a path", async () => {
    await show("/a");
    await show(null);
    seen = [];
    await show("/a");
    expect(seen[0]).toEqual({ path: "/a", data: null, loading: true });
    expect(reads).toEqual(["/a", "/a"]);
  });

  it("reads nothing, and is not loading, without a path", async () => {
    await show(null);
    expect(reads).toEqual([]);
    expect(seen.at(-1)).toEqual({ path: null, data: null, loading: false });
  });

  it("stops the read that is no longer wanted", async () => {
    await show("/a");
    await show("/b");
    expect(signals.map((signal) => signal?.aborted)).toEqual([true, false]);
  });

  it("does not read a path that was left while it waited", async () => {
    let release = () => {};
    const wait = new Promise<void>((resolve) => {
      release = resolve;
    });
    before = () => wait;
    await show("/a");
    before = undefined;
    await show("/b");
    release();
    await show("/b");
    expect(reads).toEqual(["/b"]);
  });
});
