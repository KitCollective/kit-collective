/** The push a Collector gets when their photos are sorted and the app has not seen it. */
export function composeSortingDonePush(sessionId: string) {
  return {
    title: "Bunkerne er klar",
    body: "Dine fotos er sorteret. Se dem igennem.",
    data: { type: "sorting-done" as const, sessionId },
  };
}
