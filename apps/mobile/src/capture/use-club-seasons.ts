import { useCallback, useEffect, useState } from "react";
import { fetchClubSeasons } from "@/api/catalog";

type Season = { id: string; label: string };

/** The seasons of one club or national team, for answering which one a jersey is from. */
export function useClubSeasons(accessToken: string | null, sideId: string | null) {
  const [result, setResult] = useState<{ sideId: string; seasons: Season[] | null } | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    void attempt;
    if (!accessToken || !sideId) {
      return;
    }
    let cancelled = false;
    setResult(null);
    fetchClubSeasons(accessToken, sideId)
      .then((response) => {
        if (!cancelled) {
          setResult({ sideId, seasons: response.seasons });
        }
      })
      .catch(() => {
        if (!cancelled) {
          setResult({ sideId, seasons: null });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [accessToken, attempt, sideId]);

  const current = result && result.sideId === sideId ? result : null;
  return {
    seasons: current?.seasons ?? null,
    failed: current !== null && current.seasons === null,
    retry: useCallback(() => setAttempt((count) => count + 1), []),
  };
}
