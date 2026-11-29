import { useEffect, useState } from "react";
import { View } from "react-native";
import { updateProfile } from "@/api/identity";
import { useKitTheme } from "@/kit-theme";
import { Button, Sheet, Text, TextField } from "@/ui";
import {
  ABOUT_MAX_LENGTH,
  aboutSheet,
  type FieldEdit,
  openEdit,
  saveEdit,
  typeEdit,
} from "./field-edit";
import { KeyboardSpacer } from "./keyboard-spacer";
import { PROFILE_COPY } from "./profile-copy";
import { profileStyle } from "./profile-style";

export function AboutSheet({
  visible,
  accessToken,
  current,
  onSaved,
  onDismiss,
}: {
  visible: boolean;
  accessToken: string;
  current: string;
  onSaved: () => void;
  onDismiss: () => void;
}) {
  const style = profileStyle(useKitTheme());
  const [edit, setEdit] = useState<FieldEdit>(() => openEdit(current));
  const [saving, setSaving] = useState(false);
  const view = aboutSheet(edit);

  // A fresh draft each time the sheet opens; a failed save must not be overwritten.
  // biome-ignore lint/correctness/useExhaustiveDependencies: opening is the only trigger
  useEffect(() => {
    if (visible) setEdit(openEdit(current));
  }, [visible]);

  async function save() {
    setSaving(true);
    const result = await saveEdit(edit, {
      save: () => updateProfile(accessToken, { aboutMe: edit.value.trim() || null }),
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
      title={PROFILE_COPY.about}
      dismissLabel={PROFILE_COPY.close}
      onDismiss={onDismiss}
      testID="about-sheet"
    >
      <TextField
        label={PROFILE_COPY.about}
        value={edit.value}
        onChangeText={(value) => setEdit(typeEdit(edit, value))}
        multiline
        autoCapitalize="sentences"
        autoFocus
        maxLength={ABOUT_MAX_LENGTH}
        error={view.error}
        testID="about-field"
      />
      <View style={style.fieldFooter}>
        <Button
          variant="text"
          label={PROFILE_COPY.clear}
          onPress={() => setEdit(openEdit(""))}
          testID="about-clear"
        />
        <Text variant="caption" color="contentSecondary">
          {view.counter}
        </Text>
      </View>
      <Button
        label={view.buttonLabel}
        onPress={() => void save()}
        loading={saving}
        testID="about-save"
      />
      <KeyboardSpacer />
    </Sheet>
  );
}
