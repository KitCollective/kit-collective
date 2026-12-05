import { describe, expect, it } from "vitest";
import { createCaptureSession } from "../src/capture/captureSession";
import { groupingOpenRequest, uploadGroupingInBatches } from "../src/capture/groupingPrepare";

const URIS = Array.from({ length: 23 }, (_, index) => `file:///photos/p-${index}.jpg`);

function deferred() {
  let release: () => void = () => undefined;
  const promise = new Promise<void>((resolve) => {
    release = resolve;
  });
  return { promise, release };
}

describe("uploading the photos for grouping in small batches", () => {
  it("sends the first batch before every photo is made small", async () => {
    const state = createCaptureSession(URIS);
    const read: string[] = [];
    let readWhenFirstSent = -1;

    await uploadGroupingInBatches(state, URIS, {
      batchSize: 5,
      read: async (uri) => {
        read.push(uri);
        return `b64:${uri}`;
      },
      send: async () => {
        if (readWhenFirstSent < 0) {
          readWhenFirstSent = read.length;
        }
      },
    });

    expect(readWhenFirstSent).toBeGreaterThanOrEqual(5);
    expect(readWhenFirstSent).toBeLessThan(URIS.length);
  });

  it("sends every photo once, in order, no batch larger than the batch size", async () => {
    const state = createCaptureSession(URIS);
    const batches: string[][] = [];

    const outcome = await uploadGroupingInBatches(state, URIS, {
      batchSize: 5,
      read: async (uri) => `b64:${uri}`,
      send: async (photos) => {
        batches.push(photos.map((photo) => photo.photoId));
      },
    });

    expect(batches.every((batch) => batch.length <= 5)).toBe(true);
    expect(batches.flat()).toEqual(URIS.map((uri) => state.photoIdByUri?.[uri]));
    expect(outcome).toEqual({ uploadedUris: URIS, failedUris: [] });
  });

  it("sends one batch at a time and does not make photos small far ahead of a slow upload", async () => {
    const state = createCaptureSession(URIS);
    const first = deferred();
    let sending = 0;
    let mostAtOnce = 0;
    let sends = 0;
    let readsWhileFirstWaits = 0;
    let firstWaiting = false;

    const run = uploadGroupingInBatches(state, URIS, {
      batchSize: 5,
      read: async (uri) => {
        if (firstWaiting) {
          readsWhileFirstWaits += 1;
        }
        return `b64:${uri}`;
      },
      send: async () => {
        sending += 1;
        mostAtOnce = Math.max(mostAtOnce, sending);
        sends += 1;
        if (sends === 1) {
          firstWaiting = true;
          await first.promise;
          firstWaiting = false;
        }
        sending -= 1;
      },
    });
    await new Promise((resolve) => setTimeout(resolve, 20));
    const readAheadWhileStuck = readsWhileFirstWaits;
    first.release();
    await run;

    expect(mostAtOnce).toBe(1);
    // Two batches may wait behind the one being sent, never the whole pile.
    expect(readAheadWhileStuck).toBeLessThanOrEqual(12);
  });

  it("counts a photo once its batch is uploaded, and keeps a failed read or send apart", async () => {
    const state = createCaptureSession(URIS.slice(0, 10));
    const counted: string[] = [];
    let sends = 0;

    const outcome = await uploadGroupingInBatches(state, URIS.slice(0, 10), {
      batchSize: 5,
      read: async (uri) => {
        if (uri === URIS[2]) {
          throw new Error("unreadable");
        }
        return `b64:${uri}`;
      },
      send: async () => {
        sends += 1;
        if (sends === 2) {
          throw new Error("network");
        }
      },
      onUploaded: (uri) => counted.push(uri),
    });

    const firstBatch = [URIS[0], URIS[1], URIS[3], URIS[4], URIS[5]];
    expect(counted).toEqual(firstBatch);
    expect(outcome.uploadedUris).toEqual(firstBatch);
    expect(outcome.failedUris).toEqual([URIS[2], URIS[6], URIS[7], URIS[8], URIS[9]]);
  });
});

describe("opening a grouping job", () => {
  const SESSION = "0b7c1e2a-4d5f-4a6b-8c9d-0e1f2a3b4c5d";
  const PRIOR = "1c8d2f3b-5e6a-4b7c-9dae-1f2a3b4c5d6e";

  it("needs two photos, or one photo and a jersey to join", () => {
    expect(groupingOpenRequest({ sessionId: SESSION, photoCount: 1, priorGroups: [] })).toBeNull();
    expect(
      groupingOpenRequest({
        sessionId: SESSION,
        photoCount: 1,
        priorGroups: [{ photoIds: [PRIOR] }],
      }),
    ).toEqual({ sessionId: SESSION, priorGroups: [{ photoIds: [PRIOR] }] });
    expect(groupingOpenRequest({ sessionId: SESSION, photoCount: 2, priorGroups: [] })).toEqual({
      sessionId: SESSION,
    });
  });

  it("drops ids that are not uuids rather than failing the job", () => {
    expect(
      groupingOpenRequest({
        sessionId: "local-1",
        photoCount: 3,
        priorGroups: [{ photoIds: ["file:///a.jpg"] }, { photoIds: [PRIOR, "x"] }],
      }),
    ).toEqual({ priorGroups: [{ photoIds: [PRIOR] }] });
  });
});
