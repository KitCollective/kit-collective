import type { Parsed, Setting } from "../config.js";

/**
 * The T3 client's one setting: the KitCollective project id every launch carries. It is optional so
 * Sam can start and read without it; a launch without it fails as a typed result (see client.ts).
 * The T3 address and login are not settings here: they belong to the transport, a later ticket.
 */
const t3ProjectId: Setting<string | undefined> = {
  env: "SAM_T3_PROJECT_ID",
  secret: false,
  parse: (raw): Parsed<string | undefined> => {
    if (raw === undefined) return { ok: true, value: undefined };
    return /\s/.test(raw.trim())
      ? { ok: false, rule: "expected a T3 project id without spaces" }
      : { ok: true, value: raw.trim() };
  },
};

export const t3ClientSchema = { t3ProjectId } satisfies Record<string, Setting<unknown>>;
