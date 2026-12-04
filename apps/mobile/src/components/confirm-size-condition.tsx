import { JERSEY_SIZES, type JerseySize } from "@kit/domain";
import { selectDraftCondition, selectDraftSize } from "@/capture/captureSession";
import type { CaptureJerseyDraft, CaptureSessionMutator } from "@/capture/captureSessionTypes";
import { JerseyConditionScale } from "@/jersey-detail/jersey-condition-scale";
import { copy } from "@/locales";
import { Inset, SegmentedControl, Stack, Text } from "@/ui";

type ConfirmSizeConditionProps = {
  draft: CaptureJerseyDraft;
  mutate: CaptureSessionMutator;
};

/**
 * Størrelse as one segmented row and Stand as the star ConditionScale. Size may arrive
 * pre-selected (last saved size); condition never does.
 */
export function ConfirmSizeCondition({ draft, mutate }: ConfirmSizeConditionProps) {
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
              label: copy.labels.size[value],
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
          <Text variant="headingSm">{copy.jerseyDetail.condition.title}</Text>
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
