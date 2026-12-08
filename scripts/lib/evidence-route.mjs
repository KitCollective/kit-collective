/**
 * Where screen evidence is posted (harness-v2/43). Publishing outward cannot be taken back, so
 * the only way to the public pull request is the website surface, spelled exactly, with the
 * caller saying outright that the evidence holds no real people's data. Everything else, an
 * unknown or misspelt surface, a missing answer, goes to the private issue.
 */

export const ROUTES = Object.freeze({ publicPr: "public-pr", privateIssue: "private-issue" });

/**
 * @param {{ surface?: unknown, holdsRealPeopleData?: unknown } | null | undefined} input
 * @returns {"public-pr" | "private-issue"}
 */
export function routeEvidence(input) {
  if (input?.surface === "web" && input.holdsRealPeopleData === false) {
    return ROUTES.publicPr;
  }
  return ROUTES.privateIssue;
}
