import { JERSEY_SIZE_LABELS_DA, JERSEY_SIZES } from "@kit/domain";
import { StyleSheet, Text, View } from "react-native";
import { selectDraftCondition, selectDraftSize } from "@/capture/captureSession";
import type { CaptureJerseyDraft, CaptureSessionMutator } from "@/capture/captureSessionTypes";
import { Chip } from "@/components/chip";
import { CONDITION_HINT, CONDITION_TITLE } from "@/jersey-detail/condition-copy";
import { JerseyConditionScale } from "@/jersey-detail/jersey-condition-scale";
import { useTypography } from "@/theme/brand-fonts";
import { space } from "@/theme/tokens";
import { useTheme } from "@/theme/use-theme";

type ConfirmSizeConditionProps = {
  draft: CaptureJerseyDraft;
  mutate: CaptureSessionMutator;
};

/**
 * Størrelse as a Chip single-select group and Stand as the 1–10 ConditionScale on the hub,
 * each under a `type.label` heading. Size may arrive pre-selected (last saved size);
 * condition never does.
 */
export function ConfirmSizeCondition({ draft, mutate }: ConfirmSizeConditionProps) {
  const theme = useTheme();
  const typography = useTypography();

  return (
    <View style={styles.groups}>
      <View style={styles.section}>
        <Text style={[typography.label, { color: theme.contentPrimary }]}>Størrelse</Text>
        <View accessibilityRole="radiogroup" style={styles.chipRow}>
          {JERSEY_SIZES.map((value) => (
            <Chip
              key={value}
              label={JERSEY_SIZE_LABELS_DA[value]}
              testID={`detail-size-${value}`}
              selected={draft.sizeSelected && draft.size === value}
              accessibilityRole="radio"
              onPress={() => {
                mutate((current) => selectDraftSize(current, current.activeDraftId, value));
              }}
            />
          ))}
        </View>
      </View>

      <View style={styles.section}>
        <View style={styles.heading}>
          <Text style={[typography.label, { color: theme.contentPrimary }]}>{CONDITION_TITLE}</Text>
          <Text style={[typography.caption, { color: theme.contentSecondary }]}>
            {CONDITION_HINT}
          </Text>
        </View>
        <JerseyConditionScale
          testID="condition-scale"
          value={draft.conditionSelected ? draft.condition : null}
          onChange={(value) => {
            mutate((current) => selectDraftCondition(current, current.activeDraftId, value));
          }}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  groups: {
    gap: space.gapLg,
  },
  section: {
    gap: space.gapSm,
  },
  heading: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    alignItems: "baseline",
    gap: space.gapSm,
  },
  chipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: space.gapSm,
  },
});
