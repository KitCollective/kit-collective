/** What fetch says when no answer came back at all, on iOS, Android and web. */
const NO_ANSWER =
  /network request failed|fetch failed|could not connect|internet connection|connection was lost|failed to fetch/i;

/** True only for a request that never reached the API. A refusal or a slow answer is not this. */
export function isNetworkFailure(error: unknown): boolean {
  return error instanceof Error && !("status" in error) && NO_ANSWER.test(error.message);
}

/** The screen shown when Vision could not be reached (board Tilføj · Offline · fotos gemt). */
export function offlinePhotosCopy(photoCount: number) {
  return {
    title: photoCount === 1 ? "1 foto er gemt" : `${photoCount} fotos er gemt`,
    body: "Du er offline. Fotos bliver på telefonen, og Vision kan læse dem, når du er på nettet igen.",
    retry: "Prøv Vision igen",
    manual: "Udfyld selv",
  };
}
