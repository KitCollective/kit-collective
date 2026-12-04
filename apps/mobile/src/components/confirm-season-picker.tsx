import { useClubSeasons } from "@/capture/use-club-seasons";
import { SeasonPickerOverlay } from "@/components/season-picker-overlay";
import { copy } from "@/locales";

type ConfirmSeasonPickerProps = {
  visible: boolean;
  accessToken: string | null;
  sideId: string | null;
  sideName: string | null;
  /** The side's mark path, for the crest beside the title. */
  markPath: string | null;
  onChoose: (season: { id: string; label: string }) => void;
  onDismiss: () => void;
};

/** The season picker opened straight from Confirm, for a side without a season. */
export function ConfirmSeasonPicker({
  visible,
  accessToken,
  sideId,
  sideName,
  markPath,
  onChoose,
  onDismiss,
}: ConfirmSeasonPickerProps) {
  const { seasons, failed } = useClubSeasons(accessToken, visible ? sideId : null);

  return (
    <SeasonPickerOverlay
      visible={visible}
      seasons={seasons ?? []}
      sideName={sideName}
      markPath={markPath}
      selectedId={null}
      loading={visible && !seasons && !failed}
      errorMessage={failed ? copy.capture.data.seasonsFailed : null}
      onSelect={onChoose}
      onDismiss={onDismiss}
    />
  );
}
