import {
  canonicalRequestString,
  SIGNATURE_HEADER,
  TIMESTAMP_HEADER,
  verifySignature,
} from "@kit/ingest";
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

/** Den byte-præcise krop, klienten signerede. main.ts slår rawBody til; ellers bruges JSON-formen. */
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
 * Maskine-til-maskine-adgang til /v1/ingest: HMAC-SHA256 over
 * "<timestamp>.<METHOD>.<sti med query>.<krop>" i X-KC-Signature ("v1=<hex>") og X-KC-Timestamp
 * (unix-sekunder, ±300 s). Hemmeligheden kommer fra INGEST_HMAC_SECRET; uden den er API'et lukket.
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
