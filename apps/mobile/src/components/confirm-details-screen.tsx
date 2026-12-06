import { useLocalSearchParams } from "expo-router";
import { ScrollView, View } from "react-native";
import { captureScrollStyle, detailsSummaryStyle } from "@/capture/capture-style";
import { setDraftNotes } from "@/capture/captureSession";
import { useConfirmExit } from "@/capture/use-confirm-exit";
import { useConfirmSave } from "@/capture/useConfirmSave";
import { ConfirmBadgeSection } from "@/components/confirm-badge-section";
import { ConfirmSizeCondition } from "@/components/confirm-size-condition";
import { useKitTheme } from "@/kit-theme";
import { copy } from "@/locales";
import {
  Button,
  DrillHeader,
  Inline,
  Inset,
  JerseyPhoto,
  Screen,
  Stack,
  Text,
  TextField,
} from "@/ui";

/**
 * Board Tilføj · Detaljer: the jersey in one line, size and condition, then the optional Badge
 * and Noter. Gem keeps the draft and goes back to Confirm.
 */
export function ConfirmDetailsScreen() {
  const theme = useKitTheme();
  const { sessionId } = useLocalSearchParams<{
    sessionId: string;
  }>();
  const { state, isSessionResolved, mutate, draft, handleCommitDrill } = useConfirmSave({
    sessionId,
  });
  useConfirmExit(sessionId, state, isSessionResolved);

  if (!sessionId || !draft) {
    return null;
  }

  const scroll = captureScrollStyle(theme);
  const summary = detailsSummaryStyle(theme);
  const front = draft.photos.find((photo) => (photo.role ?? "front") === "front");
  const side = draft.clubLabel ?? draft.nationalTeamLabel;
  const detail = [
    draft.kitTypeSelected && draft.kitType ? copy.labels.kitType[draft.kitType] : null,
    [draft.playerName, draft.playerNumber].filter(Boolean).join(" ") || null,
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <Screen safeBottom avoidKeyboard>
      {/* Edits are kept as they are made, so back leaves the way Gem does. */}
      <DrillHeader
        title={copy.capture.details.title}
        backLabel={copy.capture.common.back}
        onBack={handleCommitDrill}
        backTestID="confirm-details-back"
      />
      <ScrollView
        style={scroll.fill}
        contentContainerStyle={scroll.content}
        keyboardShouldPersistTaps="handled"
      >
        <Inset x="lg">
          <Inline gap="md">
            <View style={summary.thumb}>
              <JerseyPhoto source={front ? { uri: front.uri } : undefined} variant="thumb" />
            </View>
            <View style={summary.text}>
              <Text variant="heading">{side ?? copy.capture.details.chooseSideAndSeason}</Text>
              {detail ? (
                <Text variant="caption" color="contentSecondary">
                  {detail}
                </Text>
              ) : null}
            </View>
            {draft.seasonLabel ? <Text variant="season">{draft.seasonLabel}</Text> : null}
          </Inline>
        </Inset>

        <ConfirmSizeCondition draft={draft} mutate={mutate} />

        <ConfirmBadgeSection draft={draft} mutate={mutate} />

        <Inset x="lg">
          <Stack gap="sm">
            <Text variant="headingSm">{copy.capture.details.notes}</Text>
            <TextField
              label={copy.capture.details.notes}
              placeholder={copy.capture.details.notesPlaceholder}
              value={draft.notes}
              onChangeText={(text) => {
                mutate((current) => setDraftNotes(current, current.activeDraftId, text));
              }}
              multiline
            />
          </Stack>
        </Inset>
      </ScrollView>

      <Inset x="lg">
        <Button
          label={copy.capture.common.save}
          onPress={handleCommitDrill}
          testID="confirm-details-save"
        />
      </Inset>
    </Screen>
  );
}
