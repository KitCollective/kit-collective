import { AUTH_EVENT_KINDS } from "@kit/domain";
import { describe, expect, it } from "vitest";
import { formatAuthEventKind } from "./auth-event-labels.js";

describe("Auth event labels", () => {
  it("names a Staff revoke as one", () => {
    expect(formatAuthEventKind("staff_revoke")).toBe("Sessions ended by Staff");
  });

  it("gives every kind its own label", () => {
    const labels = AUTH_EVENT_KINDS.map((kind) => formatAuthEventKind(kind));
    expect(labels.every((label) => typeof label === "string" && label.length > 0)).toBe(true);
    expect(new Set(labels).size).toBe(AUTH_EVENT_KINDS.length);
  });
});
