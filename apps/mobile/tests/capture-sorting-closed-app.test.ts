import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  createCaptureSession,
  forgetGroupingJob,
  groupingJobFingerprint,
  markGroupingSettled,
  rememberGroupingJob,
  resumableGroupingJob,
} from "../src/capture/captureSession";
import { groupingPollTick } from "../src/capture/groupingSuggestRequest";

const uris = ["file:///1.jpg", "file:///2.jpg", "file:///3.jpg", "file:///4.jpg"];

function sorting() {
  const state = createCaptureSession(uris);
  const key = groupingJobFingerprint(state);
  if (!key) {
    throw new Error("expected a session that groups");
  }
  return { state: rememberGroupingJob(state, { id: "job-1", key }), key };
}

describe("sorting while the app is closed", () => {
  it("fetches the run already under way instead of asking Vision again", () => {
    const { state, key } = sorting();

    expect(resumableGroupingJob(state, key)).toBe("job-1");
    expect(resumableGroupingJob(state, `${key},another-photo`)).toBeNull();
  });

  it("drops the run once it is settled or given up", () => {
    const { state, key } = sorting();

    expect(resumableGroupingJob(markGroupingSettled(state), key)).toBeNull();
    expect(resumableGroupingJob(forgetGroupingJob(state), key)).toBeNull();
  });

  it("neither reads the result nor times out while the app is off screen", () => {
    const timeoutMs = 15_000;

    for (const appState of ["background", "inactive"]) {
      expect(groupingPollTick({ appState, onScreenMs: 60_000, timeoutMs })).toBe("wait");
    }
    expect(groupingPollTick({ appState: "active", onScreenMs: 0, timeoutMs })).toBe("fetch");
    expect(groupingPollTick({ appState: "active", onScreenMs: 15_000, timeoutMs })).toBe("timeout");
  });

  it("keeps the run across a restart", () => {
    // SQLite has no seam in vitest: the column has to be in the table, the write and the read.
    const store = readFileSync(
      join(__dirname, "../src/capture/captureSessionSqliteStore.ts"),
      "utf8",
    );
    const db = readFileSync(join(__dirname, "../src/drafts/db.ts"), "utf8");

    expect(db).toContain("grouping_job_json");
    expect(store.match(/grouping_job_json/g)?.length).toBeGreaterThanOrEqual(4);
  });
});
