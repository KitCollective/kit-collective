import { MAX_BID_NOTE_LENGTH } from "@kit/api-contract";
import { useEffect, useState } from "react";
import { copy } from "@/locales";
import { Button, Sheet, TextField } from "@/ui";

export type BidNoteSheetProps = {
  visible: boolean;
  note: string;
  onSave: (note: string) => void;
  onDismiss: () => void;
  onModalHide: () => void;
};

/** Ret on Send bud: one text field with the text keyboard. Closing without Gem keeps the note. */
export function BidNoteSheet({ visible, note, onSave, onDismiss, onModalHide }: BidNoteSheetProps) {
  const [typed, setTyped] = useState(note);

  // Each opening starts from the note the bid carries now.
  useEffect(() => {
    if (visible) {
      setTyped(note);
    }
  }, [visible, note]);

  return (
    <Sheet
      visible={visible}
      title={copy.search.bid.noteTitle}
      dismissLabel={copy.search.bid.noteClose}
      close={{ label: copy.search.bid.noteClose, testID: "bid-note-close" }}
      avoidKeyboard
      onDismiss={onDismiss}
      onModalHide={onModalHide}
      actions={
        <Button
          label={copy.search.bid.noteSave}
          onPress={() => onSave(typed.trim())}
          testID="bid-note-save"
        />
      }
    >
      <TextField
        label={copy.search.bid.noteTitle}
        placeholder={copy.search.bid.notePlaceholder}
        value={typed}
        onChangeText={setTyped}
        maxLength={MAX_BID_NOTE_LENGTH}
        multiline
        autoFocus
        testID="bid-note-input"
      />
    </Sheet>
  );
}
