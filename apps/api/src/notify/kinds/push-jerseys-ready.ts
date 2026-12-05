/**
 * The push a Collector gets when every stack of an upload-first add is read and the app has not
 * shown it. Replaces "Bunkerne er klar" for that flow. It names no number: the server knows which
 * stacks are read, not which jerseys can be saved (size and condition live on the phone), so a
 * number here would not match "Hæng N trøjer op" on the stage (Nicklas, 2026-12-05).
 */
export function composeJerseysReadyPush(sessionId: string) {
  return {
    title: "Dine trøjer er klar",
    body: "Hæng dem op",
    data: { type: "jerseys-ready" as const, sessionId },
  };
}
