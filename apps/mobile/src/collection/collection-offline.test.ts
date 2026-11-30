import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { isUnreachable, retryWhileOffline } from "@/collection/collection-offline";

function named(name: string): Error {
  const error = new Error("failed");
  error.name = name;
  return error;
}

describe("isUnreachable", () => {
  it("is true when the request never got an answer", () => {
    expect(isUnreachable(new TypeError("Network request failed"))).toBe(true);
  });

  it("is false when the API answered, also with an error or a body that does not parse", () => {
    expect(isUnreachable(named("CollectionFetchError"))).toBe(false);
    expect(isUnreachable(named("ZodError"))).toBe(false);
  });
});

describe("retryWhileOffline", () => {
  let wake: ((state: string) => void) | null = null;
  const remove = vi.fn();
  const appState = {
    addEventListener: (_type: "change", listener: (state: string) => void) => {
      wake = listener;
      return { remove };
    },
  };

  beforeEach(() => {
    vi.useFakeTimers();
    wake = null;
    remove.mockClear();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("tries again on a timer and when the app comes back to the front", () => {
    const reload = vi.fn();
    retryWhileOffline(reload, appState);
    expect(reload).not.toHaveBeenCalled();

    vi.advanceTimersByTime(15_000);
    expect(reload).toHaveBeenCalledTimes(1);

    wake?.("background");
    wake?.("active");
    expect(reload).toHaveBeenCalledTimes(2);
  });

  it("stops trying once the connection is back", () => {
    const reload = vi.fn();
    retryWhileOffline(reload, appState)();
    vi.advanceTimersByTime(60_000);
    expect(reload).not.toHaveBeenCalled();
    expect(remove).toHaveBeenCalledTimes(1);
  });
});
