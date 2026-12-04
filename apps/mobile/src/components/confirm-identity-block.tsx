import type { VisionSeasonSuggestion } from "@kit/api-contract";
import { Pressable as NativePressable, View } from "react-native";
import { identityBlockStyle } from "@/capture/capture-style";
import type {
  IdentityBlockAction,
  IdentityBlockModel,
  IdentityPillTone,
} from "@/capture/confirmIdentityBlock";
import { useMarks } from "@/catalog/use-mark";
import { ConfirmSeasonStrip } from "@/components/confirm-season-strip";
import { useKitTheme } from "@/kit-theme";
import { copy } from "@/locales";
import { Crest, Inline, Inset, Pressable, Skeleton, Stack, Text } from "@/ui";
import { useLargeText } from "@/ui/use-large-text";

type ConfirmIdentityBlockProps = {
  model: IdentityBlockModel;
  /** Whole block, Ret and Vælg all open the Data drill. */
  onOpenData: () => void;
  onApplySuggestion: () => void;
  onChooseMyself: () => void;
  /** A suggested season was tapped. */
  onChooseSeason: (season: VisionSeasonSuggestion) => void;
  /** Vælg sæson and Anden open the season picker. */
  onOpenSeasons: () => void;
};

function PillFace({ label, tone }: { label: string; tone: IdentityPillTone }) {
  const style = identityBlockStyle(useKitTheme()).pill(tone);

  return (
    <View style={style.container}>
      <Text variant="headingSm" color={style.labelColor}>
        {label}
      </Text>
    </View>
  );
}

/** Ret, as the board draws it: a small pill. */
function SmallPillFace({ label }: { label: string }) {
  const style = identityBlockStyle(useKitTheme());

  return (
    <View style={style.smallPillTarget}>
      <View style={style.smallPill}>
        <Text variant="headingSm">{label}</Text>
      </View>
    </View>
  );
}

/**
 * The Vision result as the headline of Confirm (boards Tilføj · Bekræft). Five states from one
 * view-model: resolved, season missing, in flight, low confidence, empty.
 */
export function ConfirmIdentityBlock({
  model,
  onOpenData,
  onApplySuggestion,
  onChooseMyself,
  onChooseSeason,
  onOpenSeasons,
}: ConfirmIdentityBlockProps) {
  const style = identityBlockStyle(useKitTheme());
  const { largeText } = useLargeText();
  const seasonPill = model.seasonOptions?.length === 0;
  const inFlight = model.kind === "in-flight";
  const side = model.facts.find((fact) => fact.key === "club")?.value;
  const showSide = inFlight ? Boolean(side) : model.kind !== "empty";
  const crestName = model.headline.replace(/\?$/, "");
  const crest = useMarks()(model.crestPath);

  const handleAction = (action: IdentityBlockAction) => {
    if (action === "apply-suggestion") {
      onApplySuggestion();
    } else if (action === "choose-myself") {
      onChooseMyself();
    } else {
      onOpenData();
    }
  };

  return (
    <Inset x="lg" testID={`confirm-identity-${model.kind}`}>
      <Stack gap="sm">
        <View style={style.headlineRow(largeText)}>
          <NativePressable
            accessibilityRole="button"
            accessibilityLabel={model.accessibilityLabel}
            accessibilityHint={copy.capture.identity.openHint}
            accessibilityState={inFlight ? { busy: true } : undefined}
            testID="confirm-identity-open"
            onPress={onOpenData}
            style={[style.block, style.headlineBlock(largeText)]}
          >
            <Stack gap="xs">
              {model.label ? (
                <Text
                  variant="caption"
                  color={model.labelTone === "success" ? "success" : "contentSecondary"}
                >
                  {model.label}
                </Text>
              ) : null}

              <Inline gap="md" justify="between">
                {inFlight && !side ? (
                  <View style={style.sideBone}>
                    <Skeleton shape="line" />
                  </View>
                ) : (
                  <View style={style.side}>
                    <Inline gap="md">
                      {showSide && crestName ? (
                        <Crest uri={crest.uri} headers={crest.headers} name={crestName} size="lg" />
                      ) : null}
                      <View style={style.name}>
                        <Text
                          variant="title"
                          color={
                            model.headlineTone === "muted" ? "contentSecondary" : "contentPrimary"
                          }
                          numberOfLines={2}
                          testID="confirm-identity-headline"
                        >
                          {model.headline}
                        </Text>
                      </View>
                    </Inline>
                  </View>
                )}
                {inFlight && !model.season ? (
                  <View style={style.seasonBone}>
                    <Skeleton shape="line" />
                  </View>
                ) : model.season ? (
                  <Text variant="season">{model.season}</Text>
                ) : null}
              </Inline>
            </Stack>
          </NativePressable>
          {seasonPill ? (
            <Pressable
              accessibilityLabel={copy.capture.identity.chooseSeason}
              testID="confirm-season-choose"
              onPress={onOpenSeasons}
            >
              <PillFace label={`${copy.capture.identity.chooseSeason} ›`} tone="primary" />
            </Pressable>
          ) : null}
        </View>

        <Inline gap="md" justify="between">
          <View style={style.side}>
            {inFlight && !model.detail ? (
              <View style={style.detailBone}>
                <Skeleton shape="line" />
              </View>
            ) : model.detail ? (
              <Text variant="caption" color="contentSecondary">
                {model.detail}
              </Text>
            ) : null}
          </View>
          {model.pill ? (
            <Pressable
              accessibilityLabel={model.pill.label}
              testID={`confirm-identity-pill`}
              onPress={onOpenData}
            >
              {model.pill.tone === "secondary" ? (
                <SmallPillFace label={model.pill.label} />
              ) : (
                <PillFace label={model.pill.label} tone={model.pill.tone} />
              )}
            </Pressable>
          ) : null}
        </Inline>

        {model.seasonOptions?.length ? (
          <ConfirmSeasonStrip
            seasons={model.seasonOptions}
            onChoose={onChooseSeason}
            onOther={onOpenSeasons}
          />
        ) : null}

        {model.actions.length > 0 ? (
          <Inline gap="sm" wrap>
            {model.actions.map((action) => (
              <Pressable
                key={action.action}
                accessibilityLabel={action.label}
                testID={`confirm-identity-${action.action}`}
                onPress={() => handleAction(action.action)}
              >
                <PillFace label={action.label} tone={action.tone} />
              </Pressable>
            ))}
          </Inline>
        ) : null}
      </Stack>
    </Inset>
  );
}
