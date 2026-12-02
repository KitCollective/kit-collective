/**
 * "Gør fotos klar" starts in the picker, before the capture session exists, and goes on in the
 * bulk overview. What it has shown and been told travels here, in memory: progress, the deck and
 * the condition answer. Only the session it was stamped with picks it up.
 */
import type { JerseyCondition } from "@kit/domain";
import type { PrepareProgress } from "./preparePhotos";

export type PrepareHandoff = {
  sessionId: string | null;
  progress: PrepareProgress;
  condition: JerseyCondition | null;
  questionClosed: boolean;
};

let pending: PrepareHandoff | null = null;

export function handOffPrepare(handoff: PrepareHandoff | null): void {
  pending = handoff;
}

/** The picker's handoff, while the session is being built (not yet any session's). */
export function preparingHandoff(): PrepareHandoff | null {
  return pending?.sessionId === null ? pending : null;
}

/** Ties the handoff to the session the picked photos became. */
export function stampPrepareHandoff(sessionId: string): void {
  if (pending && pending.sessionId === null) {
    pending = { ...pending, sessionId };
  }
}

/** The handoff for this session, if the picker made one for it. */
export function prepareHandoffFor(sessionId: string | undefined): PrepareHandoff | null {
  return sessionId && pending?.sessionId === sessionId ? pending : null;
}

/** Picked up: a later visit to the same session starts fresh. */
export function clearPrepareHandoff(sessionId: string | undefined): void {
  if (sessionId && pending?.sessionId === sessionId) {
    pending = null;
  }
}
