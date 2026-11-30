import { MAX_USER_JERSEY_NOTES_LENGTH } from "@kit/domain";
import { useEffect, useState } from "react";
import { Button, Sheet, TextField } from "@/ui";
import { isNewStory, STORY_LABEL } from "./jersey-detail-view-model";

const DISMISS_LABEL = "Luk";
const SAVE_LABEL = "Gem";
const PLACEHOLDER = "Hvor har du den fra?";

export type JerseyStorySheetProps = {
  visible: boolean;
  /** The saved story; null or undefined while there is none. */
  story: string | null | undefined;
  saving: boolean;
  /** Shown under the field when the save failed; what was typed stays. */
  error?: string;
  onSave: (story: string) => void;
  onDismiss: () => void;
  onModalHide: () => void;
};

export function JerseyStorySheet({
  visible,
  story,
  saving,
  error,
  onSave,
  onDismiss,
  onModalHide,
}: JerseyStorySheetProps) {
  const [typed, setTyped] = useState("");

  // Each opening starts from the saved story.
  useEffect(() => {
    if (visible) {
      setTyped(story ?? "");
    }
  }, [visible, story]);

  return (
    <Sheet
      visible={visible}
      title={STORY_LABEL}
      dismissLabel={DISMISS_LABEL}
      close={{ label: DISMISS_LABEL, testID: "jersey-detail-story-close" }}
      avoidKeyboard
      onDismiss={onDismiss}
      onModalHide={onModalHide}
    >
      <TextField
        label={STORY_LABEL}
        placeholder={PLACEHOLDER}
        value={typed}
        onChangeText={setTyped}
        maxLength={MAX_USER_JERSEY_NOTES_LENGTH}
        multiline
        autoFocus
        error={error}
        testID="jersey-detail-story-input"
      />
      <Button
        variant="primary"
        label={SAVE_LABEL}
        loading={saving}
        disabled={!isNewStory(story, typed)}
        onPress={() => onSave(typed)}
        testID="jersey-detail-story-save"
      />
    </Sheet>
  );
}
