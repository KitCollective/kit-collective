import { Ionicons } from "@expo/vector-icons";
import type { ComponentProps, ReactNode } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { Avatar } from "@/components/avatar";
import { IconButton } from "@/components/ui";
import { copy } from "@/locales";
import { useTypography } from "@/theme/brand-fonts";
import { radius, space } from "@/theme/tokens";
import { useTheme } from "@/theme/use-theme";

type IoniconName = ComponentProps<typeof Ionicons>["name"];

type DrillHeaderProps = {
  title: string;
  onBack: () => void;
  trailing?: ReactNode;
};

export function DrillHeader({ title, onBack, trailing }: DrillHeaderProps) {
  const theme = useTheme();
  const typography = useTypography();

  return (
    <View style={styles.drillHeader}>
      <IconButton name="Tilbage" icon="arrow-back" onPress={onBack} />
      <Text style={[typography.title, styles.drillTitle, { color: theme.contentPrimary }]}>
        {title}
      </Text>
      <View style={styles.trailing}>{trailing ?? <View style={styles.trailingSpacer} />}</View>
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
  const theme = useTheme();
  const typography = useTypography();
  const labelStyle = meta ? typography.label : typography.labelSm;

  return (
    <View style={styles.field}>
      <View style={styles.labelRow}>
        <Text style={[labelStyle, { color: theme.contentPrimary }]}>{label}</Text>
        {meta ? (
          <Text style={[typography.caption, { color: theme.contentMuted }]}>{meta}</Text>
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
          styles.input,
          typography.body,
          multiline && styles.inputMultiline,
          {
            borderColor: helperTone === "danger" ? theme.danger : theme.borderSubtle,
            color: theme.contentPrimary,
            backgroundColor: theme.surface,
          },
        ]}
        placeholderTextColor={theme.contentMuted}
      />
      {helper ? (
        <Text
          style={[
            typography.caption,
            { color: helperTone === "danger" ? theme.danger : theme.contentSecondary },
          ]}
        >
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
  icon?: IoniconName;
  onPress: () => void;
  testID?: string;
};

export function ListNavigateRow({ title, meta, icon, onPress, testID }: ListNavigateRowProps) {
  const theme = useTheme();
  const typography = useTypography();

  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      {icon ? (
        <Ionicons name={icon} size={22} color={theme.contentPrimary} accessibilityElementsHidden />
      ) : null}
      <View style={styles.rowBody}>
        <Text style={[typography.body, { color: theme.contentPrimary }]}>{title}</Text>
        {meta ? <Text style={[typography.mono, { color: theme.contentMuted }]}>{meta}</Text> : null}
      </View>
      <Ionicons
        name="chevron-forward"
        size={18}
        color={theme.contentMuted}
        accessibilityElementsHidden
      />
    </Pressable>
  );
}

type ListDangerRowProps = {
  title: string;
  icon: IoniconName;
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
  const theme = useTheme();
  const typography = useTypography();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [
        styles.row,
        showHairline && {
          borderBottomWidth: StyleSheet.hairlineWidth,
          borderBottomColor: theme.borderSubtle,
        },
        pressed && styles.pressed,
      ]}
    >
      <Ionicons name={icon} size={22} color={theme.danger} accessibilityElementsHidden />
      <Text style={[typography.body, styles.dangerLabel, { color: theme.danger }]}>{title}</Text>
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
  const theme = useTheme();
  const typography = useTypography();

  const body = (
    <>
      <View style={styles.rowBody}>
        <Text style={[typography.body, { color: theme.contentPrimary }]}>{title}</Text>
        {value ? (
          <Text style={[typography.body, { color: theme.contentSecondary }]}>{value}</Text>
        ) : null}
        {meta ? <Text style={[typography.mono, { color: theme.contentMuted }]}>{meta}</Text> : null}
        {helper ? (
          <Text style={[typography.caption, { color: theme.contentSecondary }]}>{helper}</Text>
        ) : null}
      </View>
      {actionLabel && onAction ? (
        <Pressable accessibilityRole="button" onPress={onAction} style={styles.actionTarget}>
          <Text style={[typography.label, { color: theme.contentPrimary }]}>{actionLabel}</Text>
        </Pressable>
      ) : onPress || chevron ? (
        <Ionicons
          name="chevron-forward"
          size={18}
          color={theme.contentMuted}
          accessibilityElementsHidden
        />
      ) : null}
    </>
  );

  if (onPress) {
    return (
      <Pressable
        accessibilityRole="button"
        onPress={onPress}
        style={({ pressed }) => [styles.row, pressed && styles.pressed]}
      >
        {body}
      </Pressable>
    );
  }

  return <View style={styles.row}>{body}</View>;
}

export function ProfileRowDivider({ inset = true }: { inset?: boolean }) {
  const theme = useTheme();
  return (
    <View
      style={[
        styles.divider,
        !inset && styles.dividerFlush,
        { backgroundColor: theme.borderSubtle },
      ]}
    />
  );
}

type ProfileHomeRowProps = {
  label: string;
  value: string;
  accessibilityLabel: string;
  /** Favoritter sets the count in `mono`; the KitCollective+ status stays `body`. */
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
  const theme = useTheme();
  const typography = useTypography();

  const chevron = onPress !== undefined;

  const body = (
    <>
      <Text style={[typography.body, styles.selectTitle, { color: theme.contentPrimary }]}>
        {label}
      </Text>
      <Text
        style={[monoValue ? typography.mono : typography.body, { color: theme.contentSecondary }]}
      >
        {value}
      </Text>
      {chevron ? (
        <Ionicons
          name="chevron-forward"
          size={18}
          color={theme.contentMuted}
          accessibilityElementsHidden
        />
      ) : null}
    </>
  );

  if (!onPress) {
    return (
      <View accessible accessibilityLabel={accessibilityLabel} style={[styles.row, styles.flatRow]}>
        {body}
      </View>
    );
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      style={({ pressed }) => [styles.row, styles.flatRow, pressed && styles.pressed]}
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
  const theme = useTheme();
  const typography = useTypography();

  return (
    <View style={styles.identityCard}>
      <View style={styles.identityRow}>
        <Avatar handle={handle} uri={avatarUri} uriHeaders={avatarHeaders} size="lg" />
        <View style={styles.identityTextColumn}>
          <Text style={[typography.headingSm, { color: theme.contentPrimary, flexShrink: 1 }]}>
            {handle}
          </Text>
          {locationCaption ? (
            <Text style={[typography.mono, { color: theme.contentMuted }]}>{locationCaption}</Text>
          ) : null}
        </View>
      </View>
      {aboutMe ? (
        <Text style={[typography.body, { color: theme.contentSecondary }]}>{aboutMe}</Text>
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
  const theme = useTheme();
  const typography = useTypography();

  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        styles.avatarRow,
        { borderColor: theme.borderSubtle },
        pressed && styles.pressed,
      ]}
    >
      <Avatar handle={handle} uri={avatarUri} uriHeaders={avatarHeaders} size="md" />
      <Text style={[typography.body, { color: theme.contentPrimary, flex: 1 }]}>
        {copy.profile.changePhoto}
      </Text>
      <Ionicons
        name="chevron-forward"
        size={18}
        color={theme.contentMuted}
        accessibilityElementsHidden
      />
    </Pressable>
  );
}

export function ProfileSurfaceGroup({ children }: { children: ReactNode }) {
  const theme = useTheme();

  return (
    <View
      style={[
        styles.group,
        {
          backgroundColor: theme.surface,
          borderColor: theme.borderSubtle,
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
  const theme = useTheme();
  const typography = useTypography();
  const initial = handle.trim().charAt(0).toUpperCase() || "?";

  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={!onPress}
      style={({ pressed }) => [styles.row, pressed && onPress ? styles.pressed : null]}
    >
      <View style={[styles.peerInitial, { backgroundColor: theme.fillSecondary }]}>
        <Text style={[typography.headingSm, { color: theme.contentPrimary }]}>{initial}</Text>
      </View>
      <View style={styles.rowBody}>
        <Text style={[typography.headingSm, { color: theme.contentPrimary }]}>{handle}</Text>
        <Text style={[typography.mono, { color: theme.contentMuted }]}>{meta}</Text>
      </View>
      <Ionicons
        name="chevron-forward"
        size={18}
        color={theme.contentMuted}
        accessibilityElementsHidden
      />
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
  const theme = useTheme();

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
        styles.switchTrack,
        {
          backgroundColor: value ? theme.fillPrimary : theme.borderSubtle,
          opacity: pressed && !disabled ? 0.9 : 1,
        },
      ]}
    >
      <View
        style={[
          styles.switchThumb,
          {
            backgroundColor: value ? theme.contentInverse : theme.surface,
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
  const theme = useTheme();
  const typography = useTypography();

  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={() => onValueChange(!value)}
      style={({ pressed }) => [
        styles.row,
        { opacity: disabled ? 0.4 : 1 },
        pressed && !disabled && styles.pressed,
      ]}
    >
      <View style={styles.rowBody}>
        <Text style={[typography.body, { color: theme.contentPrimary }]}>{title}</Text>
        {helper ? (
          <Text style={[typography.caption, { color: theme.contentSecondary }]}>{helper}</Text>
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
  const theme = useTheme();
  const typography = useTypography();

  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <Text style={[typography.body, styles.selectTitle, { color: theme.contentPrimary }]}>
        {title}
      </Text>
      {selected ? (
        <Ionicons
          name="checkmark"
          size={22}
          color={theme.fillPrimary}
          accessibilityElementsHidden
        />
      ) : (
        <Ionicons
          name="chevron-forward"
          size={18}
          color={theme.contentMuted}
          accessibilityElementsHidden
        />
      )}
    </Pressable>
  );
}

type ListMetaRowProps = {
  title: string;
  meta: string;
};

export function ListMetaRow({ title, meta }: ListMetaRowProps) {
  const theme = useTheme();
  const typography = useTypography();

  return (
    <View style={styles.row}>
      <Text style={[typography.body, styles.selectTitle, { color: theme.contentPrimary }]}>
        {title}
      </Text>
      <Text style={[typography.mono, { color: theme.contentMuted }]}>{meta}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  drillHeader: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: space.insetMd,
    paddingBottom: space.insetMd,
    gap: space.gapSm,
  },
  drillTitle: {
    flex: 1,
    textAlign: "center",
  },
  trailing: {
    minWidth: 44,
    alignItems: "flex-end",
  },
  trailingSpacer: {
    width: 44,
    height: 44,
  },
  field: {
    gap: space.gapSm,
  },
  labelRow: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: space.gapSm,
  },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: space.insetMd,
    paddingVertical: space.insetSm,
  },
  inputMultiline: {
    minHeight: 120,
    textAlignVertical: "top",
  },
  row: {
    minHeight: 56,
    flexDirection: "row",
    alignItems: "center",
    gap: space.gapMd,
    paddingHorizontal: space.insetMd,
    paddingVertical: space.insetSm,
  },
  avatarRow: {
    borderBottomWidth: 1,
  },
  /** Rows on the padded canvas take the screen's inset, not their own. */
  flatRow: {
    paddingHorizontal: 0,
  },
  rowBody: {
    flex: 1,
    gap: 2,
  },
  pressed: {
    opacity: 0.9,
  },
  identityCard: {
    gap: space.gapMd,
  },
  identityRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.gapMd,
  },
  identityTextColumn: {
    flex: 1,
    gap: 2,
  },
  group: {
    borderWidth: 1,
    borderRadius: radius.md,
    overflow: "hidden",
  },
  divider: {
    height: 1,
    marginHorizontal: space.insetMd,
  },
  dividerFlush: {
    marginHorizontal: 0,
  },
  actionTarget: {
    minWidth: 44,
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  peerInitial: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
  },
  dangerLabel: {
    flex: 1,
  },
  switchTrack: {
    width: 52,
    height: 32,
    borderRadius: radius.pill,
    padding: 2,
    justifyContent: "center",
  },
  switchThumb: {
    width: 28,
    height: 28,
    borderRadius: 14,
  },
  selectTitle: {
    flex: 1,
  },
});
