import { Ionicons } from "@expo/vector-icons";
import { Pressable, View } from "react-native";
import type { ToastConfig, ToastConfigParams } from "react-native-toast-message";
import { useKitTheme } from "@/kit-theme";
import { copy } from "@/locales";
import { Toast as KitToast, Text } from "@/ui";

/**
 * Custom props threaded through `Toast.show({ props })` for the danger toast.
 * `onRetry` powers the **Prøv igen** action.
 */
export type DangerToastProps = {
  onRetry?: () => void;
};

/**
 * Danger toast body. We adopted `react-native-toast-message` (standard library) for
 * runtime reliability in Expo Go — see docs/design-system.md → Toast. The chrome still
 * borrows the app's danger/surface/content Banner tokens so it reads as ours, rather
 * than the library's stock look.
 */
function DangerToast({ text1, props, hide }: ToastConfigParams<DangerToastProps>) {
  const theme = useKitTheme();
  const onRetry = props?.onRetry;

  return (
    <View
      accessibilityRole="alert"
      style={[
        {
          flexDirection: "row",
          alignItems: "center",
          gap: theme.space.sm,
          width: "90%",
          borderWidth: 1,
          borderRadius: theme.radius.md,
          padding: theme.space.lg,
          backgroundColor: theme.color.fillSecondary,
          borderColor: theme.color.danger,
        },
        theme.elevation.float,
      ]}
    >
      <Ionicons
        name="alert-circle"
        size={20}
        color={theme.color.danger}
        importantForAccessibility="no-hide-descendants"
      />
      <View style={{ flex: 1 }}>
        <Text variant="body" numberOfLines={2}>
          {text1 ?? ""}
        </Text>
      </View>
      {onRetry ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={copy.ui.toast.retry}
          hitSlop={theme.space.sm}
          onPress={() => {
            onRetry();
            hide();
          }}
          style={({ pressed }) => [
            { paddingHorizontal: theme.space.sm, paddingVertical: theme.space.xs },
            pressed && { opacity: 0.6 },
          ]}
        >
          <Text variant="label" color="danger">
            {copy.ui.toast.retry}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/** Toast layouts for custom types. Mount on the root `<Toast config={toastConfig} />`. */
export const toastConfig: ToastConfig = {
  error: (params) => <DangerToast {...params} />,
  // Trøjerummet places show these two; `error` above stays for places not moved yet.
  kitNeutral: ({ text1 }) => <KitToast message={text1 ?? ""} />,
  kitError: ({ text1 }) => <KitToast variant="error" message={text1 ?? ""} />,
};
