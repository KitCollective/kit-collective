import { describe, expect, it } from "vitest";
import { applyGroupingSuggestion, createCaptureSession } from "../src/capture/captureSession";
import type { CaptureSessionState } from "../src/capture/captureSessionTypes";
import {
  groupsStillToPlace,
  growingPileId,
  prepareGroupingPhotos,
} from "../src/capture/groupingPrepare";
import { exportPickedPhotos } from "../src/capture/ownPicker";
import {
  clearPrepareHandoff,
  handOffPrepare,
  prepareHandoffFor,
  preparingHandoff,
  stampPrepareHandoff,
} from "../src/capture/prepareHandoff";
import { photoReady, prepareView, startPrepare } from "../src/capture/preparePhotos";

const URIS = Array.from({ length: 8 }, (_, index) => `file:///photos/p-${index}.jpg`);

function session(): CaptureSessionState {
  return createCaptureSession(URIS);
}

function idsOf(state: CaptureSessionState, from: number, to: number): string[] {
  return URIS.slice(from, to).map((uri) => state.photoIdByUri![uri]!);
}

function placed(state: CaptureSessionState, from: number, to: number): CaptureSessionState {
  return applyGroupingSuggestion(state, {
    groups: [{ photoIds: idsOf(state, from, to), confidence: 90 }],
  });
}

describe("Gør fotos klar", () => {
  it("counts a photo as ready when it is both copied and made smaller for Vision", () => {
    let progress = startPrepare(4, { withExport: true });
    for (const uri of URIS.slice(0, 4)) {
      progress = photoReady(progress, "exported", uri);
    }

    expect(prepareView(progress)).toMatchObject({
      title: "Gør 4 fotos klar",
      counter: "2 af 4",
      done: 2,
      total: 4,
    });

    for (const uri of URIS.slice(0, 4)) {
      progress = photoReady(progress, "prepared", uri);
    }
    expect(prepareView(progress).counter).toBe("4 af 4");
  });

  it("counts only the Vision half for photos that were app files already", () => {
    const progress = photoReady(startPrepare(3, { withExport: false }), "prepared", URIS[0]!);

    expect(prepareView(progress).counter).toBe("1 af 3");
  });

  it("puts each ready photo on top of the deck and keeps the newest three", () => {
    let progress = startPrepare(8, { withExport: true });
    for (const uri of URIS.slice(0, 5)) {
      progress = photoReady(progress, "exported", uri);
    }

    expect(prepareView(progress).deck).toEqual([URIS[2], URIS[3], URIS[4]]);
  });

  it("never counts past the photos it was given", () => {
    let progress = startPrepare(1, { withExport: false });
    progress = photoReady(progress, "prepared", URIS[0]!);
    progress = photoReady(progress, "prepared", URIS[1]!);

    expect(prepareView(progress).done).toBe(1);
  });
});

describe("progress from the photo copy", () => {
  it("tells each copied photo as it is done, in order, and not the ones that failed", async () => {
    const told: string[] = [];

    await exportPickedPhotos(["ph://a", "ph://b", "ph://c"], {
      fileUri: async (id) => {
        if (id === "ph://b") {
          throw new Error("only in iCloud");
        }
        return id;
      },
      toJpeg: async (uri) => `${uri}.jpg`,
      onExported: (uri) => told.push(uri),
    });

    expect(told).toEqual(["ph://a.jpg", "ph://c.jpg"]);
  });
});

describe("progress from making the photos smaller for Vision", () => {
  it("tells each photo that is ready and leaves a failed one out of the request", async () => {
    const state = session();
    const told: string[] = [];

    const result = await prepareGroupingPhotos(state, URIS.slice(0, 3), {
      read: async (uri) => {
        if (uri === URIS[1]) {
          throw new Error("unreadable");
        }
        return `base64:${uri}`;
      },
      onPrepared: (uri) => told.push(uri),
    });

    expect(told).toEqual([URIS[0], URIS[2]]);
    expect(result.failedUris).toEqual([URIS[1]]);
    expect(result.photos.map((photo) => photo.photoId)).toEqual([
      state.photoIdByUri![URIS[0]!],
      state.photoIdByUri![URIS[2]!],
    ]);
  });
});

describe("piles that arrive while Vision is still sorting", () => {
  it("places only the piles that still hold a photo without a jersey", () => {
    const first = placed(session(), 0, 2);
    const known = { photoIds: idsOf(first, 0, 2), confidence: 90 };
    const grown = { photoIds: idsOf(first, 2, 4), confidence: 90 };

    expect(groupsStillToPlace(first, [known, grown])).toEqual([grown]);
  });

  it("places a pile that grew since the last look", () => {
    const first = placed(session(), 0, 2);
    const grew = { photoIds: idsOf(first, 0, 3), confidence: 90 };

    expect(groupsStillToPlace(first, [grew])).toEqual([grew]);
  });
});

describe("the pile that may still grow", () => {
  it("is the one holding the newest placed photo while Vision is sorting", () => {
    const state = placed(placed(session(), 0, 2), 2, 5);

    expect(growingPileId(state, { analyzing: true })).toBe(state.drafts[1]?.id);
  });

  it("is none once sorting has ended", () => {
    const state = placed(session(), 0, 2);

    expect(growingPileId(state, { analyzing: false })).toBeNull();
  });

  it("is none before the first pile", () => {
    expect(growingPileId(session(), { analyzing: true })).toBeNull();
  });
});

describe("Gør fotos klar across the picker and the overview", () => {
  const progress = startPrepare(5, { withExport: true });
  const handoff = { sessionId: null, progress, condition: 7, questionClosed: false } as const;

  it("goes only to the session the picked photos became, and only once", () => {
    handOffPrepare({ ...handoff });
    stampPrepareHandoff("session-a");

    expect(prepareHandoffFor("session-b")).toBeNull();
    expect(prepareHandoffFor("session-a")?.condition).toBe(7);
    clearPrepareHandoff("session-b");
    expect(prepareHandoffFor("session-a")?.condition).toBe(7);
    clearPrepareHandoff("session-a");
    expect(prepareHandoffFor("session-a")).toBeNull();
  });

  it("is not picked up before it is stamped with a session", () => {
    handOffPrepare({ ...handoff });

    expect(preparingHandoff()?.progress.total).toBe(5);
    expect(prepareHandoffFor("session-a")).toBeNull();
    handOffPrepare(null);
  });

  it("is not shown again for a later pick once a session has it", () => {
    handOffPrepare({ ...handoff });
    stampPrepareHandoff("session-a");

    expect(preparingHandoff()).toBeNull();
    clearPrepareHandoff("session-a");
  });
});
