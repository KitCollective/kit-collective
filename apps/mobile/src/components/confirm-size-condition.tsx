import { JERSEY_SIZE_LABELS_DA, JERSEY_SIZES, type JerseySize } from "@kit/domain";
import { selectDraftCondition, selectDraftSize } from "@/capture/captureSession";
import type { CaptureJerseyDraft, CaptureSessionMutator } from "@/capture/captureSessionTypes";
import { JerseyConditionScale } from "@/jersey-detail/jersey-condition-scale";
import { copy } from "@/locales";
import { Inline, Inset, SegmentedControl, Stack, Text } from "@/ui";

type ConfirmSizeConditionProps = {
  draft: CaptureJerseyDraft;
  mutate: CaptureSessionMutator;
  /** Say what the ends of the scale mean beside the heading. */
  showHint?: boolean;
};

/**
 * Størrelse as one segmented row and Stand as the 1–10 ConditionScale. Size may arrive
 * pre-selected (last saved size); condition never does.
 */
export function ConfirmSizeCondition({
  draft,
  mutate,
  showHint = false,
}: ConfirmSizeConditionProps) {
  return (
    <Inset x="lg">
      <Stack gap="lg">
        <Stack gap="sm">
          <Text variant="headingSm">{copy.capture.details.size}</Text>
          <SegmentedControl<JerseySize | "">
            kind="number"
            grow
            label={copy.capture.details.size}
            options={JERSEY_SIZES.map((value) => ({
              value,
              label: JERSEY_SIZE_LABELS_DA[value],
              testID: `detail-size-${value}`,
            }))}
            value={draft.sizeSelected && draft.size ? draft.size : ""}
            onChange={(value) => {
              if (value) {
                mutate((current) => selectDraftSize(current, current.activeDraftId, value));
              }
            }}
          />
        </Stack>

        <Stack gap="sm">
          <Inline gap="sm" justify="between" align="baseline" wrap>
            <Text variant="headingSm">{copy.jerseyDetail.condition.title}</Text>
            {showHint ? (
              <Text variant="caption" color="contentSecondary">
                {copy.jerseyDetail.condition.hint}
              </Text>
            ) : null}
          </Inline>
          <JerseyConditionScale
            testID="condition-scale"
            value={draft.conditionSelected ? draft.condition : null}
            onChange={(value) => {
              mutate((current) => selectDraftCondition(current, current.activeDraftId, value));
            }}
          />
        </Stack>
      </Stack>
    </Inset>
  );
}
