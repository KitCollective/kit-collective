import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { ScrollView } from "react-native";
import { captureScrollStyle } from "@/capture/capture-style";
import type { CaptureSessionState } from "@/capture/captureSessionTypes";
import {
  finishPiles,
  movePhoto,
  type PileTarget,
  pilesView,
  restorePiles,
} from "@/capture/pileMoves";
import { usePersistedCaptureSession } from "@/capture/usePersistedCaptureSession";
import { useKitTheme } from "@/kit-theme";
import { copy } from "@/locales";
import { stickySize } from "@/prefs/stickySizeStore";
import {
  Button,
  IconButton,
  Inline,
  Inset,
  MoveTarget,
  NewPileTarget,
  PhotoThumb,
  Screen,
  Stack,
  Text,
} from "@/ui";

/** Board Bulk 5 · Ret bunker: tap a photo, then tap where it belongs. Nothing is dragged. */
export default function PilesScreen() {
  const router = useRouter();
  const theme = useKitTheme();
  const { sessionId } = useLocalSearchParams<{ sessionId: string }>();
  const { state, isSessionResolved, mutate } = usePersistedCaptureSession(sessionId);
  const [selectedUri, setSelectedUri] = useState<string | null>(null);
  /** The session before each move, newest last, for Fortryd. */
  const [history, setHistory] = useState<CaptureSessionState[]>([]);

  const lost = isSessionResolved && !state;
  useEffect(() => {
    if (lost) {
      router.dismissTo("/(tabs)/collection");
    }
  }, [lost, router]);

  if (!sessionId || !state) {
    return <Screen>{null}</Screen>;
  }

  const piles = pilesView(state, { selectedUri });
  const scroll = captureScrollStyle(theme);

  const move = (target: PileTarget) => {
    if (!selectedUri) {
      return;
    }
    setHistory((past) => [...past, state]);
    mutate((current) => movePhoto(current, selectedUri, target, { defaultSize: stickySize.get() }));
    setSelectedUri(null);
  };

  const undo = () => {
    const before = history.at(-1);
    if (!before) {
      return;
    }
    mutate((current) => restorePiles(current, before));
    setHistory((past) => past.slice(0, -1));
    setSelectedUri(null);
  };

  const done = () => {
    mutate(finishPiles);
    router.back();
  };

  return (
    <Screen testID="capture-piles" safeBottom>
      <Inset x="lg">
        <Inline justify="between" align="center">
          <IconButton
            variant="soft"
            icon="chevron-back"
            label={copy.capture.common.back}
            testID="piles-back"
            onPress={() => router.back()}
          />
          <Button
            size="compact"
            icon="arrow-undo-outline"
            label={copy.capture.piles.undo}
            testID="piles-undo"
            disabled={history.length === 0}
            onPress={undo}
          />
        </Inline>
      </Inset>
      <Inset x="lg">
        <Stack gap="xs">
          <Text variant="screenTitle" accessibilityRole="header">
            {copy.capture.piles.title}
          </Text>
          <Text variant="body" color="contentSecondary">
            {copy.capture.piles.help}
          </Text>
        </Stack>
      </Inset>

      <ScrollView style={scroll.fill} contentContainerStyle={scroll.content}>
        <Inset x="lg">
          <Stack gap="md">
            {piles.map((pile, index) => (
              <MoveTarget
                key={pile.draftId ?? "loose"}
                testID={`pile-${index}`}
                title={pile.title}
                crestName={pile.crestName}
                trailing={pile.trailing}
                pill={pile.pill}
                canTake={pile.canTake}
                onTake={() => pile.draftId && move({ kind: "jersey", draftId: pile.draftId })}
              >
                {pile.photos.map((photo, photoIndex) => (
                  <PhotoThumb
                    key={photo.uri}
                    testID={`pile-${index}-photo-${photoIndex}`}
                    uri={photo.uri}
                    label={photo.label}
                    selected={photo.selected}
                    onPress={() => setSelectedUri(photo.selected ? null : photo.uri)}
                  />
                ))}
              </MoveTarget>
            ))}
            <NewPileTarget
              testID="pile-new"
              label={copy.capture.piles.newJersey}
              canTake={selectedUri !== null}
              onTake={() => move({ kind: "new" })}
            />
          </Stack>
        </Inset>
      </ScrollView>

      <Inset x="lg">
        <Button label={copy.capture.piles.done} testID="piles-done" onPress={done} />
      </Inset>
    </Screen>
  );
}
