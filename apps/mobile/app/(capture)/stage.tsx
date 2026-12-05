import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { StageScreen } from "@/capture/stage-screen";

/**
 * The add flow's stage for a session the Collector left: the push "Dine trøjer er klar" opens it
 * at its rows (beat 4), with the jerseys the server has read.
 */
export default function CaptureStageRoute() {
  const params = useLocalSearchParams<{ sessionId?: string; opensAt?: string }>();
  const [sessionId] = useState(() => params.sessionId ?? null);
  return <StageScreen thumbs={[]} exported={null} sessionId={sessionId} opensAt="rows" />;
}
