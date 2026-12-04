import { identityAccountSuspendedErrorSchema } from "@kit/api-contract";
import { HttpException, HttpStatus } from "@nestjs/common";

const MESSAGE = "This account is suspended. Write to KitCollective support.";

/**
 * A Suspended User (ADR-0074) is refused with a stable code. 403 when they try to sign in; 401 when
 * a session that slipped through is used, so the app signs them out.
 */
export function throwAccountSuspended(
  status: HttpStatus.FORBIDDEN | HttpStatus.UNAUTHORIZED,
): never {
  throw new HttpException(
    {
      statusCode: status,
      ...identityAccountSuspendedErrorSchema.parse({ code: "ACCOUNT_SUSPENDED", message: MESSAGE }),
    },
    status,
  );
}
