import { describe, expect, it } from "vitest";
import {
  applyGroupingSuggestion,
  applySharedSize,
  createCaptureSession,
  createMemoryCaptureSessionStore,
  reloadCaptureSession,
  setDraftCatalogSide,
} from "../src/capture/captureSession";
import type { CaptureSessionState, DraftIdentityRead } from "../src/capture/captureSessionTypes";
import { identityRunKey, isIdentityReadNeeded } from "../src/capture/identityDraftQueue";
import { finishPiles, movePhoto, pilesView, restorePiles } from "../src/capture/pileMoves";

const URIS = Array.from({ length: 6 }, (_, index) => `file:///photos/p-${index}.jpg`);

/** Two jerseys (three photos, two photos) and one loose photo. */
function grouped(): CaptureSessionState {
  const session = createCaptureSession(URIS);
  const ids = URIS.map((uri) => session.photoIdByUri![uri]!);
  return applyGroupingSuggestion(session, {
    groups: [
      { photoIds: ids.slice(0, 3), confidence: 90 },
      { photoIds: ids.slice(3, 5), confidence: 60 },
    ],
  });
}

const uris = (state: CaptureSessionState, index: number) =>
  state.drafts[index]!.photos.map((photo) => photo.uri);

describe("moving a photo by tapping it and then its pile", () => {
  it("takes the photo out of one jersey and into the other", () => {
    const state = grouped();
    const moved = movePhoto(state, URIS[2]!, { kind: "jersey", draftId: state.drafts[1]!.id });

    expect(uris(moved, 0)).toEqual([URIS[0], URIS[1]]);
    expect(uris(moved, 1)).toEqual([URIS[3], URIS[4], URIS[2]]);
    expect(moved.drafts[1]!.photos.every((photo) => photo.role !== null)).toBe(true);
  });

  it("keeps a front on the jersey that lost it", () => {
    const state = grouped();
    const moved = movePhoto(state, URIS[0]!, { kind: "jersey", draftId: state.drafts[1]!.id });
    expect(moved.drafts[0]!.photos.map((photo) => photo.role)).toContain("front");
  });

  it("places a photo that had no jersey", () => {
    const state = grouped();
    const moved = movePhoto(state, URIS[5]!, { kind: "jersey", draftId: state.drafts[0]!.id });
    expect(moved.unboundUris).toEqual([]);
    expect(uris(moved, 0)).toContain(URIS[5]);
  });

  it("makes a new jersey that takes the shared size", () => {
    const moved = movePhoto(applySharedSize(grouped(), "xl"), URIS[2]!, { kind: "new" });
    expect(moved.drafts).toHaveLength(3);
    expect(uris(moved, 2)).toEqual([URIS[2]]);
    expect(moved.drafts[2]).toMatchObject({ size: "xl", sizeSelected: true });
    expect(moved.drafts[2]!.photos[0]!.role).toBe("front");
  });

  it("drops a jersey that has no photo left", () => {
    let state = grouped();
    const target = { kind: "jersey", draftId: state.drafts[0]!.id } as const;
    state = movePhoto(movePhoto(state, URIS[3]!, target), URIS[4]!, target);
    expect(state.drafts).toHaveLength(1);
    expect(state.activeDraftId).toBe(state.drafts[0]!.id);
  });

  it("does nothing onto the jersey the photo is already in, or a full one", () => {
    const state = grouped();
    expect(movePhoto(state, URIS[0]!, { kind: "jersey", draftId: state.drafts[0]!.id })).toBe(
      state,
    );
  });

  it("keeps what is known about a named jersey, and reads an unnamed one again", () => {
    let state = grouped();
    state = setDraftCatalogSide(state, state.drafts[0]!.id, {
      id: "c",
      label: "Arsenal",
      kind: "club",
    });
    const read = (index: number): DraftIdentityRead => ({
      key: identityRunKey(state.drafts[index]!),
      jobId: "job",
      suggestion: null,
      applied: true,
      catalogMiss: false,
      catalogMissHint: null,
    });
    state = {
      ...state,
      drafts: state.drafts.map((draft, index) => ({ ...draft, identityRead: read(index) })),
    };

    const moved = movePhoto(state, URIS[2]!, { kind: "jersey", draftId: state.drafts[1]!.id });

    expect(isIdentityReadNeeded(moved.drafts[0]!)).toBe(false);
    expect(isIdentityReadNeeded(moved.drafts[1]!)).toBe(true);
  });

  it("can be taken back, and Færdig settles the unsure piles", () => {
    const store = createMemoryCaptureSessionStore();
    const state: CaptureSessionState = { ...grouped(), store };
    const moved = movePhoto(state, URIS[2]!, { kind: "new" });
    const restored = restorePiles(moved, state);
    expect(uris(restored, 0)).toEqual(uris(state, 0));
    expect(restored.drafts).toHaveLength(2);
    expect(reloadCaptureSession(store)!.drafts).toHaveLength(2);

    expect(finishPiles(restored).drafts.some((draft) => draft.needsCheck)).toBe(false);
  });
});

describe("the piles", () => {
  it("lists each jersey, then the photos without one", () => {
    const view = pilesView(grouped(), { selectedUri: null });
    expect(view.map((pile) => [pile.title, pile.trailing, pile.canTake])).toEqual([
      ["Trøje 1", "3 fotos", false],
      ["Trøje 2", "2 fotos", false],
      ["Fotos uden trøje", "1 foto", false],
    ]);
  });

  it("offers Flyt hertil on every jersey but the one holding the chosen photo", () => {
    const view = pilesView(grouped(), { selectedUri: URIS[0]! });
    expect(view.map((pile) => [pile.canTake, pile.trailing])).toEqual([
      [false, "3 fotos"],
      [true, "Flyt hertil"],
      [false, "1 foto"],
    ]);
  });

  it("marks the pile Vision was unsure about", () => {
    const view = pilesView(grouped(), { selectedUri: null });
    expect(view.map((pile) => pile.pill)).toEqual([null, "Tjek bunke", null]);
  });
});
