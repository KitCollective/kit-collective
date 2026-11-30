import type { PhotoRole } from "@kit/domain";
import { ScrollView, View } from "react-native";
import { photoStripStyle } from "@/capture/capture-style";
import { confirmPhotoStrip } from "@/capture/confirmPhotoStrip";
import { CONFIRM_VIEWER_WIDTH, PhotoSlot } from "@/components/photo-slot";
import { useKitTheme } from "@/kit-theme";
import { copy } from "@/locales";
import { Icon, Inset, Pressable, Stack, Text } from "@/ui";

type ConfirmPhotoViewerProps = {
  photoUris: Record<PhotoRole, string | undefined>;
  /** Photos bound to this jersey, so the strip knows when the 10 cap is reached. */
  photoCount: number;
  onPressRole: (role: PhotoRole) => void;
  /** Opens the picker. The Foto tile; there is no Upload tile and no empty role slot. */
  onAddPhoto: () => void;
  /** True while the first identity read of the front photo runs (once per photo). */
  scanningFront?: boolean;
};

/** The jersey's photos as one strip: filled 4:5 slots, then one narrow Foto tile. */
export function ConfirmPhotoViewer({
  photoUris,
  photoCount,
  onPressRole,
  onAddPhoto,
  scanningFront,
}: ConfirmPhotoViewerProps) {
  const style = photoStripStyle(useKitTheme());
  const strip = confirmPhotoStrip(photoUris, { photoCount });

  return (
    <Stack gap="sm">
      <ScrollView
        horizontal
        nestedScrollEnabled
        showsHorizontalScrollIndicator={false}
        accessibilityLabel={copy.capture.photos.stripLabel}
        contentContainerStyle={style.strip}
      >
        {strip.roles.map((role) => (
          <PhotoSlot
            key={photoUris[role] ?? role}
            role={role}
            uri={photoUris[role]}
            width={CONFIRM_VIEWER_WIDTH}
            labelPlacement="overlay"
            scanning={role === "front" ? scanningFront : undefined}
            onPress={() => onPressRole(role)}
          />
        ))}
        {strip.showAddTile ? (
          <Pressable
            accessibilityLabel={copy.capture.photos.add}
            testID="confirm-add-photo"
            onPress={onAddPhoto}
          >
            <View style={[style.addTile, { height: (CONFIRM_VIEWER_WIDTH * 5) / 4 }]}>
              <Icon name="add" />
              <Text variant="caption">{copy.capture.photos.addTile}</Text>
            </View>
          </Pressable>
        ) : null}
      </ScrollView>
      {strip.capHelper ? (
        <Inset x="lg">
          <Text variant="caption" color="contentSecondary">
            {strip.capHelper}
          </Text>
        </Inset>
      ) : null}
    </Stack>
  );
}
