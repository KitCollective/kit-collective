import { MAX_USER_JERSEY_NOTES_LENGTH } from "@kit/domain";
import { useEffect, useState } from "react";
import { copy } from "@/locales";
import { Button, Sheet, TextField } from "@/ui";
import { isNewStory } from "./jersey-detail-view-model";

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
      title={copy.jerseyDetail.story.title}
      dismissLabel={copy.jerseyDetail.story.close}
      close={{ label: copy.jerseyDetail.story.close, testID: "jersey-detail-story-close" }}
      avoidKeyboard
      onDismiss={onDismiss}
      onModalHide={onModalHide}
    >
      <TextField
        label={copy.jerseyDetail.story.title}
        placeholder={copy.jerseyDetail.story.placeholder}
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
        label={copy.jerseyDetail.story.save}
        loading={saving}
        disabled={!isNewStory(story, typed)}
        onPress={() => onSave(typed)}
        testID="jersey-detail-story-save"
      />
    </Sheet>
  );
}
