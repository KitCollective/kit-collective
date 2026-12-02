import { StyleSheet, View } from "react-native";
import { Banner } from "@/components/catalog-ui";
import { Button } from "@/components/ui";
import { useKitTheme } from "@/kit-theme";
import { copy } from "@/locales";

type ProfilePromptProps = {
  onOpen: () => void;
  onDismiss: () => void;
};

/** Dismissible prompt in Samling that offers the profile once the first jersey is saved. */
export function ProfilePrompt({ onOpen, onDismiss }: ProfilePromptProps) {
  const theme = useKitTheme();

  return (
    <View
      style={{ paddingHorizontal: theme.space.lg, paddingBottom: theme.space.sm }}
      testID="profile-prompt"
    >
      <Banner
        tone="info"
        message={copy.profilePrompt.message}
        action={
          <View style={[styles.actions, { gap: theme.space.sm }]}>
            <Button
              label={copy.profilePrompt.open}
              variant="tertiary"
              width="hug"
              testID="profile-prompt-open"
              onPress={onOpen}
            />
            <Button
              label={copy.profilePrompt.dismiss}
              variant="tertiary"
              width="hug"
              testID="profile-prompt-dismiss"
              onPress={onDismiss}
            />
          </View>
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  actions: {
    flexDirection: "row",
  },
});
