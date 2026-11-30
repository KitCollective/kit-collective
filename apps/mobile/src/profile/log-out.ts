export type LogOutScope = "here" | "everywhere";

export type LogOutActions = {
  endSession: () => Promise<unknown>;
  endAllSessions: () => Promise<unknown>;
  forgetLocalSession: () => Promise<unknown>;
};

/**
 * This device always signs out, even offline. Every device only signs out when the server revoked
 * them: otherwise the Collector would believe a lost phone was signed out when it was not.
 */
export async function logOut(
  scope: LogOutScope,
  actions: LogOutActions,
): Promise<"signed-out" | "failed"> {
  if (scope === "everywhere") {
    try {
      await actions.endAllSessions();
    } catch {
      return "failed";
    }
  } else {
    await actions.endSession().catch(() => undefined);
  }
  await actions.forgetLocalSession();
  return "signed-out";
}
