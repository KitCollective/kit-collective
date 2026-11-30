import type { HandleAvailabilityResponse } from "@kit/api-contract";
import { handleSchema } from "@kit/api-contract";
import { useEffect, useState } from "react";
import { fetchHandleAvailability, updateProfile } from "@/api/identity";
import { Button, Sheet, TextField } from "@/ui";
import { type FieldEdit, openEdit, saveEdit, typeEdit, usernameSheet } from "./field-edit";
import { KeyboardSpacer } from "./keyboard-spacer";
import { PROFILE_COPY } from "./profile-copy";

const CHECK_DELAY_MS = 300;

type FieldSheetProps = {
  visible: boolean;
  accessToken: string;
  current: string;
  onSaved: () => void;
  onDismiss: () => void;
};

export function UsernameSheet({
  visible,
  accessToken,
  current,
  onSaved,
  onDismiss,
}: FieldSheetProps) {
  const [edit, setEdit] = useState<FieldEdit>(() => openEdit(current));
  const [availability, setAvailability] = useState<HandleAvailabilityResponse | null>(null);
  const [saving, setSaving] = useState(false);
  const view = usernameSheet(edit, current, availability);

  // A fresh draft each time the sheet opens, not each time the saved name changes under it.
  // biome-ignore lint/correctness/useExhaustiveDependencies: opening is the only trigger
  useEffect(() => {
    if (visible) {
      setEdit(openEdit(current));
      setAvailability(null);
    }
  }, [visible]);

  useEffect(() => {
    const handle = edit.value;
    if (!visible || handle === current || !handleSchema.safeParse(handle).success) return;
    const timer = setTimeout(() => {
      void fetchHandleAvailability(accessToken, handle)
        .then(setAvailability)
        // No answer means no Ledigt, so Gem stays off until the name is typed again.
        .catch(() => setAvailability(null));
    }, CHECK_DELAY_MS);
    return () => clearTimeout(timer);
  }, [accessToken, current, edit.value, visible]);

  async function save() {
    if (edit.value === current) {
      onDismiss();
      return;
    }
    setSaving(true);
    const result = await saveEdit(edit, {
      save: () => updateProfile(accessToken, { handle: edit.value }),
      isTaken: async () =>
        (await fetchHandleAvailability(accessToken, edit.value)).status === "taken",
    });
    setSaving(false);
    if (result.saved) {
      onSaved();
    } else {
      setEdit(result.edit);
    }
  }

  return (
    <Sheet
      visible={visible}
      title={PROFILE_COPY.username}
      dismissLabel={PROFILE_COPY.close}
      onDismiss={onDismiss}
      testID="username-sheet"
    >
      <TextField
        label={PROFILE_COPY.username}
        value={edit.value}
        onChangeText={(value) => setEdit(typeEdit(edit, value.toLowerCase()))}
        autoCapitalize="none"
        autoCorrect={false}
        autoFocus
        maxLength={30}
        error={view.error}
        confirmation={view.confirmation}
        testID="username-field"
      />
      <Button
        label={view.buttonLabel}
        onPress={() => void save()}
        disabled={!view.canSave}
        loading={saving}
        testID="username-save"
      />
      <KeyboardSpacer />
    </Sheet>
  );
}
