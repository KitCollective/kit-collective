import { Stack } from "expo-router";
import { useKitTheme } from "@/kit-theme";
import { stackScreenMotion } from "@/navigation/stack-motion";

export default function CollectionStackLayout() {
  const theme = useKitTheme();
  const reduceMotion = theme.motion.reduced;

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        animation: stackScreenMotion(reduceMotion),
        contentStyle: { backgroundColor: theme.color.canvas },
      }}
    >
      <Stack.Screen name="index" options={{ animation: "none" }} />
      <Stack.Screen name="[jerseyId]" />
    </Stack>
  );
}
