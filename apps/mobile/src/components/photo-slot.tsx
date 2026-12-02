import type { PhotoRole } from "@kit/domain";
import { PHOTO_ROLE_LABELS_DA } from "@kit/domain";
import { Image, Pressable, View } from "react-native";
import { ConfirmScanLine } from "@/components/confirm-scan-line";
import { useKitTheme } from "@/kit-theme";
import { buildTheme } from "@/kit-theme/theme";
import { copy } from "@/locales";
import { Text } from "@/ui";

type PhotoSlotVariant = "confirm-strip" | "camera-overlay" | "add";
type PhotoSlotLabelPlacement = "below" | "overlay";

type PhotoSlotProps = {
  role: PhotoRole;
  uri?: string;
  caption?: string;
  variant?: PhotoSlotVariant;
  selected?: boolean;
  width?: number;
  labelPlacement?: PhotoSlotLabelPlacement;
  /** Mounts the Vision scan line over a filled photo. `true` while the first read runs. */
  scanning?: boolean;
  onPress: () => void;
};

/** The scale is plain data, so module constants can read it without a hook. */
const metrics = buildTheme({ scheme: "light", reduceMotion: false });

/** Jersey photo tile at the theme's tile aspect (4:5): photo dominates, tile clips to radius. */
function photoSlotHeight(width: number): number {
  return width / metrics.size.tileAspect;
}

const CONFIRM_WIDTH = metrics.space.xl * 3;
const OVERLAY_WIDTH = metrics.space.lg * 3 + metrics.space.sm;

/** Larger Confirm hub viewer tile (`space.xl × 6`). */
export const CONFIRM_VIEWER_WIDTH = metrics.space.xl * 6;

/**
 * Photo slot primitive (docs/design-system.md → Components → Photo slot).
 */
export function PhotoSlot({
  role,
  uri,
  caption,
  variant = "confirm-strip",
  selected = false,
  width,
  labelPlacement,
  scanning,
  onPress,
}: PhotoSlotProps) {
  const theme = useKitTheme();
  const isAdd = variant === "add";
  const roleLabel = isAdd
    ? copy.capture.photoSlot.add
    : role === "other"
      ? caption?.trim() || PHOTO_ROLE_LABELS_DA.other
      : PHOTO_ROLE_LABELS_DA[role];
  const isEmpty = !uri;
  const isOverlay = variant === "camera-overlay";
  const slotWidth = width ?? (isOverlay ? OVERLAY_WIDTH : CONFIRM_WIDTH);
  const slotHeight = photoSlotHeight(slotWidth);
  const placement = labelPlacement ?? "below";
  const frame = {
    width: slotWidth,
    height: slotHeight,
    borderRadius: theme.radius.md,
    borderWidth: 1,
    overflow: "hidden" as const,
    borderColor: theme.color.borderSubtle,
  };
  const selectedFrame = selected &&
    isOverlay && {
      borderColor: theme.color.contentInverse,
      borderWidth: 2,
    };
  const overlayBadge =
    placement === "overlay" ? (
      <View
        style={{
          position: "absolute",
          top: theme.space.sm,
          left: theme.space.sm,
          borderRadius: theme.radius.pill,
          paddingHorizontal: theme.space.sm,
          zIndex: 1,
          backgroundColor: theme.color.fillPrimary,
        }}
        accessibilityElementsHidden
      >
        <Text variant="caption" color="contentInverse">
          {roleLabel}
        </Text>
      </View>
    ) : null;

  return (
    <View>
      <Pressable
        testID={isAdd ? undefined : `photo-slot-${role}-${isEmpty ? "empty" : "filled"}`}
        accessibilityRole="button"
        accessibilityLabel={
          isAdd
            ? copy.capture.photoSlot.addEmptyLabel
            : isEmpty
              ? copy.capture.photoSlot.emptyLabel(roleLabel)
              : selected
                ? copy.capture.photoSlot.selectedLabel(roleLabel)
                : roleLabel
        }
        accessibilityHint={
          isEmpty || isAdd ? copy.capture.photoSlot.add : copy.capture.photoSlot.replaceHint
        }
        onPress={onPress}
        style={({ pressed }) => [
          { minHeight: theme.size.hitTarget, gap: theme.space.sm, width: slotWidth },
          pressed && { opacity: 0.9 },
        ]}
      >
        {isEmpty ? (
          <View
            style={[
              frame,
              {
                borderStyle: "dashed",
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: theme.color.surface,
                opacity: isOverlay ? 0.75 : 1,
              },
              selectedFrame,
            ]}
          >
            {placement === "overlay" ? (
              overlayBadge
            ) : (
              <Text variant="caption" color={isOverlay ? "contentInverse" : "contentSecondary"}>
                {isAdd ? "+" : copy.capture.photoSlot.empty}
              </Text>
            )}
          </View>
        ) : (
          <View style={[frame, { backgroundColor: theme.color.fillSecondary }, selectedFrame]}>
            <Image
              source={{ uri }}
              style={{ width: slotWidth, height: slotHeight }}
              accessibilityIgnoresInvertColors
            />
            {overlayBadge}
            {scanning !== undefined ? (
              <ConfirmScanLine active={scanning} height={slotHeight} />
            ) : null}
          </View>
        )}
        {placement === "below" ? (
          <Text
            variant="label"
            color={isOverlay ? "contentInverse" : "contentPrimary"}
            align="center"
          >
            {roleLabel}
          </Text>
        ) : null}
      </Pressable>
    </View>
  );
}
