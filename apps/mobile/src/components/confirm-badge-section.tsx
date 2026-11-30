import type { CatalogPickerItem } from "@kit/api-contract";
import { useEffect, useState } from "react";
import { fetchSeasonPatches } from "@/api/catalog";
import { useAuth } from "@/auth/AuthProvider";
import { setDraftBadge, setDraftBadgeEnabled } from "@/capture/captureSession";
import type { CaptureJerseyDraft, CaptureSessionMutator } from "@/capture/captureSessionTypes";
import { markConfirmBadgeEdited } from "@/capture/confirmManualEdits";
import { CatalogPickerModal } from "@/components/catalog-picker-modal";
import { copy } from "@/locales";
import { ListRow } from "@/ui";

type ConfirmBadgeSectionProps = {
  draft: CaptureJerseyDraft;
  mutate: CaptureSessionMutator;
};

const NO_BADGE_ID = "none";

/**
 * The optional Badge row of Trøjens detaljer: the season's sleeve patches, or none, picked on
 * the same full-screen place as club and season.
 */
export function ConfirmBadgeSection({ draft, mutate }: ConfirmBadgeSectionProps) {
  const { accessToken } = useAuth();
  const noBadge = { id: NO_BADGE_ID, label: copy.capture.badge.noBadge };
  const [open, setOpen] = useState(false);
  const [livePatches, setLivePatches] = useState<CatalogPickerItem[]>([]);
  const [patchesLoading, setPatchesLoading] = useState(false);
  const [patchesError, setPatchesError] = useState<string | null>(null);

  useEffect(() => {
    if (!accessToken || !open || !draft.seasonId) {
      setLivePatches([]);
      setPatchesLoading(false);
      setPatchesError(null);
      return;
    }

    let cancelled = false;
    setLivePatches([]);
    setPatchesLoading(true);
    setPatchesError(null);
    void fetchSeasonPatches(accessToken, draft.seasonId)
      .then((response) => {
        if (cancelled) {
          return;
        }
        setLivePatches(response.items);
      })
      .catch(() => {
        if (cancelled) {
          return;
        }
        setLivePatches([]);
        setPatchesError(copy.capture.badge.loadFailed);
      })
      .finally(() => {
        if (!cancelled) {
          setPatchesLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [accessToken, open, draft.seasonId]);

  return (
    <>
      <ListRow
        variant="value"
        title={copy.capture.badge.title}
        value={draft.badgeLabel ?? copy.capture.badge.none}
        testID="confirm-badge"
        onPress={() => setOpen(true)}
      />
      <CatalogPickerModal
        visible={open}
        title={copy.capture.badge.title}
        searchable={false}
        searchPlaceholder=""
        query=""
        onQueryChange={() => undefined}
        items={draft.seasonId ? [noBadge, ...livePatches] : []}
        selectedId={draft.badgeId ?? NO_BADGE_ID}
        loading={patchesLoading}
        errorMessage={patchesError}
        emptyMessage={copy.capture.badge.chooseSeason}
        onSelect={(item) => {
          markConfirmBadgeEdited();
          mutate((current) =>
            item.id === NO_BADGE_ID
              ? setDraftBadgeEnabled(current, current.activeDraftId, false)
              : setDraftBadge(current, current.activeDraftId, { id: item.id, label: item.label }),
          );
          setOpen(false);
        }}
        onDismiss={() => setOpen(false)}
      />
    </>
  );
}
