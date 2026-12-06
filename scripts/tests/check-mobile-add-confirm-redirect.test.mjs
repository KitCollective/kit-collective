import "./offline-github.mjs";
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { checkMobileAddConfirmRedirect } from "../check-mobile-add-confirm-redirect.mjs";

const compliantConfirm = `
const { state, isSessionResolved, mutate } = usePersistedCaptureSession(sessionId);
useConfirmExit(sessionId, state, isSessionResolved);
`;

const compliantConfirmExit = `
const exitedRef = useRef(false);
useEffect(() => {
  if (shouldConfirmRedirectAway(sessionId, state, isSessionResolved)) {
    exitToCollection();
  }
}, [exitToCollection, sessionId, state, isSessionResolved]);
`;

const compliantHook = `
const [isSessionResolved, setIsSessionResolved] = useState(() => sessionId !== undefined);
return loadPersistedCaptureSession(sessionId);
`;

const compliantRedirectHelper = `
export function shouldConfirmRedirectAway(sessionId, state, isSessionResolved) {
  if (!isSessionResolved) return false;
  return !sessionId || !state;
}
`;

const compliantRedirectTest = `
it("does not redirect before the session lookup has resolved", () => {});
`;

describe("checkMobileAddConfirmRedirect", () => {
  it("passes compliant confirm redirect wiring", () => {
    assert.deepEqual(
      checkMobileAddConfirmRedirect({
        confirmSource: compliantConfirm,
        confirmExitSource: compliantConfirmExit,
        hookSource: compliantHook,
        redirectHelperSource: compliantRedirectHelper,
        redirectTestSource: compliantRedirectTest,
      }),
      [],
    );
  });

  it("fails when confirm redirects on !state without isSessionResolved", () => {
    const violations = checkMobileAddConfirmRedirect({
      confirmSource: `
        useEffect(() => {
          if (!sessionId || !state) {
            router.replace("/(tabs)/add");
          }
        }, [router, sessionId, state]);
      `,
      confirmExitSource: "",
      hookSource: compliantHook,
      redirectHelperSource: compliantRedirectHelper,
      redirectTestSource: compliantRedirectTest,
    });

    assert.ok(violations.some((line) => line.includes("shouldConfirmRedirectAway")));
    assert.ok(violations.some((line) => line.includes("isSessionResolved")));
  });

  it("fails when the hook omits isSessionResolved", () => {
    const violations = checkMobileAddConfirmRedirect({
      confirmSource: compliantConfirm,
      confirmExitSource: compliantConfirmExit,
      hookSource: "return { state, mutate };",
      redirectHelperSource: compliantRedirectHelper,
      redirectTestSource: compliantRedirectTest,
    });

    assert.ok(violations.some((line) => line.includes("isSessionResolved")));
  });
});
