import { Pressable as NativePressable, View } from "react-native";
import { performHaptic, useKitTheme } from "@/kit-theme";
import { Text } from "@/ui";
import { paywallPlanStyle } from "./paywall-plan-style";
import type { PaywallPlan } from "./paywall-view-model";

export function PaywallPlanRow({ plan, onSelect }: { plan: PaywallPlan; onSelect: () => void }) {
  const theme = useKitTheme();
  const style = paywallPlanStyle(theme, { selected: plan.selected, disabled: plan.disabled });

  return (
    <NativePressable
      testID={`paywall-plan-${plan.id}`}
      accessibilityRole="radio"
      accessibilityLabel={plan.accessibilityLabel}
      accessibilityState={{ selected: plan.selected, disabled: plan.disabled }}
      disabled={plan.disabled}
      onPress={() => {
        if (!plan.selected) performHaptic(theme, "step");
        onSelect();
      }}
      style={style.row}
    >
      <View style={style.radio} />
      <View style={style.text}>
        <View style={style.title}>
          <Text variant="heading" color={style.textColor}>
            {plan.label}
          </Text>
          {plan.badge ? (
            <View style={style.badge}>
              <Text variant="caption" color="contentInverse">
                {plan.badge}
              </Text>
            </View>
          ) : null}
        </View>
        {plan.caption ? (
          <Text variant="caption" color={style.quietColor}>
            {plan.caption}
          </Text>
        ) : null}
      </View>
      {plan.price ? (
        <View style={style.price}>
          <Text variant="seasonSm" color={style.textColor}>
            {plan.price.amount}
          </Text>
          <Text variant="caption" color={style.quietColor}>
            {plan.price.unit}
          </Text>
        </View>
      ) : null}
    </NativePressable>
  );
}
