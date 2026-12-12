import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { openStore, type Store } from "../src/store.js";
import { fakeClock } from "./support/clock.js";

let dir: string;
const opened: Store[] = [];

function open(path: string, clock = fakeClock(new Date("2026-12-11T09:00:00Z"))): Store {
  const store = openStore(path, clock);
  opened.push(store);
  return store;
}

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "sam-store-"));
});

afterEach(() => {
  for (const store of opened.splice(0)) store.close();
  rmSync(dir, { recursive: true, force: true });
});

describe("recordEvent handles each event id once", () => {
  test("the first time an event id is seen it is new", () => {
    const store = open(":memory:");

    expect(store.recordEvent({ id: "delivery-1", source: "github" })).toBe(true);
  });

  test("a repeated event id is ignored", () => {
    const store = open(":memory:");
    store.recordEvent({ id: "delivery-1", source: "github" });

    expect(store.recordEvent({ id: "delivery-1", source: "github" })).toBe(false);
  });

  test("a repeated event id is ignored even from another source", () => {
    const store = open(":memory:");
    store.recordEvent({ id: "click-1", source: "slack" });

    expect(store.recordEvent({ id: "click-1", source: "github" })).toBe(false);
  });

  test("different event ids are each new", () => {
    const store = open(":memory:");

    expect(store.recordEvent({ id: "delivery-1", source: "github" })).toBe(true);
    expect(store.recordEvent({ id: "click-1", source: "slack" })).toBe(true);
  });

  test("a repeated event id stays ignored after the store file is reopened", () => {
    const path = join(dir, "sam.sqlite");
    const first = open(path);
    first.recordEvent({ id: "delivery-1", source: "github" });
    first.close();
    opened.splice(opened.indexOf(first), 1);

    const second = open(path);

    expect(second.recordEvent({ id: "delivery-1", source: "github" })).toBe(false);
    expect(second.recordEvent({ id: "delivery-2", source: "github" })).toBe(true);
  });

  test("the first sighting keeps its source and the time from the clock", () => {
    const clock = fakeClock(new Date("2026-12-11T09:00:00Z"));
    const store = open(":memory:", clock);
    store.recordEvent({ id: "click-1", source: "slack" });
    clock.advance(60_000);
    store.recordEvent({ id: "click-1", source: "github" });

    expect(store.firstSeen("click-1")).toEqual({
      id: "click-1",
      source: "slack",
      firstSeenAt: new Date("2026-12-11T09:00:00Z"),
    });
  });

  test("an event id never seen has no first sighting", () => {
    const store = open(":memory:");

    expect(store.firstSeen("delivery-404")).toBeUndefined();
  });
});

describe("migrations", () => {
  test("a fresh store is at the latest schema version", () => {
    const store = open(":memory:");

    expect(store.schemaVersion()).toBe(2);
  });

  test("opening the same file again applies nothing twice and keeps the data", () => {
    const path = join(dir, "sam.sqlite");
    const first = open(path);
    first.recordEvent({ id: "delivery-1", source: "github" });
    first.close();
    opened.splice(opened.indexOf(first), 1);

    const second = open(path);

    expect(second.schemaVersion()).toBe(2);
    expect(second.firstSeen("delivery-1")?.source).toBe("github");
  });

  test("a store file from a newer Sam is refused", () => {
    const path = join(dir, "sam.sqlite");
    const first = open(path);
    first.close();
    opened.splice(opened.indexOf(first), 1);
    bumpVersion(path, 99);

    expect(() => open(path)).toThrow(
      "event store schema version 99 is newer than this Sam knows (2)",
    );
  });
});

function bumpVersion(path: string, version: number): void {
  // A store written by a later Sam: only the version marker matters here.
  const db = new DatabaseSync(path);
  db.exec(`PRAGMA user_version = ${version}`);
  db.close();
}
