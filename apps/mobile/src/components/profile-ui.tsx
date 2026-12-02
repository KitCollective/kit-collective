import type { ReactNode } from "react";
import { Pressable, StyleSheet, TextInput, View } from "react-native";
import { Avatar } from "@/components/avatar";
import { IconButton } from "@/components/ui";
import { type Theme, useKitTheme } from "@/kit-theme";
import { copy } from "@/locales";
import { useKitFontsEnabled } from "@/theme/brand-fonts";
import { Icon, type IconName, Text } from "@/ui";
import { textStyle } from "@/ui/text-style";

/** Every row, field and group of the Profil lists, drawn from the theme. */
function profileStyle(theme: Theme) {
  const { space, size, radius, color } = theme;
  return {
    drillHeader: {
      flexDirection: "row" as const,
      alignItems: "center" as const,
      paddingHorizontal: space.lg,
      paddingBottom: space.lg,
      gap: space.sm,
    },
    trailing: { minWidth: size.hitTarget, alignItems: "flex-end" as const },
    trailingSpacer: { width: size.hitTarget, height: size.hitTarget },
    field: { gap: space.sm },
    labelRow: { flexDirection: "row" as const, alignItems: "baseline" as const, gap: space.sm },
    input: {
      minHeight: size.button,
      borderWidth: 1,
      borderRadius: radius.md,
      paddingHorizontal: space.lg,
      paddingVertical: space.sm,
    },
    inputMultiline: {
      minHeight: space.xxxl * 2 + space.xl,
      textAlignVertical: "top" as const,
    },
    row: {
      minHeight: size.row,
      flexDirection: "row" as const,
      alignItems: "center" as const,
      gap: space.md,
      paddingHorizontal: space.lg,
      paddingVertical: space.sm,
    },
    avatarRow: { borderBottomWidth: 1 },
    /** Rows on the padded canvas take the screen's inset, not their own. */
    flatRow: { paddingHorizontal: 0 },
    rowBody: { flex: 1, gap: space.xxs },
    pressed: { opacity: 0.9 },
    identityCard: { gap: space.md },
    identityRow: { flexDirection: "row" as const, alignItems: "center" as const, gap: space.md },
    identityTextColumn: { flex: 1, gap: space.xxs },
    shrink: { flexShrink: 1 },
    group: { borderWidth: 1, borderRadius: radius.md, overflow: "hidden" as const },
    divider: { height: StyleSheet.hairlineWidth, marginHorizontal: space.lg },
    dividerFlush: { marginHorizontal: 0 },
    actionTarget: {
      minWidth: size.hitTarget,
      minHeight: size.hitTarget,
      alignItems: "center" as const,
      justifyContent: "center" as const,
    },
    peerInitial: {
      width: size.hitTarget,
      height: size.hitTarget,
      borderRadius: radius.pill,
      alignItems: "center" as const,
      justifyContent: "center" as const,
      backgroundColor: color.fillSecondary,
    },
    flex: { flex: 1 },
    switchTrack: {
      width: size.switch.width,
      height: size.switch.height,
      borderRadius: radius.pill,
      padding: (size.switch.height - size.switch.thumb) / 2,
      justifyContent: "center" as const,
    },
    switchThumb: {
      width: size.switch.thumb,
      height: size.switch.thumb,
      borderRadius: radius.pill,
    },
  };
}

type DrillHeaderProps = {
  title: string;
  onBack: () => void;
  trailing?: ReactNode;
};

export function DrillHeader({ title, onBack, trailing }: DrillHeaderProps) {
  const theme = useKitTheme();
  const style = profileStyle(theme);

  return (
    <View style={style.drillHeader}>
      <IconButton name="Tilbage" icon="arrow-back" onPress={onBack} />
      <View style={style.flex}>
        <Text variant="title" align="center">
          {title}
        </Text>
      </View>
      <View style={style.trailing}>{trailing ?? <View style={style.trailingSpacer} />}</View>
    </View>
  );
}

type TextFieldProps = {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  helper?: string;
  helperTone?: "secondary" | "danger";
  meta?: string;
  multiline?: boolean;
  autoCapitalize?: "none" | "sentences" | "words" | "characters";
  secureTextEntry?: boolean;
};

export function TextField({
  label,
  value,
  onChangeText,
  helper,
  helperTone = "secondary",
  meta,
  multiline = false,
  autoCapitalize = "none",
  secureTextEntry = false,
}: TextFieldProps) {
  const theme = useKitTheme();
  const fontsEnabled = useKitFontsEnabled();
  const style = profileStyle(theme);

  return (
    <View style={style.field}>
      <View style={style.labelRow}>
        <Text variant="label">{label}</Text>
        {meta ? (
          <Text variant="caption" color="contentSecondary">
            {meta}
          </Text>
        ) : null}
      </View>
      <TextInput
        accessibilityLabel={meta ? `${label}, ${meta}` : label}
        autoCapitalize={autoCapitalize}
        multiline={multiline}
        secureTextEntry={secureTextEntry}
        value={value}
        onChangeText={onChangeText}
        style={[
          style.input,
          textStyle(theme, { variant: "body", fontsEnabled }),
          multiline && style.inputMultiline,
          {
            borderColor: helperTone === "danger" ? theme.color.danger : theme.color.borderSubtle,
            backgroundColor: theme.color.surface,
          },
        ]}
        placeholderTextColor={theme.color.contentSecondary}
      />
      {helper ? (
        <Text variant="caption" color={helperTone === "danger" ? "danger" : "contentSecondary"}>
          {helper}
        </Text>
      ) : null}
    </View>
  );
}

type ListNavigateRowProps = {
  title: string;
  meta?: string;
  /** Leading icon: own Profil home rows only (docs/design-system.md List row); omit elsewhere. */
  icon?: IconName;
  onPress: () => void;
  testID?: string;
};

export function ListNavigateRow({ title, meta, icon, onPress, testID }: ListNavigateRowProps) {
  const style = profileStyle(useKitTheme());

  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [style.row, pressed && style.pressed]}
    >
      {icon ? <Icon name={icon} /> : null}
      <View style={style.rowBody}>
        <Text variant="body">{title}</Text>
        {meta ? (
          <Text variant="caption" color="contentSecondary">
            {meta}
          </Text>
        ) : null}
      </View>
      <Icon name="chevron-forward" size="sm" color="contentSecondary" />
    </Pressable>
  );
}

type ListDangerRowProps = {
  title: string;
  icon: IconName;
  onPress: () => void;
  showHairline?: boolean;
  testID?: string;
};

export function ListDangerRow({
  title,
  icon,
  onPress,
  showHairline = false,
  testID,
}: ListDangerRowProps) {
  const theme = useKitTheme();
  const style = profileStyle(theme);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [
        style.row,
        showHairline && {
          borderBottomWidth: StyleSheet.hairlineWidth,
          borderBottomColor: theme.color.borderSubtle,
        },
        pressed && style.pressed,
      ]}
    >
      <Icon name={icon} color="danger" />
      <View style={style.flex}>
        <Text variant="body" color="danger">
          {title}
        </Text>
      </View>
    </Pressable>
  );
}

type ListValueRowProps = {
  title: string;
  value?: string | null;
  meta?: string;
  helper?: string;
  actionLabel?: string;
  onAction?: () => void;
  onPress?: () => void;
  chevron?: boolean;
};

export function ListValueRow({
  title,
  value,
  meta,
  helper,
  actionLabel,
  onAction,
  onPress,
  chevron = false,
}: ListValueRowProps) {
  const style = profileStyle(useKitTheme());

  const body = (
    <>
      <View style={style.rowBody}>
        <Text variant="body">{title}</Text>
        {value ? (
          <Text variant="body" color="contentSecondary">
            {value}
          </Text>
        ) : null}
        {meta ? (
          <Text variant="caption" color="contentSecondary">
            {meta}
          </Text>
        ) : null}
        {helper ? (
          <Text variant="caption" color="contentSecondary">
            {helper}
          </Text>
        ) : null}
      </View>
      {actionLabel && onAction ? (
        <Pressable accessibilityRole="button" onPress={onAction} style={style.actionTarget}>
          <Text variant="label">{actionLabel}</Text>
        </Pressable>
      ) : onPress || chevron ? (
        <Icon name="chevron-forward" size="sm" color="contentSecondary" />
      ) : null}
    </>
  );

  if (onPress) {
    return (
      <Pressable
        accessibilityRole="button"
        onPress={onPress}
        style={({ pressed }) => [style.row, pressed && style.pressed]}
      >
        {body}
      </Pressable>
    );
  }

  return <View style={style.row}>{body}</View>;
}

export function ProfileRowDivider({ inset = true }: { inset?: boolean }) {
  const theme = useKitTheme();
  const style = profileStyle(theme);
  return (
    <View
      style={[
        style.divider,
        !inset && style.dividerFlush,
        { backgroundColor: theme.color.borderSubtle },
      ]}
    />
  );
}

type ProfileHomeRowProps = {
  label: string;
  value: string;
  accessibilityLabel: string;
  /** Favoritter sets the count quiet and small; the KitCollective+ status stays `body`. */
  monoValue?: boolean;
  /** Without a target the row is read-only and has no chevron. */
  onPress?: () => void;
};

/** A flat Profil home row: label left, value right, announced as one phrase. */
export function ProfileHomeRow({
  label,
  value,
  accessibilityLabel,
  monoValue = false,
  onPress,
}: ProfileHomeRowProps) {
  const style = profileStyle(useKitTheme());

  const chevron = onPress !== undefined;

  const body = (
    <>
      <View style={style.flex}>
        <Text variant="body">{label}</Text>
      </View>
      <Text variant={monoValue ? "caption" : "body"} color="contentSecondary">
        {value}
      </Text>
      {chevron ? <Icon name="chevron-forward" size="sm" color="contentSecondary" /> : null}
    </>
  );

  if (!onPress) {
    return (
      <View accessible accessibilityLabel={accessibilityLabel} style={[style.row, style.flatRow]}>
        {body}
      </View>
    );
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      style={({ pressed }) => [style.row, style.flatRow, pressed && style.pressed]}
    >
      {body}
    </Pressable>
  );
}

type PeerIdentityCardProps = {
  handle: string;
  locationCaption?: string | null;
  aboutMe?: string | null;
  avatarUri?: string | null;
  avatarHeaders?: Record<string, string>;
};

export function PeerIdentityCard({
  handle,
  locationCaption,
  aboutMe,
  avatarUri,
  avatarHeaders,
}: PeerIdentityCardProps) {
  const style = profileStyle(useKitTheme());

  return (
    <View style={style.identityCard}>
      <View style={style.identityRow}>
        <Avatar handle={handle} uri={avatarUri} uriHeaders={avatarHeaders} size="lg" />
        <View style={style.identityTextColumn}>
          <View style={style.shrink}>
            <Text variant="headingSm">{handle}</Text>
          </View>
          {locationCaption ? (
            <Text variant="caption" color="contentSecondary">
              {locationCaption}
            </Text>
          ) : null}
        </View>
      </View>
      {aboutMe ? (
        <Text variant="body" color="contentSecondary">
          {aboutMe}
        </Text>
      ) : null}
    </View>
  );
}

type AvatarChangeRowProps = {
  handle: string;
  avatarUri?: string | null;
  avatarHeaders?: Record<string, string>;
  onPress: () => void;
};

export function AvatarChangeRow({
  handle,
  avatarUri,
  avatarHeaders,
  onPress,
}: AvatarChangeRowProps) {
  const theme = useKitTheme();
  const style = profileStyle(theme);

  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        style.row,
        style.avatarRow,
        { borderColor: theme.color.borderSubtle },
        pressed && style.pressed,
      ]}
    >
      <Avatar handle={handle} uri={avatarUri} uriHeaders={avatarHeaders} size="md" />
      <View style={style.flex}>
        <Text variant="body">{copy.profile.changePhoto}</Text>
      </View>
      <Icon name="chevron-forward" size="sm" color="contentSecondary" />
    </Pressable>
  );
}

export function ProfileSurfaceGroup({ children }: { children: ReactNode }) {
  const theme = useKitTheme();
  const style = profileStyle(theme);

  return (
    <View
      style={[
        style.group,
        {
          backgroundColor: theme.color.surface,
          borderColor: theme.color.borderSubtle,
        },
      ]}
    >
      {children}
    </View>
  );
}

/** A run of flat rows on the canvas: no card, no border. Rows separate with `ProfileRowDivider`. */
export function ProfileFlatSection({ children }: { children: ReactNode }) {
  return <View>{children}</View>;
}

type ListPeerStubRowProps = {
  handle: string;
  meta: string;
  onPress?: () => void;
};

export function ListPeerStubRow({ handle, meta, onPress }: ListPeerStubRowProps) {
  const style = profileStyle(useKitTheme());
  const initial = handle.trim().charAt(0).toUpperCase() || "?";

  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={!onPress}
      style={({ pressed }) => [style.row, pressed && onPress ? style.pressed : null]}
    >
      <View style={style.peerInitial}>
        <Text variant="headingSm">{initial}</Text>
      </View>
      <View style={style.rowBody}>
        <Text variant="headingSm">{handle}</Text>
        <Text variant="caption" color="contentSecondary">
          {meta}
        </Text>
      </View>
      <Icon name="chevron-forward" size="sm" color="contentSecondary" />
    </Pressable>
  );
}

type SwitchControlProps = {
  value: boolean;
  disabled?: boolean;
  onValueChange: (value: boolean) => void;
  accessibilityLabel: string;
  testID?: string;
  hitSlop?: number;
};

export function SwitchControl({
  value,
  disabled = false,
  onValueChange,
  accessibilityLabel,
  testID,
  hitSlop,
}: SwitchControlProps) {
  const theme = useKitTheme();
  const style = profileStyle(theme);

  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={accessibilityLabel}
      testID={testID}
      hitSlop={hitSlop}
      accessibilityState={{ checked: value, disabled }}
      disabled={disabled}
      onPress={() => onValueChange(!value)}
      style={({ pressed }) => [
        style.switchTrack,
        {
          backgroundColor: value ? theme.color.fillPrimary : theme.color.fillTertiary,
          opacity: pressed && !disabled ? 0.9 : 1,
        },
      ]}
    >
      <View
        style={[
          style.switchThumb,
          {
            backgroundColor: value ? theme.color.contentInverse : theme.color.surface,
            alignSelf: value ? "flex-end" : "flex-start",
          },
        ]}
      />
    </Pressable>
  );
}

type ListSwitchRowProps = {
  title: string;
  helper?: string;
  value: boolean;
  disabled?: boolean;
  onValueChange: (value: boolean) => void;
};

export function ListSwitchRow({
  title,
  helper,
  value,
  disabled = false,
  onValueChange,
}: ListSwitchRowProps) {
  const style = profileStyle(useKitTheme());

  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={() => onValueChange(!value)}
      style={({ pressed }) => [
        style.row,
        { opacity: disabled ? 0.4 : 1 },
        pressed && !disabled && style.pressed,
      ]}
    >
      <View style={style.rowBody}>
        <Text variant="body">{title}</Text>
        {helper ? (
          <Text variant="caption" color="contentSecondary">
            {helper}
          </Text>
        ) : null}
      </View>
      <SwitchControl
        value={value}
        disabled={disabled}
        onValueChange={onValueChange}
        accessibilityLabel={title}
      />
    </Pressable>
  );
}

type ListSelectRowProps = {
  title: string;
  selected: boolean;
  onPress: () => void;
};

export function ListSelectRow({ title, selected, onPress }: ListSelectRowProps) {
  const style = profileStyle(useKitTheme());

  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [style.row, pressed && style.pressed]}
    >
      <View style={style.flex}>
        <Text variant="body">{title}</Text>
      </View>
      {selected ? (
        <Icon name="checkmark" />
      ) : (
        <Icon name="chevron-forward" size="sm" color="contentSecondary" />
      )}
    </Pressable>
  );
}

type ListMetaRowProps = {
  title: string;
  meta: string;
};

export function ListMetaRow({ title, meta }: ListMetaRowProps) {
  const style = profileStyle(useKitTheme());

  return (
    <View style={style.row}>
      <View style={style.flex}>
        <Text variant="body">{title}</Text>
      </View>
      <Text variant="caption" color="contentSecondary">
        {meta}
      </Text>
    </View>
  );
}
