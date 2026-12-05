import {
  canonicalRequestString,
  SIGNATURE_HEADER,
  TIMESTAMP_HEADER,
  verifySignature,
} from "@kit/ingest-core";
import {
  type CanActivate,
  type ExecutionContext,
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from "@nestjs/common";
import type { FastifyRequest } from "fastify";

type RawRequest = FastifyRequest & { rawBody?: Buffer | string };

function headerValue(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/** The byte-exact body the client signed. main.ts turns rawBody on; otherwise the JSON form is used. */
export function signedBody(request: RawRequest): string {
  if (request.rawBody !== undefined) {
    return typeof request.rawBody === "string" ? request.rawBody : request.rawBody.toString("utf8");
  }
  if (request.body === undefined || request.body === null) {
    return "";
  }
  return typeof request.body === "string" ? request.body : JSON.stringify(request.body);
}

/**
 * Machine-to-machine access to /v1/ingest: HMAC-SHA256 over
 * "<timestamp>.<METHOD>.<path with query>.<body>" in X-KC-Signature ("v1=<hex>") and X-KC-Timestamp
 * (unix seconds, ±300 s). The secret comes from INGEST_HMAC_SECRET; without it the API is closed.
 */
@Injectable()
export class IngestHmacGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const secret = process.env.INGEST_HMAC_SECRET?.trim();
    if (!secret) {
      throw new ServiceUnavailableException("Ingest API is not configured");
    }
    const request = context.switchToHttp().getRequest<RawRequest>();
    const timestamp = headerValue(request.headers[TIMESTAMP_HEADER]);
    const payload = canonicalRequestString({
      timestamp: timestamp ?? "",
      method: request.method,
      pathWithQuery: request.url,
      body: signedBody(request),
    });
    const check = verifySignature({
      secret,
      payload,
      timestamp,
      signature: headerValue(request.headers[SIGNATURE_HEADER]),
    });
    if (!check.ok) {
      throw new UnauthorizedException(`Invalid ingest signature (${check.reason})`);
    }
    return true;
  }
}
