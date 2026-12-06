import { useState } from "react";
import { TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { JerseyReferenceRow } from "@/inbox/jersey-reference-row";
import { messageComposerStyle } from "@/inbox/message-composer-style";
import type { JerseyReference } from "@/inbox/thread-view-model";
import { useKitTheme } from "@/kit-theme";
import { copy } from "@/locales";
import { useKitFontsEnabled } from "@/theme/brand-fonts";
import { Icon, IconButton, Pressable, Text } from "@/ui";
import { useLargeText } from "@/ui/use-large-text";

type MessageComposerProps = {
  value: string;
  onChangeText: (text: string) => void;
  replyTo?: string;
  onDismissReply?: () => void;
  /** The jersey the thread was opened from; shown above the field until dismissed. */
  reference?: JerseyReference | null;
  /** The reference thumb, already resolved to a full URL. */
  referenceThumbUri?: string | null;
  referenceImageHeaders?: Record<string, string>;
  onDismissReference?: () => void;
  onAttach: () => void;
  onSend: () => void;
  disabledSend: boolean;
  pendingImage?: boolean;
};

export function MessageComposer({
  value,
  onChangeText,
  replyTo,
  onDismissReply,
  reference = null,
  referenceThumbUri = null,
  referenceImageHeaders,
  onDismissReference,
  onAttach,
  onSend,
  disabledSend,
  pendingImage = false,
}: MessageComposerProps) {
  const theme = useKitTheme();
  const fontsEnabled = useKitFontsEnabled();
  const insets = useSafeAreaInsets();
  const [focused, setFocused] = useState(false);
  const { fontScale } = useLargeText();
  const style = messageComposerStyle(theme, { focused, canSend: !disabledSend, fontScale });

  return (
    <View style={[style.container, { paddingBottom: Math.max(insets.bottom, style.minBottom) }]}>
      {reference ? (
        <JerseyReferenceRow
          testID="composer-jersey-reference"
          caption={reference.caption}
          label={reference.label}
          thumbUri={referenceThumbUri}
          imageHeaders={referenceImageHeaders}
          dismissName={reference.dismissName}
          onDismiss={onDismissReference}
          accessibilityLabel={reference.accessibilityLabel}
        />
      ) : null}
      {replyTo ? (
        <View style={style.replyRow}>
          <View style={style.replyText}>
            <Text variant="caption" color="contentSecondary" numberOfLines={1}>
              {replyTo}
            </Text>
          </View>
          <IconButton
            icon="close"
            label={copy.inbox.composer.closeReply}
            onPress={() => onDismissReply?.()}
          />
        </View>
      ) : null}
      <View style={style.row}>
        <IconButton icon="image-outline" label={copy.inbox.composer.addImage} onPress={onAttach} />
        <TextInput
          testID="composer-input"
          accessibilityLabel={copy.inbox.composer.label}
          placeholder={copy.inbox.composer.placeholder}
          placeholderTextColor={style.placeholderColor}
          value={value}
          onChangeText={onChangeText}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          multiline
          style={[style.input, !fontsEnabled && { fontFamily: undefined }]}
        />
        <Pressable
          testID="composer-send"
          accessibilityLabel={copy.inbox.composer.send}
          accessibilityState={{ disabled: disabledSend }}
          disabled={disabledSend}
          onPress={onSend}
        >
          <View style={style.send}>
            <Icon name="arrow-up" color={style.sendIconColor} />
          </View>
        </Pressable>
      </View>
      {pendingImage ? (
        <Text variant="caption" color="contentSecondary">
          {copy.inbox.composer.imageReady}
        </Text>
      ) : null}
    </View>
  );
}
