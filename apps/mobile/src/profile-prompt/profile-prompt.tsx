import { StyleSheet, View } from "react-native";
import { Banner } from "@/components/catalog-ui";
import { Button } from "@/components/ui";
import { copy } from "@/locales";
import { space } from "@/theme/tokens";

type ProfilePromptProps = {
  onOpen: () => void;
  onDismiss: () => void;
};

/** Dismissible prompt in Samling that offers the profile once the first jersey is saved. */
export function ProfilePrompt({ onOpen, onDismiss }: ProfilePromptProps) {
  return (
    <View style={styles.wrap} testID="profile-prompt">
      <Banner
        tone="info"
        message={copy.profilePrompt.message}
        action={
          <View style={styles.actions}>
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
  wrap: {
    paddingHorizontal: space.insetMd,
    paddingBottom: space.insetSm,
  },
  actions: {
    flexDirection: "row",
    gap: space.gapSm,
  },
});
