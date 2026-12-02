import { Stack } from "expo-router";
import { useKitTheme } from "@/kit-theme";
import { stackRouteMotion } from "@/navigation/stack-motion";

export default function InboxLayout() {
  const theme = useKitTheme();
  const reduceMotion = theme.motion.reduced;
  return (
    <Stack
      screenOptions={({ route }) => ({
        headerShown: false,
        animation: stackRouteMotion(route.name, reduceMotion),
        contentStyle: { backgroundColor: theme.color.canvas },
      })}
    />
  );
}
