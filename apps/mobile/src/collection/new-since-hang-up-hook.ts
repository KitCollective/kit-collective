import { useCallback, useEffect, useRef, useState } from "react";
import { securePromptStore } from "@/profile-prompt/secure-prompt-store";
import { newIdsForVisit, visitOnFocus } from "./new-since-hang-up";

const NOTHING_NEW: ReadonlySet<string> = new Set();

/**
 * The jerseys Samling marks "Ny" in this visit (rule in `new-since-hang-up.ts`). `focused` is
 * Samling's screen focus. Call `stepIntoSubPage` before opening a jersey or a side page, so the
 * way back stays in the same visit.
 */
export function useNewSinceHangUp(userId: string | null, focused: boolean) {
  const [newIds, setNewIds] = useState<ReadonlySet<string>>(NOTHING_NEW);
  const visitRef = useRef<string | null>(null);
  const subPageRef = useRef(false);

  useEffect(() => {
    if (!focused || !userId) {
      return;
    }
    const visit = visitOnFocus(visitRef.current, subPageRef.current, () =>
      String(Date.now() + Math.random()),
    );
    visitRef.current = visit;
    subPageRef.current = false;
    let active = true;
    void newIdsForVisit(securePromptStore, userId, visit).then((ids) => {
      if (active) {
        setNewIds(ids);
      }
    });
    return () => {
      active = false;
    };
  }, [focused, userId]);

  const stepIntoSubPage = useCallback(() => {
    subPageRef.current = true;
  }, []);

  return { newIds, stepIntoSubPage };
}
