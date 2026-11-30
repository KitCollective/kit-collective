const RETRY_EVERY_MS = 15_000;

/**
 * Errors the API answered: its own failure status, or a body that does not parse. Matched by
 * name, so this module needs no import of the API client.
 */
const ANSWERED = new Set(["CollectionFetchError", "ZodError"]);

/** True when the request got no answer at all: no connection, not a failing API. */
export function isUnreachable(error: unknown): boolean {
  return !(error instanceof Error && ANSWERED.has(error.name));
}

type AppStateSource = {
  addEventListener: (type: "change", listener: (state: string) => void) => { remove: () => void };
};

/**
 * The app has no network listener, so while the banner is up it asks again: on a timer and when
 * it returns to the front. Returns the stop.
 */
export function retryWhileOffline(reload: () => void, appState: AppStateSource): () => void {
  const timer = setInterval(reload, RETRY_EVERY_MS);
  const subscription = appState.addEventListener("change", (state) => {
    if (state === "active") {
      reload();
    }
  });
  return () => {
    clearInterval(timer);
    subscription.remove();
  };
}
