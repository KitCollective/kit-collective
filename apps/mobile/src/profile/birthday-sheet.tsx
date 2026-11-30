import { useEffect, useState } from "react";
import { View } from "react-native";
import { updateAccount } from "@/api/identity";
import { useKitTheme } from "@/kit-theme";
import { copy } from "@/locales";
import { Button, Sheet, Text } from "@/ui";
import {
  type BirthdayPart,
  type BirthdayParts,
  birthdayColumns,
  isoFromParts,
  partsFromIso,
  withPart,
} from "./birthday";
import { WheelColumn } from "./date-wheel";
import { wheelStyle } from "./profile-style";

const PARTS: BirthdayPart[] = ["day", "month", "year"];

export function BirthdaySheet({
  visible,
  accessToken,
  current,
  onSaved,
  onDismiss,
}: {
  visible: boolean;
  accessToken: string;
  /** ISO date, or null when never set. */
  current: string | null;
  onSaved: () => void;
  onDismiss: () => void;
}) {
  const style = wheelStyle(useKitTheme());
  const today = new Date();
  const [parts, setParts] = useState<BirthdayParts>(() => partsFromIso(current, today));
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const columns = birthdayColumns(parts, today);

  // The wheel starts on the saved date each time the sheet opens.
  // biome-ignore lint/correctness/useExhaustiveDependencies: opening is the only trigger
  useEffect(() => {
    if (visible) {
      setParts(partsFromIso(current, new Date()));
      setFailed(false);
    }
  }, [visible]);

  async function save(birthday: string | null) {
    setSaving(true);
    setFailed(false);
    try {
      await updateAccount(accessToken, { birthday });
      onSaved();
    } catch {
      setFailed(true);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Sheet
      visible={visible}
      title={copy.profile.birthday.title}
      sentence={copy.profile.birthday.sentence}
      dismissLabel={copy.profile.close}
      onDismiss={onDismiss}
      testID="birthday-sheet"
    >
      <View style={style.frame}>
        <View style={style.band} pointerEvents="none" />
        {PARTS.map((part) => (
          <WheelColumn
            key={part}
            label={copy.profile.birthday[part]}
            items={columns[part]}
            value={parts[part]}
            onChange={(value) => setParts((now) => withPart(now, part, value, new Date()))}
            testID={`birthday-${part}`}
          />
        ))}
      </View>
      {failed ? (
        <Text variant="caption" color="danger" accessibilityRole="alert">
          {copy.profile.changeFailed}
        </Text>
      ) : null}
      <Button
        label={failed ? copy.profile.retry : copy.profile.save}
        onPress={() => void save(isoFromParts(parts))}
        loading={saving}
        testID="birthday-save"
      />
      {current ? (
        <Button
          variant="text"
          label={copy.profile.birthday.remove}
          onPress={() => void save(null)}
          disabled={saving}
          testID="birthday-remove"
        />
      ) : null}
    </Sheet>
  );
}
