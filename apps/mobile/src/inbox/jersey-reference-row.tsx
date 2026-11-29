import { View } from "react-native";
import { messageComposerStyle } from "@/inbox/message-composer-style";
import { useKitTheme } from "@/kit-theme";
import { IconButton, JerseyPhoto, Text } from "@/ui";

type JerseyReferenceRowProps = {
  caption: string;
  label: string;
  /** The jersey thumb, already resolved to a full URL; null shows the empty slot. */
  thumbUri: string | null;
  imageHeaders?: Record<string, string>;
  /** With a dismiss name and handler the row is the composer's; without, it is read-only (above a bubble). */
  dismissName?: string;
  onDismiss?: () => void;
  accessibilityLabel?: string;
  testID?: string;
};

/** The jersey a thread was opened from, or a message is about: thumb, Om trøjen, club and season. */
export function JerseyReferenceRow({
  caption,
  label,
  thumbUri,
  imageHeaders,
  dismissName,
  onDismiss,
  accessibilityLabel,
  testID,
}: JerseyReferenceRowProps) {
  const style = messageComposerStyle(useKitTheme(), { focused: false, canSend: false });

  return (
    <View testID={testID} style={style.reference}>
      <View
        style={style.referenceSummary}
        accessible
        accessibilityLabel={accessibilityLabel ?? `${caption}, ${label}`}
      >
        <View style={style.referenceThumb}>
          <JerseyPhoto
            variant="strip"
            source={thumbUri ? { uri: thumbUri, headers: imageHeaders } : undefined}
          />
        </View>
        <View style={style.referenceText}>
          <Text variant="caption" color="contentSecondary">
            {caption}
          </Text>
          <Text variant="label" numberOfLines={1}>
            {label}
          </Text>
        </View>
      </View>
      {dismissName && onDismiss ? (
        <IconButton
          testID={testID ? `${testID}-dismiss` : undefined}
          label={dismissName}
          icon="close"
          onPress={onDismiss}
        />
      ) : null}
    </View>
  );
}
