import type { CollectionJersey, JerseyVisibility } from "@kit/api-contract";
import { describe, expect, it, vi } from "vitest";
import { createVisibilityChoices } from "./jersey-visibility";

// SAFETY: the choices only hand the saved jersey on to onSaved; no field of it is read.
const saved = { id: "jersey" } as CollectionJersey;

type Pending = { to: JerseyVisibility; resolve: () => void; reject: () => void };

function setup(loaded: JerseyVisibility) {
  const shown: JerseyVisibility[] = [];
  const requests: Pending[] = [];
  const onSaved = vi.fn();
  const onFailed = vi.fn();
  const choices = createVisibilityChoices({
    save: (to) =>
      new Promise<CollectionJersey>((resolve, reject) => {
        requests.push({ to, resolve: () => resolve(saved), reject: () => reject(new Error("no")) });
      }),
    show: (step) => shown.push(step),
    onSaved,
    onFailed,
  });
  choices.loaded(loaded);
  const sent = () => requests.map((request) => request.to);
  // The save loop moves on in microtasks after a request settles.
  const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
  return { choices, shown, requests, sent, onSaved, onFailed, settle };
}

describe("choosing a visibility step", () => {
  it("shows the new step at once and saves it in one request", async () => {
    const { choices, shown, requests, sent, onSaved } = setup("private");

    const done = choices.choose("open_for_bids");
    expect(shown).toEqual(["open_for_bids"]);
    expect(sent()).toEqual(["open_for_bids"]);

    requests[0]?.resolve();
    await done;
    expect(sent()).toEqual(["open_for_bids"]);
    expect(shown).toEqual(["open_for_bids"]);
    expect(onSaved.mock.calls).toEqual([[saved, { opened: true }]]);
  });

  it("goes back to the step the server holds when the save fails", async () => {
    const { choices, shown, requests, onSaved, onFailed } = setup("open_for_bids");

    const done = choices.choose("private");
    requests[0]?.reject();
    await done;

    expect(shown).toEqual(["private", "open_for_bids"]);
    expect(onFailed).toHaveBeenCalledTimes(1);
    expect(onSaved).not.toHaveBeenCalled();
  });

  it("says the jersey opened only when the new step is open for bids", async () => {
    const { choices, requests, onSaved } = setup("open_for_bids");

    const done = choices.choose("visible");
    requests[0]?.resolve();
    await done;

    expect(onSaved.mock.calls).toEqual([[saved, { opened: false }]]);
  });

  it("sends nothing when the chosen step is the one the jersey has", async () => {
    const { choices, sent } = setup("visible");

    await choices.choose("visible");

    expect(sent()).toEqual([]);
  });

  it("keeps a tap made while a save is under way and saves it next", async () => {
    const { choices, shown, requests, sent, onSaved, settle } = setup("visible");

    const done = choices.choose("private");
    void choices.choose("open_for_bids");
    expect(shown).toEqual(["private", "open_for_bids"]);
    expect(sent()).toEqual(["private"]);

    requests[0]?.resolve();
    await settle();
    expect(sent()).toEqual(["private", "open_for_bids"]);
    requests[1]?.resolve();
    await done;

    expect(shown).toEqual(["private", "open_for_bids"]);
    expect(onSaved).toHaveBeenLastCalledWith(saved, { opened: true });
  });

  it("saves only the latest of several taps made during one save", async () => {
    const { choices, requests, sent, settle } = setup("visible");

    const done = choices.choose("private");
    void choices.choose("open_for_bids");
    void choices.choose("visible");
    void choices.choose("open_for_bids");

    requests[0]?.resolve();
    await settle();
    requests[1]?.resolve();
    await done;

    expect(sent()).toEqual(["private", "open_for_bids"]);
  });

  it("sends no second request when the taps end on the step being saved", async () => {
    const { choices, requests, sent } = setup("visible");

    const done = choices.choose("private");
    void choices.choose("open_for_bids");
    void choices.choose("private");
    requests[0]?.resolve();
    await done;

    expect(sent()).toEqual(["private"]);
  });

  it("still saves the newer choice when the save before it fails", async () => {
    const { choices, shown, requests, sent, onFailed, settle } = setup("visible");

    const done = choices.choose("private");
    void choices.choose("open_for_bids");
    requests[0]?.reject();
    await settle();
    requests[1]?.resolve();
    await done;

    expect(sent()).toEqual(["private", "open_for_bids"]);
    expect(shown).toEqual(["private", "open_for_bids"]);
    expect(onFailed).toHaveBeenCalledTimes(1);
  });
});
