/**
 * Sam's logger: one JSON line per entry, written to an injected sink. Every string in an entry,
 * an error's message, stack and causes included, has each registered secret replaced before it is
 * written, so a secret value never reaches a log line.
 */
import type { Clock } from "./clock.js";

export type LogValue =
  | string
  | number
  | boolean
  | null
  | undefined
  | readonly LogValue[]
  | { readonly [key: string]: LogValue };

export type LogFields = { readonly [key: string]: LogValue };

export interface Logger {
  info(msg: string, fields?: LogFields): void;
  error(msg: string, error?: unknown, fields?: LogFields): void;
  /** The text with every registered secret replaced, for text that leaves Sam another way. */
  redact(text: string): string;
}

const REDACTED = "[redacted]";

function describeError(error: unknown): LogValue {
  if (!(error instanceof Error)) return String(error);
  return {
    name: error.name,
    message: error.message,
    stack: error.stack,
    ...(error.cause === undefined ? {} : { cause: describeError(error.cause) }),
  };
}

export function createLogger(options: {
  sink: (line: string) => void;
  secrets: readonly string[];
  clock: Clock;
}): Logger {
  // Longest first, so a secret that contains another is replaced whole.
  const secrets = options.secrets
    .filter((secret) => secret !== "")
    .sort((a, b) => b.length - a.length);
  const redact = (text: string): string =>
    secrets.reduce((result, secret) => result.replaceAll(secret, REDACTED), text);

  const write = (entry: LogFields): void => {
    options.sink(
      JSON.stringify(
        { time: options.clock.now().toISOString(), ...entry },
        (_key, value: unknown) => (typeof value === "string" ? redact(value) : value),
      ),
    );
  };

  return {
    info: (msg, fields) => write({ level: "info", msg, ...fields }),
    error: (msg, error, fields) =>
      write({
        level: "error",
        msg,
        ...fields,
        ...(error === undefined ? {} : { error: describeError(error) }),
      }),
    redact,
  };
}
