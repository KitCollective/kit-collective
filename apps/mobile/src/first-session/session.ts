export type FirstSessionPlace =
  | "welcome"
  | "demo"
  | "chooser"
  | "analysing"
  | "vision-failed"
  | "door"
  | "code"
  | "cookies"
  | "jersey-details"
  | "collection"
  | "tab-shell";

/**
 * How the collector moved on from the Kom i gang sheet: `social` is a provider sign-in, `email`
 * asks for a code, and `code` is the correct six-digit code. `social` and `code` open a session.
 */
export type IdentitySubmitMethod = "social" | "email" | "code";

export type FirstSessionIdentitySession = {
  emailVerified: boolean;
};

/** The bundled example jerseys on the welcome screen's rail. */
export type DemoExampleId = "example-1" | "example-2" | "example-3" | "example-4" | "example-5";

/** The screen a door sheet sits on top of. */
export type DoorOver = "welcome" | "demo" | "analysing" | "vision-failed";

export type FirstSessionState = {
  place: FirstSessionPlace;
  doorOver: DoorOver | null;
  hasDraft: boolean;
  captureSessionId: string | null;
  demoExampleId: DemoExampleId | null;
  identitySession: FirstSessionIdentitySession | null;
  showsTabBar: boolean;
  skippedJerseyDetails: boolean;
  /** True once an example was shown: only then does Samling say the example was not saved. */
  sawDemo: boolean;
  jerseysSavedInSession: number;
  resultCollection: boolean;
};

export type FirstSessionEvent =
  | { type: "openDoor" }
  | { type: "closeDoor" }
  | { type: "backFromCode" }
  | { type: "startDemo"; exampleId: DemoExampleId }
  | { type: "demoTryAnother" }
  | { type: "submitIdentity"; method: IdentitySubmitMethod; askCookies?: boolean }
  | { type: "cookiesDone" }
  | { type: "saveJersey" }
  | { type: "recordDumpSave" }
  | { type: "startAdd" }
  | { type: "cancelChooser" }
  | { type: "tryAnotherPhoto" }
  | { type: "photosPicked"; sessionId: string }
  | { type: "visionComplete" }
  | { type: "visionFailed" }
  | { type: "fillSelf" }
  | { type: "openDoorFromAnalysing" };

type DoorFields = Pick<FirstSessionState, "doorOver">;

const DOOR_CLOSED: DoorFields = {
  doorOver: null,
};

function showsTabBarFor(place: FirstSessionPlace): boolean {
  return place === "collection" || place === "tab-shell";
}

export function createFirstSession(input: {
  signedIn: boolean;
  hasDraft?: boolean;
  captureSessionId?: string | null;
}): FirstSessionState {
  const place: FirstSessionPlace = input.signedIn ? "tab-shell" : "welcome";
  return {
    ...DOOR_CLOSED,
    place,
    hasDraft: input.hasDraft ?? false,
    captureSessionId: input.captureSessionId ?? null,
    demoExampleId: null,
    identitySession: null,
    showsTabBar: showsTabBarFor(place),
    skippedJerseyDetails: false,
    sawDemo: false,
    jerseysSavedInSession: 0,
    resultCollection: false,
  };
}

export type FirstSessionBackdrop = DoorOver;

/** The single full-screen surface behind any sheet, or null when a sheet owns the screen. */
export function firstSessionBackdrop(state: FirstSessionState): FirstSessionBackdrop | null {
  if (state.place === "door") {
    return state.doorOver ?? "welcome";
  }
  if (
    state.place === "welcome" ||
    state.place === "demo" ||
    state.place === "analysing" ||
    state.place === "vision-failed"
  ) {
    return state.place;
  }
  // The source sheet and the cookie sheet are sheets over the welcome screen.
  if (state.place === "chooser" || state.place === "cookies") {
    return "welcome";
  }
  return null;
}

function doorOverFor(state: FirstSessionState): DoorOver {
  if (state.place === "door" || state.place === "code") {
    return state.doorOver ?? "welcome";
  }
  if (state.place === "demo" || state.place === "analysing" || state.place === "vision-failed") {
    return state.place;
  }
  return "welcome";
}

function openDoorFromAnalysing(state: FirstSessionState): FirstSessionState {
  return { ...state, place: "door", doorOver: "analysing" };
}

/**
 * A provider sign-in or a correct code lands on jersey details when a draft exists, otherwise on
 * Samling. An e-mail goes to the code step first and keeps the screen the sheet sat on.
 */
function submitIdentity(
  state: FirstSessionState,
  event: Extract<FirstSessionEvent, { type: "submitIdentity" }>,
): FirstSessionState {
  if (event.method === "email") {
    return { ...state, place: "code", doorOver: doorOverFor(state) };
  }

  const signedIn: FirstSessionState = {
    ...state,
    ...DOOR_CLOSED,
    demoExampleId: null,
    identitySession: { emailVerified: true },
  };

  if (event.askCookies) {
    return { ...signedIn, place: "cookies" };
  }
  return arrive(signedIn);
}

/** Where a signed-in collector lands: jersey details for a draft, otherwise Samling. */
function arrive(state: FirstSessionState): FirstSessionState {
  if (state.hasDraft) {
    return { ...state, place: "jersey-details", skippedJerseyDetails: false };
  }
  return { ...state, place: "collection", skippedJerseyDetails: true };
}

function nextPlace(state: FirstSessionState, event: FirstSessionEvent): FirstSessionState {
  switch (event.type) {
    case "startDemo":
      return {
        ...state,
        ...DOOR_CLOSED,
        place: "demo",
        demoExampleId: event.exampleId,
        sawDemo: true,
      };
    case "demoTryAnother":
      return { ...state, ...DOOR_CLOSED, place: "welcome", demoExampleId: null };
    case "startAdd":
      return { ...state, place: "chooser" };
    case "cancelChooser":
      return { ...state, place: "welcome" };
    case "photosPicked":
      return {
        ...state,
        place: "analysing",
        hasDraft: true,
        captureSessionId: event.sessionId,
      };
    case "tryAnotherPhoto":
      return { ...state, place: "chooser", hasDraft: false, captureSessionId: null };
    case "visionComplete":
      // A late answer never moves a collector who has already left analysing or opened the door.
      return state.place === "analysing" ? openDoorFromAnalysing(state) : state;
    case "visionFailed":
      // Vision could not read the jersey: say so and keep the photo. No door yet.
      return state.place === "analysing" ? { ...state, place: "vision-failed" } : state;
    case "fillSelf":
      if (state.place === "vision-failed") {
        return { ...state, place: "door", doorOver: "vision-failed" };
      }
      return openDoorFromAnalysing(state);
    case "openDoorFromAnalysing":
      return openDoorFromAnalysing(state);
    case "openDoor":
      return { ...state, place: "door", doorOver: doorOverFor(state) };
    case "backFromCode":
      return state.place === "code" ? { ...state, place: "door" } : state;
    case "closeDoor":
      return { ...state, ...DOOR_CLOSED, place: state.doorOver ?? "welcome" };
    case "submitIdentity":
      return submitIdentity(state, event);
    case "cookiesDone":
      return state.place === "cookies" ? arrive(state) : state;
    case "recordDumpSave":
      return { ...state, jerseysSavedInSession: state.jerseysSavedInSession + 1 };
    case "saveJersey":
      return {
        ...state,
        place: "collection",
        hasDraft: false,
        jerseysSavedInSession: state.jerseysSavedInSession + 1,
        resultCollection: true,
      };
    default: {
      const _exhaustive: never = event;
      return _exhaustive;
    }
  }
}

/** Where the host sends the collector once the first session ends. */
export function collectionHref(state: FirstSessionState): string {
  if (state.resultCollection) {
    return `/(tabs)/collection?firstSessionResult=1&firstSessionSaved=${state.jerseysSavedInSession}`;
  }
  if (state.skippedJerseyDetails && state.sawDemo) {
    return "/(tabs)/collection?firstSessionArrival=1";
  }
  return "/(tabs)/collection";
}

export function reduceFirstSession(
  state: FirstSessionState,
  event: FirstSessionEvent,
): FirstSessionState {
  const next = nextPlace(state, event);
  const showsTabBar = showsTabBarFor(next.place);
  return next.showsTabBar === showsTabBar ? next : { ...next, showsTabBar };
}
