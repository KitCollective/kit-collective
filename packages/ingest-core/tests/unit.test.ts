import { describe, expect, it } from "vitest";
import { canonicalRequestString, signatureHeaderValue, verifySignature } from "../src/hmac.js";
import { canonicalSeasonLabel } from "../src/season-label.js";

describe("season label", () => {
  it("normalizes season labels", () => {
    expect(canonicalSeasonLabel("2010-11")).toBe("2010/11");
    expect(canonicalSeasonLabel("2010/2011")).toBe("2010/11");
    expect(canonicalSeasonLabel("2010")).toBe("2010");
    expect(canonicalSeasonLabel("1999-00")).toBe("1999/00");
    expect(canonicalSeasonLabel("junk")).toBeUndefined();
  });
});

describe("HMAC", () => {
  const secret = "test-secret";
  const body = JSON.stringify({ hello: "world" });
  const ts = 1_800_000_000;
  const payload = canonicalRequestString({
    timestamp: String(ts),
    method: "post",
    pathWithQuery: "/v1/ingest/jobs",
    body,
  });

  it("accepts a valid signature within tolerance", () => {
    const header = signatureHeaderValue(secret, payload);
    expect(header.startsWith("v1=")).toBe(true);
    expect(
      verifySignature({
        secret,
        signature: header,
        timestamp: String(ts),
        payload,
        nowSeconds: ts + 10,
      }),
    ).toMatchObject({ ok: true });
  });

  it("rejects tampering, stale timestamps and missing headers", () => {
    const header = signatureHeaderValue(secret, payload);
    expect(
      verifySignature({
        secret,
        signature: header,
        timestamp: String(ts),
        payload: `${payload}x`,
        nowSeconds: ts,
      }).ok,
    ).toBe(false);
    expect(
      verifySignature({
        secret,
        signature: header,
        timestamp: String(ts),
        payload,
        nowSeconds: ts + 301,
      }).ok,
    ).toBe(false);
    expect(
      verifySignature({
        secret,
        signature: undefined,
        timestamp: String(ts),
        payload,
        nowSeconds: ts,
      }).ok,
    ).toBe(false);
    expect(
      verifySignature({
        secret: "other",
        signature: header,
        timestamp: String(ts),
        payload,
        nowSeconds: ts,
      }).ok,
    ).toBe(false);
  });
});
