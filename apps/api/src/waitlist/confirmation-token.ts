import { createHash, randomBytes } from "node:crypto";

export const CONFIRMATION_TOKEN_BYTES = 32;

export const newConfirmationToken = () =>
  randomBytes(CONFIRMATION_TOKEN_BYTES).toString("base64url");

/** The only form of a token that is stored. */
export const hashConfirmationToken = (token: string) =>
  createHash("sha256").update(token).digest("hex");
