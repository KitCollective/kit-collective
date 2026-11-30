import { Pressable as NativePressable, View } from "react-native";
import { identityBlockStyle } from "@/capture/capture-style";
import type {
  IdentityBlockAction,
  IdentityBlockModel,
  IdentityPillTone,
} from "@/capture/confirmIdentityBlock";
import { useKitTheme } from "@/kit-theme";
import { copy } from "@/locales";
import { Crest, Inline, Inset, Pressable, Skeleton, Stack, Text } from "@/ui";

type ConfirmIdentityBlockProps = {
  model: IdentityBlockModel;
  /** Whole block, Ret and Vælg all open the Data drill. */
  onOpenData: () => void;
  onApplySuggestion: () => void;
  onChooseMyself: () => void;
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

/**
 * The Vision result as the headline of Confirm (boards Tilføj · Bekræft). Four states from one
 * view-model: resolved, in flight, low confidence, empty.
 */
export function ConfirmIdentityBlock({
  model,
  onOpenData,
  onApplySuggestion,
  onChooseMyself,
}: ConfirmIdentityBlockProps) {
  const style = identityBlockStyle(useKitTheme());
  const inFlight = model.kind === "in-flight";
  const side = model.facts.find((fact) => fact.key === "club")?.value;
  const showSide = inFlight ? Boolean(side) : model.kind !== "empty";
  const crestName = model.headline.replace(/\?$/, "");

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
        <NativePressable
          accessibilityRole="button"
          accessibilityLabel={model.accessibilityLabel}
          accessibilityHint={copy.capture.identity.openHint}
          accessibilityState={inFlight ? { busy: true } : undefined}
          testID="confirm-identity-open"
          onPress={onOpenData}
          style={style.block}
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
                    {showSide && crestName ? <Crest name={crestName} size="lg" /> : null}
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
              <PillFace label={model.pill.label} tone={model.pill.tone} />
            </Pressable>
          ) : null}
        </Inline>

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
