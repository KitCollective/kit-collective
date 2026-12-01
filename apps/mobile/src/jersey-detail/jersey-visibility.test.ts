import type { CollectionJersey, JerseyVisibility } from "@kit/api-contract";
import { describe, expect, it, vi } from "vitest";
import { changeJerseyVisibility } from "./jersey-visibility";

// SAFETY: the function under test only hands the saved jersey back; no field of it is read.
const saved = { id: "jersey" } as CollectionJersey;

describe("choosing a visibility step", () => {
  it("shows the new step at once and saves it in one request", async () => {
    const shown: JerseyVisibility[] = [];
    let release: (jersey: CollectionJersey) => void = () => {};
    const save = vi.fn(
      () =>
        new Promise<CollectionJersey>((resolve) => {
          release = resolve;
        }),
    );

    const pending = changeJerseyVisibility({
      from: "private",
      to: "open_for_bids",
      save,
      show: (step) => shown.push(step),
    });

    expect(shown).toEqual(["open_for_bids"]);
    release(saved);
    expect(await pending).toEqual({ kind: "saved", jersey: saved, opened: true });
    expect(save.mock.calls).toEqual([["open_for_bids"]]);
    expect(shown).toEqual(["open_for_bids"]);
  });

  it("goes back to the step it had when the save fails", async () => {
    const shown: JerseyVisibility[] = [];

    const result = await changeJerseyVisibility({
      from: "open_for_bids",
      to: "private",
      save: () => Promise.reject(new Error("offline")),
      show: (step) => shown.push(step),
    });

    expect(result).toEqual({ kind: "failed" });
    expect(shown).toEqual(["private", "open_for_bids"]);
  });

  it("says the jersey opened only when the new step is open for bids", async () => {
    const result = await changeJerseyVisibility({
      from: "open_for_bids",
      to: "visible",
      save: async () => saved,
      show: () => {},
    });

    expect(result).toEqual({ kind: "saved", jersey: saved, opened: false });
  });

  it("does nothing when the chosen step is the one it has", async () => {
    const save = vi.fn(async () => saved);
    const show = vi.fn();

    expect(await changeJerseyVisibility({ from: "visible", to: "visible", save, show })).toEqual({
      kind: "unchanged",
    });
    expect(save).not.toHaveBeenCalled();
    expect(show).not.toHaveBeenCalled();
  });
});
