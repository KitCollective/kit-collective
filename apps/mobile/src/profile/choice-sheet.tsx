import { View } from "react-native";
import { Sheet } from "@/ui";
import { ChoiceRow } from "./choice-row";
import { PROFILE_COPY } from "./profile-copy";

/** A sheet with one choice to make; picking closes it. */
export function ChoiceSheet<T extends string>({
  visible,
  title,
  options,
  value,
  onChoose,
  onDismiss,
  testID,
}: {
  visible: boolean;
  title: string;
  options: readonly { value: T; label: string }[];
  value: string | null;
  onChoose: (value: T) => void;
  onDismiss: () => void;
  testID?: string;
}) {
  return (
    <Sheet
      visible={visible}
      title={title}
      dismissLabel={PROFILE_COPY.close}
      onDismiss={onDismiss}
      testID={testID}
    >
      <View accessibilityRole="radiogroup">
        {options.map((option) => (
          <ChoiceRow
            key={option.value}
            inset={false}
            title={option.label}
            selected={option.value === value}
            onPress={() => {
              onChoose(option.value);
              onDismiss();
            }}
          />
        ))}
      </View>
    </Sheet>
  );
}
