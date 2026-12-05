/**
 * The push a Collector gets when every stack of an upload-first add is read and the app has not
 * shown it: `count` jerseys are ready to hang up. Replaces "Bunkerne er klar" for that flow.
 */
export function composeJerseysReadyPush(sessionId: string, count: number) {
  return {
    title: "Dine trøjer er klar",
    body: `Hæng ${count} op`,
    data: { type: "jerseys-ready" as const, sessionId },
  };
}
