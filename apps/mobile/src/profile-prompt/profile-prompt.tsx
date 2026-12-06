import { View } from "react-native";
import { useKitTheme } from "@/kit-theme";
import { copy } from "@/locales";
import { Button, IconButton } from "@/ui";
import { profilePromptStyle } from "./profile-prompt-style";

type ProfilePromptProps = {
  onOpen: () => void;
  onDismiss: () => void;
};

/**
 * One chip in Samling that offers the profile once the first jersey is saved, with a quiet close
 * (docs/design-system.md → Revision 2026-12-03 · Opstramning, part 4).
 */
export function ProfilePrompt({ onOpen, onDismiss }: ProfilePromptProps) {
  const style = profilePromptStyle(useKitTheme());

  return (
    <View style={style.row} testID="profile-prompt">
      <Button
        size="compact"
        label={copy.profilePrompt.open}
        trailingIcon="chevron-forward"
        testID="profile-prompt-open"
        onPress={onOpen}
      />
      <IconButton
        icon="close"
        label={copy.profilePrompt.dismiss}
        testID="profile-prompt-dismiss"
        onPress={onDismiss}
      />
    </View>
  );
}
