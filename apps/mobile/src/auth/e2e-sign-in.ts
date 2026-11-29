/**
 * The Device flows' way past the sign-in screens: the flow asks the local API for a code, reads it
 * from the recording mailer, and starts the app with the address and the code as launch arguments.
 * The server verifies the code as for anyone else; only the typing is skipped.
 *
 * Both locks must be open: the build set EXPO_PUBLIC_E2E_SIGN_IN (only .maestro/build-local.sh
 * does) and the app talks to an API on this machine. A shipped build has neither.
 */
export type E2eSignIn = { email: string; code: string };

const LOCAL_API = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/;

export function e2eSignInFrom({
  flag,
  apiUrl,
  read,
}: {
  flag: string | undefined;
  apiUrl: string | undefined;
  read: (key: string) => unknown;
}): E2eSignIn | null {
  if (flag !== "1" || !apiUrl || !LOCAL_API.test(apiUrl)) {
    return null;
  }
  const email = read("kitE2eEmail");
  const prefixed = read("kitE2eCode");
  // The code is prefixed so iOS keeps it a string: a bare number would lose a leading zero.
  const code = typeof prefixed === "string" ? /^code-(\d{6})$/.exec(prefixed)?.[1] : undefined;
  return typeof email === "string" && email && code ? { email, code } : null;
}
