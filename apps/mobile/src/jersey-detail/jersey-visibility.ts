import type { CollectionJersey, JerseyVisibility } from "@kit/api-contract";

export type VisibilityChange =
  | { kind: "unchanged" }
  | { kind: "saved"; jersey: CollectionJersey; opened: boolean }
  | { kind: "failed" };

/**
 * A tap chooses and saves (docs/design-system.md, Changes 2026-12-01): the control shows the
 * new step at once, and goes back to the step it had when the save fails. One request per choice.
 */
export async function changeJerseyVisibility(input: {
  from: JerseyVisibility;
  to: JerseyVisibility;
  save: (to: JerseyVisibility) => Promise<CollectionJersey>;
  show: (step: JerseyVisibility) => void;
}): Promise<VisibilityChange> {
  const { from, to, save, show } = input;
  if (to === from) {
    return { kind: "unchanged" };
  }

  show(to);
  try {
    const jersey = await save(to);
    return { kind: "saved", jersey, opened: to === "open_for_bids" };
  } catch {
    show(from);
    return { kind: "failed" };
  }
}
