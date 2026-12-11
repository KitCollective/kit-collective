import { DatabaseSync } from "node:sqlite";
import { expect, test } from "vitest";

// The event store rests on node:sqlite, built into Node from 22.13 without a flag. CI runs Node 22,
// so this fails there first if a runner ever gets an older Node.
test("node:sqlite loads without a flag on this Node", () => {
  const [major = 0, minor = 0] = process.versions.node.split(".").map(Number);
  const db = new DatabaseSync(":memory:");

  expect(major > 22 || (major === 22 && minor >= 13)).toBe(true);
  expect(db.prepare("SELECT sqlite_version() AS version").get()).toHaveProperty("version");
  db.close();
});
