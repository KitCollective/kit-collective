import { useCallback } from "react";
import { resolvePhotoUrl } from "@/api/collection";
import { useAuth } from "@/auth/AuthProvider";

export type MarkSource = { uri: string | null; headers?: Record<string, string> };

/**
 * Turns a mark path (see `markPath`) into a `Crest`'s `uri` and `headers`: marks are served
 * only to a signed-in Collector. Without a path or a session the crest keeps its letter.
 */
export function useMarks(): (path: string | null) => MarkSource {
  const { accessToken } = useAuth();
  return useCallback(
    (path: string | null) =>
      path && accessToken
        ? { uri: resolvePhotoUrl(path), headers: { Authorization: `Bearer ${accessToken}` } }
        : { uri: null },
    [accessToken],
  );
}
