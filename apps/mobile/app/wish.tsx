import { Stack, useLocalSearchParams } from "expo-router";
import { stackScreenMotion } from "@/navigation/stack-motion";
import { useReduceMotion } from "@/theme/use-reduce-motion";
import { WishFormScreen } from "@/wishlist/wish-form-screen";
import type { WishSeedParams } from "@/wishlist/wish-seed";

/**
 * Nyt ønske / Rediger ønske. The route sits outside `(tabs)`, which is what hides the Tab bar
 * without remounting NativeTabs (docs/design-system.md → Tab bar → Hide behavior).
 */
export default function WishRoute() {
  const reduceMotion = useReduceMotion();
  const { entryId, ...seed } = useLocalSearchParams<{ entryId?: string } & WishSeedParams>();

  return (
    <>
      <Stack.Screen options={{ animation: stackScreenMotion(reduceMotion) }} />
      <WishFormScreen entryId={entryId ?? null} seed={seed} />
    </>
  );
}
