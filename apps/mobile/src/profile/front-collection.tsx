import { resolvePhotoUrl } from "@/api/collection";
import { copy } from "@/locales";
import { CrestRow, Inset, JerseyRail, Skeleton, Stack, Text } from "@/ui";
import { jerseyTileLabel } from "@/ui/jersey-tile-style";
import type { ProfileFront } from "./profile-front-model";
import { RailCount } from "./rail-count";

type FrontCollectionProps = {
  front: ProfileFront;
  accessToken: string | null;
  onOpenJersey: (jerseyId: string) => void;
  /** A side's key opens Samling on that side; null opens it without a filter. */
  onOpenSide: (sideKey: string | null) => void;
  onSeeAsOthers: () => void;
};

/** The rail of the newest jerseys, their count and the Sides collected. */
export function FrontCollection({
  front,
  accessToken,
  onOpenJersey,
  onOpenSide,
  onSeeAsOthers,
}: FrontCollectionProps) {
  const headers = accessToken ? { Authorization: `Bearer ${accessToken}` } : undefined;
  const { moreSides } = front;

  return (
    <Stack gap="xl">
      <Stack gap="md">
        <JerseyRail
          variant="strip"
          testID="profile-rail"
          slices={front.rail.map((tile) => {
            const photo = tile.jersey.photos[0];
            return {
              id: tile.id,
              source: photo ? { uri: resolvePhotoUrl(photo.photoUrl, "grid"), headers } : undefined,
              label: jerseyTileLabel(tile),
              onPress: () => onOpenJersey(tile.id),
              testID: `profile-rail-${tile.id}`,
            };
          })}
        />
        <RailCount count={front.jerseyCount} onSeeAsOthers={onSeeAsOthers} />
      </Stack>

      {front.sideCount > 0 ? (
        <Inset x="lg">
          <Stack gap="md">
            <Text variant="heading" accessibilityRole="header">
              {copy.profile.front.sides(front.sideCount)}
            </Text>
            <CrestRow
              testID="profile-crests"
              crests={front.crests.map((side) => ({
                key: side.key,
                name: side.name,
                uri: side.markUrl ? resolvePhotoUrl(side.markUrl) : undefined,
                headers,
                label: copy.profile.front.side(
                  side.name,
                  copy.profile.jerseyCount(side.jerseyCount),
                ),
                onPress: () => onOpenSide(side.key),
                testID: `profile-side-${side.key}`,
              }))}
              more={
                moreSides > 0
                  ? {
                      text: copy.profile.front.moreSides(moreSides),
                      label: copy.profile.front.moreSidesLabel(moreSides),
                      onPress: () => onOpenSide(null),
                      testID: "profile-more-sides",
                    }
                  : undefined
              }
            />
          </Stack>
        </Inset>
      ) : null}
    </Stack>
  );
}

/** Shaped like the rail, its count line and the heading under it. */
export function FrontCollectionLoading() {
  return (
    <Stack gap="xl" testID="profile-collection-loading">
      <JerseyRail variant="strip" loading />
      <Inset x="lg">
        <Stack gap="xl">
          <Skeleton shape="line" />
          <Skeleton shape="line" />
        </Stack>
      </Inset>
    </Stack>
  );
}
