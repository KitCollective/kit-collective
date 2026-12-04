import type { ReactNode } from "react";
import { View } from "react-native";

type StageHostProps = {
  /** The app's own picker, while it is open. */
  picker: ReactNode | null;
  /** The add flow's one stage, from "Sortér" on. */
  stage: ReactNode | null;
  /** Shown while neither is: the picker opening, or the session being built. */
  loading: ReactNode;
};

/**
 * One tree for the whole add: the picker stays mounted under the stage until it hands over its
 * photos, and the stage stays mounted from "Sortér" to the stacks, so no beat restarts.
 */
export function StageHost({ picker, stage, loading }: StageHostProps) {
  return (
    <View style={{ flex: 1 }}>
      {picker ? <View style={stage ? { display: "none" } : { flex: 1 }}>{picker}</View> : null}
      {stage}
      {picker || stage ? null : loading}
    </View>
  );
}
