import { describe, expect, test } from "vitest";
import { createLogger } from "../src/log.js";
import { fakeClock } from "./support/clock.js";

const SECRET = "xoxb-fake-secret-4b9d2e";

function capture(secrets: string[]) {
  const lines: string[] = [];
  const log = createLogger({
    sink: (line) => lines.push(line),
    secrets,
    clock: fakeClock(new Date("2026-12-11T09:00:00Z")),
  });
  return { lines, log };
}

describe("createLogger", () => {
  test("writes one JSON line per entry with level, time, message and fields", () => {
    const { lines, log } = capture([]);

    log.info("sam started", { enabled: false });

    expect(lines.map((line) => JSON.parse(line))).toEqual([
      { level: "info", time: "2026-12-11T09:00:00.000Z", msg: "sam started", enabled: false },
    ]);
  });

  test("writes an error with its name, message and cause", () => {
    const { lines, log } = capture([]);

    log.error("store failed", new Error("disk full", { cause: new Error("ENOSPC") }));

    const entry = JSON.parse(lines[0] ?? "");
    expect(entry).toMatchObject({
      level: "error",
      msg: "store failed",
      error: { name: "Error", message: "disk full", cause: { message: "ENOSPC" } },
    });
    expect(entry.error.stack).toContain("disk full");
  });

  test("never writes a registered secret, in the message, fields, error, stack or cause", () => {
    const { lines, log } = capture([SECRET]);
    const cause = new Error(`token ${SECRET} was refused`);

    log.info(`calling with ${SECRET}`, { header: `Bearer ${SECRET}`, nested: { list: [SECRET] } });
    log.error(`failed with ${SECRET}`, new Error(`request with ${SECRET} failed`, { cause }));

    expect(lines).toHaveLength(2);
    for (const line of lines) expect(line).not.toContain(SECRET);
    expect(lines.join("\n")).toContain("[redacted]");
  });

  test("redacts a secret that holds characters JSON escapes", () => {
    const quoted = 'pa"ss\\word-91c';
    const { lines, log } = capture([quoted]);

    log.info("x", { value: quoted });

    expect(JSON.parse(lines[0] ?? "").value).toBe("[redacted]");
  });

  test("redact removes every registered secret from a text", () => {
    const { log } = capture([SECRET, "other-secret-77"]);

    expect(log.redact(`${SECRET} and other-secret-77`)).toBe("[redacted] and [redacted]");
  });
});
