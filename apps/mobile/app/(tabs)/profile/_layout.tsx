import { Stack } from "expo-router";
import { stackScreenMotion } from "@/navigation/stack-motion";
import { useReduceMotion } from "@/theme/use-reduce-motion";
import { useTheme } from "@/theme/use-theme";

export default function ProfileLayout() {
  const theme = useTheme();
  const reduceMotion = useReduceMotion();

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        animation: stackScreenMotion(reduceMotion),
        contentStyle: { backgroundColor: theme.canvas },
      }}
    >
      <Stack.Screen name="index" options={{ animation: "none" }} />
      <Stack.Screen name="edit" />
      <Stack.Screen name="se-som-andre" />
      <Stack.Screen name="min-lokation" />
      <Stack.Screen name="favoritter" />
      <Stack.Screen name="indstillinger" />
      <Stack.Screen name="skift-email" />
      <Stack.Screen name="notifications" />
      <Stack.Screen name="blocked" />
      <Stack.Screen name="plus" />
      <Stack.Screen name="privatlivsindstillinger" />
      <Stack.Screen name="data-consent" />
      <Stack.Screen name="my-data" />
      <Stack.Screen name="export-collection" />
      <Stack.Screen name="help" />
      <Stack.Screen name="about" />
    </Stack>
  );
}
