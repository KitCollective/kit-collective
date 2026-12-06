import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { useAuth } from "@/auth/AuthProvider";
import { jerseyQuestion } from "@/capture/bulkOverview";
import { catalogSideId } from "@/capture/captureSession";
import { answerDraftSeason, seasonChoices } from "@/capture/seasonCheck";
import { useClubSeasons } from "@/capture/use-club-seasons";
import { usePersistedCaptureSession } from "@/capture/usePersistedCaptureSession";
import { markPath } from "@/catalog/side-mark";
import { useMarks } from "@/catalog/use-mark";
import { copy } from "@/locales";
import {
  Button,
  Crest,
  Inline,
  Inset,
  ListRow,
  PhotoStage,
  PhotoThumb,
  PresentedHeader,
  Screen,
  SeasonChoice,
  Sheet,
  Skeleton,
  Stack,
  Text,
} from "@/ui";

/** Board Bulk 4 · Tjek de usikre: one open season at a time, answered with one tap. */
export default function CheckSeasonScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ sessionId: string; draftId?: string }>();
  const { accessToken } = useAuth();
  const { state, isSessionResolved, mutate } = usePersistedCaptureSession(params.sessionId);
  /** Passed by with Spring over or Ved ikke: still unanswered, not asked again this visit. */
  const [passed, setPassed] = useState<string[]>([]);
  const [photoIndex, setPhotoIndex] = useState(0);
  const [allOpen, setAllOpen] = useState(false);

  const asking = (state?.drafts ?? []).filter(
    (draft) =>
      draft.photos.length > 0 && jerseyQuestion(draft) === "season" && !passed.includes(draft.id),
  );
  // The tapped jersey first, then the others in the order they formed.
  const draft = asking.find((entry) => entry.id === params.draftId) ?? asking[0] ?? null;
  const sideId = draft ? (catalogSideId(draft) ?? null) : null;
  const seasons = useClubSeasons(accessToken, sideId);
  const mark = useMarks();

  const finished = isSessionResolved && !draft;
  useEffect(() => {
    if (finished) {
      router.back();
    }
  }, [finished, router]);

  if (!draft) {
    return <Screen>{null}</Screen>;
  }

  const side = draft.clubLabel ?? draft.nationalTeamLabel ?? "";
  const sideMark = mark(markPath(draft));
  const suggestedId = draft.identityRead?.suggestion?.suggestions?.seasonId ?? null;
  const offer = draft.identityRead?.seasonOffer;
  const offeredIds =
    offer && offer.sideId === sideId ? offer.seasons.map((season) => season.seasonId) : [];
  const choices = seasons.seasons ? seasonChoices(seasons.seasons, suggestedId, offeredIds) : [];
  const photo = draft.photos[photoIndex] ?? draft.photos[0];

  const next = () => {
    setPhotoIndex(0);
    setAllOpen(false);
  };
  const pass = () => {
    setPassed((current) => [...current, draft.id]);
    next();
  };
  const answer = (seasonId: string) => {
    const season = seasons.seasons?.find((entry) => entry.id === seasonId);
    if (!season) {
      return;
    }
    mutate((current) => answerDraftSeason(current, draft.id, season));
    next();
  };

  return (
    <Screen testID="capture-check" safeBottom>
      <PresentedHeader
        onClose={() => router.back()}
        closeLabel={copy.capture.common.close}
        closeTestID="check-close"
        action={{
          trailingIcon: "chevron-forward",
          label: copy.capture.seasonCheck.skip,
          testID: "check-skip",
          onPress: pass,
        }}
      />

      <Inset x="lg" fill>
        <Stack gap="md" fill>
          <PhotoStage source={photo ? { uri: photo.uri } : undefined} />
          {draft.photos.length > 1 ? (
            <Inline gap="sm" wrap>
              {draft.photos.map((entry, index) => (
                <PhotoThumb
                  key={entry.uri}
                  testID={`check-photo-${index}`}
                  uri={entry.uri}
                  label={copy.capture.seasonCheck.photoLabel(index + 1, draft.photos.length)}
                  selected={entry.uri === photo?.uri}
                  onPress={() => setPhotoIndex(index)}
                />
              ))}
            </Inline>
          ) : null}
          <Inline gap="md">
            <Crest uri={sideMark.uri} headers={sideMark.headers} name={side} size="lg" />
            <Stack fill>
              <Text variant="heading" accessibilityRole="header">
                {copy.capture.seasonCheck.question}
              </Text>
            </Stack>
          </Inline>
          {seasons.failed ? (
            <Inline gap="sm" justify="between" wrap>
              <Text variant="body">{copy.capture.seasonCheck.failed}</Text>
              <Button
                size="compact"
                icon="refresh"
                label={copy.capture.seasonCheck.retry}
                onPress={seasons.retry}
                testID="check-retry"
              />
            </Inline>
          ) : seasons.seasons ? (
            choices.length > 0 ? (
              <SeasonChoice
                options={choices}
                onChoose={answer}
                label={copy.capture.seasonCheck.choices}
              />
            ) : null
          ) : (
            <Skeleton shape="line" />
          )}
          <Inline gap="sm">
            <Stack fill>
              <Button
                variant={choices.length > 0 ? "secondary" : "primary"}
                icon="list-outline"
                label={
                  choices.length > 0
                    ? copy.capture.seasonCheck.other
                    : copy.capture.seasonCheck.choose
                }
                testID="check-other-season"
                disabled={!seasons.seasons}
                onPress={() => setAllOpen(true)}
              />
            </Stack>
            <Stack fill>
              <Button
                variant="secondary"
                label={copy.capture.seasonCheck.unknown}
                testID="check-unknown"
                onPress={pass}
              />
            </Stack>
          </Inline>
        </Stack>
      </Inset>

      <Sheet
        visible={allOpen}
        title={copy.capture.seasonCheck.other}
        dismissLabel={copy.capture.common.close}
        onDismiss={() => setAllOpen(false)}
        avoidKeyboard
      >
        {[...(seasons.seasons ?? [])]
          .sort((a, b) => b.label.localeCompare(a.label))
          .map((season) => (
            <ListRow
              key={season.id}
              variant="link"
              flush
              title={season.label}
              testID={`check-season-${season.label}`}
              onPress={() => answer(season.id)}
            />
          ))}
      </Sheet>
    </Screen>
  );
}
