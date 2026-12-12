import type { PullRequest } from "../../src/cards/index.js";

/** Opaque ids as a caller makes them: random, lower case letters and digits. */
export const ID_A = "q7m2x9k4w8z1r5t3y6p0b2c8";
export const ID_B = "h3j6n1v8c5d2f9g4s7a0e3l6";
export const ID_C = "w5t8r1y4u7i0o3p6a9s2d5f8";

export const REPO = "KitCollective/kit-collective";
export const THREAD_URL = "https://example.slack.com/archives/C0123456789/p1765443600000100";

export const renamePr: PullRequest = {
  repo: REPO,
  number: 4711,
  title: "Rename the catalog label",
};
export const fixPr: PullRequest = { repo: REPO, number: 4802, title: "Fix the scan retry" };
