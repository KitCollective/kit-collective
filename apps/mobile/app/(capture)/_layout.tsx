import { Stack } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Toast from "react-native-toast-message";
import { toastConfig } from "@/components/toast-config";
import { useKitTheme } from "@/kit-theme";
import { stackScreenMotion } from "@/navigation/stack-motion";

export default function CaptureFlowLayout() {
  const theme = useKitTheme();
  const reduceMotion = theme.motion.reduced;
  const insets = useSafeAreaInsets();

  return (
    <>
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: theme.color.canvas },
          headerTintColor: theme.color.contentPrimary,
        }}
      >
        <Stack.Screen
          name="capture"
          options={{ headerShown: false, animation: reduceMotion ? "none" : "fade" }}
        />
        <Stack.Screen
          name="loading"
          options={{ headerShown: false, animation: reduceMotion ? "none" : "fade" }}
        />
        <Stack.Screen
          name="stage"
          options={{ headerShown: false, animation: reduceMotion ? "none" : "fade" }}
        />
        <Stack.Screen
          name="overview"
          options={{ headerShown: false, animation: stackScreenMotion(reduceMotion) }}
        />
        <Stack.Screen
          name="check"
          options={{ headerShown: false, animation: stackScreenMotion(reduceMotion) }}
        />
        <Stack.Screen
          name="piles"
          options={{ headerShown: false, animation: stackScreenMotion(reduceMotion) }}
        />
        <Stack.Screen
          name="unassigned"
          options={{ headerShown: false, animation: stackScreenMotion(reduceMotion) }}
        />
        <Stack.Screen
          name="confirm"
          options={{ headerShown: false, animation: stackScreenMotion(reduceMotion) }}
        />
        <Stack.Screen
          name="confirm-data"
          options={{ headerShown: false, animation: stackScreenMotion(reduceMotion) }}
        />
        <Stack.Screen
          name="confirm-details"
          options={{ headerShown: false, animation: stackScreenMotion(reduceMotion) }}
        />
      </Stack>
      {/*
        The (capture) group is a fullScreenModal — a separate native surface the root
        <Toast> can't cover. Mounting a host here lets react-native-toast-message's
        ref-priority stack route save-failure toasts to this (topmost) surface. The
        bottomOffset clears the confirm Gem dock. docs/design-system.md → Toast.
      */}
      <Toast config={toastConfig} position="bottom" bottomOffset={insets.bottom + 112} />
    </>
  );
}
