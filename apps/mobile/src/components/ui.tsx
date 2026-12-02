import { Ionicons } from "@expo/vector-icons";
import type { ComponentProps, ReactNode } from "react";
import { ActivityIndicator, Pressable, type PressableProps, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { type ButtonWidth, buttonLayoutStyles } from "@/components/button-layout";
import { FADE_SCRIM_HEIGHT, FadeScrim } from "@/components/fade-scrim";
import { type Theme, useKitTheme } from "@/kit-theme";
import { buildTheme } from "@/kit-theme/theme";
import { Text } from "@/ui";
import type { TextColor } from "@/ui/text-style";

type IoniconName = ComponentProps<typeof Ionicons>["name"];

/** The scale is plain data, so module constants can read it without a hook. */
const metrics = buildTheme({ scheme: "light", reduceMotion: false });

type IconButtonProps = Omit<PressableProps, "children"> & {
  name: string;
  icon: IoniconName;
  iconColor?: string;
  iconSize?: number;
};

/**
 * Icon button primitive (docs/design-system.md → Components → Icon button).
 * Single icon, no caption inside the control; accessible name via `name`.
 */
export function IconButton({
  name,
  icon,
  iconColor,
  iconSize = 24,
  disabled,
  ...props
}: IconButtonProps) {
  const theme = useKitTheme();
  const resolvedIconColor = iconColor ?? theme.color.contentPrimary;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={name}
      disabled={disabled}
      style={({ pressed }) => [
        {
          minHeight: theme.size.hitTarget,
          minWidth: theme.size.hitTarget,
          alignItems: "center",
          justifyContent: "center",
        },
        disabled && { opacity: 0.5 },
        pressed && !disabled && { opacity: 0.9 },
      ]}
      {...props}
    >
      <Ionicons name={icon} size={iconSize} color={resolvedIconColor} accessibilityElementsHidden />
    </Pressable>
  );
}

type ButtonVariant = "primary" | "secondary" | "tertiary" | "destructive";

type ButtonProps = PressableProps & {
  label: string;
  variant?: ButtonVariant;
  width?: ButtonWidth;
  loading?: boolean;
  /** Optional leading glyph (e.g. a provider mark) rendered before the label. */
  leading?: ReactNode;
  /** `danger` sets the label of a `secondary` Button in `danger` (Fotos uden trøje, **Slet**). The word still names the action; never colour alone. */
  tone?: "neutral" | "danger";
};

export function Button({
  label,
  variant = "primary",
  width = "hug",
  loading = false,
  leading,
  tone = "neutral",
  disabled,
  ...props
}: ButtonProps) {
  const theme = useKitTheme();
  const isDisabled = disabled || loading;
  const variantStyle = getVariantStyles(theme)[variant];
  const labelColor: TextColor =
    tone === "danger" && variant === "secondary" ? "danger" : LABEL_COLORS[variant];

  return (
    <Pressable
      accessibilityRole="button"
      style={({ pressed }) => [
        buttonLayoutStyles(theme, width),
        variantStyle,
        isDisabled && { opacity: 0.5 },
        pressed && !isDisabled && { opacity: 0.9 },
      ]}
      disabled={isDisabled}
      {...props}
    >
      {loading ? (
        <ActivityIndicator color={getLoadingColor(theme, variant)} />
      ) : leading ? (
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "center",
            gap: theme.space.sm,
          }}
        >
          {leading}
          <Text variant="label" color={labelColor}>
            {label}
          </Text>
        </View>
      ) : (
        <Text variant="label" color={labelColor}>
          {label}
        </Text>
      )}
    </Pressable>
  );
}

type ButtonDockVariant = "border" | "fade";

type ButtonDockProps = {
  children: ReactNode;
  variant?: ButtonDockVariant;
};

/** Top gradient+blur zone for the fade dock variant. */
export const BUTTON_DOCK_FADE_SCRIM_HEIGHT = FADE_SCRIM_HEIGHT;

/** Scroll clearance for fade overlay: scrim + dock chrome (helper + gap + fill button). Add safe-area bottom. */
export const BUTTON_DOCK_FADE_SCROLL_PADDING =
  BUTTON_DOCK_FADE_SCRIM_HEIGHT +
  metrics.space.lg +
  metrics.type.caption.lineHeight +
  metrics.space.md +
  metrics.size.button;

/**
 * Bottom-pinned footer actions region (docs/design-system.md → Layout → Footer actions).
 * Stacks fill primaries and tertiary paths vertically; safe-area aware.
 */
export function ButtonDock({ children, variant = "border" }: ButtonDockProps) {
  const insets = useSafeAreaInsets();
  const theme = useKitTheme();
  const bottomPadding = Math.max(insets.bottom, theme.space.lg);
  const content = {
    paddingHorizontal: theme.space.lg,
    paddingTop: theme.space.lg,
    gap: theme.space.md,
  };

  if (variant === "fade") {
    return (
      <View style={{ position: "absolute", left: 0, right: 0, bottom: 0 }} pointerEvents="box-none">
        <FadeScrim edge="bottom" />
        <View
          style={[
            content,
            {
              paddingTop: theme.space.sm,
              paddingBottom: bottomPadding,
              backgroundColor: theme.color.canvas,
            },
          ]}
        >
          {children}
        </View>
      </View>
    );
  }

  return (
    <View
      style={[
        content,
        {
          borderTopWidth: 1,
          paddingBottom: bottomPadding,
          borderTopColor: theme.color.borderSubtle,
          backgroundColor: theme.color.canvas,
        },
      ]}
    >
      {children}
    </View>
  );
}

type EmptyStateProps = {
  title: string;
  body?: string;
  action?: ReactNode;
};

export function EmptyState({ title, body, action }: EmptyStateProps) {
  const theme = useKitTheme();

  return (
    <View
      style={{
        flex: 1,
        alignItems: "center",
        justifyContent: "center",
        gap: theme.space.md,
        paddingHorizontal: theme.space.lg,
      }}
    >
      <Text variant="heading" align="center">
        {title}
      </Text>
      {body ? (
        <Text variant="body" color="contentSecondary" align="center">
          {body}
        </Text>
      ) : null}
      {action}
    </View>
  );
}

function getVariantStyles(theme: Theme) {
  return {
    primary: {
      backgroundColor: theme.color.fillPrimary,
    },
    secondary: {
      backgroundColor: theme.color.fillSecondary,
      borderWidth: 1,
      borderColor: theme.color.borderSubtle,
    },
    tertiary: {
      backgroundColor: "transparent",
    },
    destructive: {
      backgroundColor: theme.color.danger,
    },
  } as const;
}

const LABEL_COLORS: Record<ButtonVariant, TextColor> = {
  primary: "contentInverse",
  secondary: "contentPrimary",
  tertiary: "contentPrimary",
  destructive: "contentInverse",
};

function getLoadingColor(theme: Theme, variant: ButtonVariant): string {
  switch (variant) {
    case "primary":
    case "destructive":
      return theme.color.contentInverse;
    case "secondary":
    case "tertiary":
      return theme.color.contentPrimary;
    default: {
      const _exhaustive: never = variant;
      return _exhaustive;
    }
  }
}
