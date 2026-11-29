import type { IdentityMe, IdentitySession } from "@kit/api-contract";
import { isRejectedSessionError } from "@/auth/identity-auth-error";

export type RestoredSession =
  | { status: "signed-in"; session: IdentitySession; user: IdentityMe }
  | { status: "signed-out" }
  | { status: "unreachable" };

export type RestoreSessionSources = {
  /** The stored session, or one asked for at launch; `null` when there is neither. */
  readSession: () => Promise<IdentitySession | null>;
  fetchUser: (accessToken: string) => Promise<IdentityMe>;
  deleteSession: () => Promise<void>;
};

/**
 * Asks the API who the stored session belongs to. Only the API rejecting the session deletes it:
 * when the API is unreachable or failing, it stays for the next try.
 */
export async function restoreSession({
  readSession,
  fetchUser,
  deleteSession,
}: RestoreSessionSources): Promise<RestoredSession> {
  const session = await readSession();
  if (!session) {
    return { status: "signed-out" };
  }

  try {
    const user = await fetchUser(session.accessToken);
    return { status: "signed-in", session, user };
  } catch (error) {
    if (!isRejectedSessionError(error)) {
      return { status: "unreachable" };
    }
    await deleteSession();
    return { status: "signed-out" };
  }
}
