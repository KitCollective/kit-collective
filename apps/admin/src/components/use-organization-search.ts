import { adminIngestOrganizationListSchema } from "@kit/api-contract";
import { useEffect, useState } from "react";
import { apiFetch } from "../api/client.js";
import { useAuth } from "../auth/AuthProvider.js";

export type FoundOrganization = { id: string; name: string };

/** Clubs and national teams whose name contains `search`, once it has two letters. */
export function useOrganizationSearch(search: string): FoundOrganization[] {
  const { token } = useAuth();
  const [found, setFound] = useState<FoundOrganization[]>([]);

  useEffect(() => {
    const q = search.trim();
    if (!token || q.length < 2) {
      setFound([]);
      return;
    }
    let active = true;
    // Waits until typing stops.
    const timer = setTimeout(() => {
      apiFetch(`/admin/ingest/organizations?q=${encodeURIComponent(q)}`, { token })
        .then((body) => {
          if (active) {
            setFound(adminIngestOrganizationListSchema.parse(body).rows);
          }
        })
        .catch(() => {
          if (active) {
            setFound([]);
          }
        });
    }, 250);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [search, token]);

  return found;
}
