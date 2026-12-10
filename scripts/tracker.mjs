#!/usr/bin/env node
/**
 * The one way to read and move a ticket in the private Issues (repo-boundary/04, ADR-0091).
 * A ticket is a GitHub Issue in the repository `factory.config.json` names under `private`; its
 * status is the Status field of the organization Project `tracker.githubProject`. Everything goes
 * through `gh`, which is why tests replace it with a fake first on PATH.
 *
 * Usage:
 *   node scripts/tracker.mjs list                       Ready tickets whose blockers are all closed
 *   node scripts/tracker.mjs read <issue>               title, status, milestone, blockers, body
 *   node scripts/tracker.mjs status <issue> <status>    move it in the Project; Done also closes it
 *   node scripts/tracker.mjs note <issue> [-m <text>]   add a comment (text from stdin without -m)
 *
 * <status> is a Project status, case-insensitive, spaces or hyphens (`in-progress`). Exit: 0 done,
 * 1 not done (reason on stderr), 2 usage. Who may move a ticket from Draft to Ready is not checked
 * here: GitHub cannot enforce it today (private decision record 2026-12-05).
 */
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const USAGE = [
  "Usage: node scripts/tracker.mjs list",
  "       node scripts/tracker.mjs read <issue>",
  "       node scripts/tracker.mjs status <issue> <status>",
  "       node scripts/tracker.mjs note <issue> [-m <text>]",
].join("\n");

class Refused extends Error {}

function target() {
  const root = join(dirname(fileURLToPath(import.meta.url)), "..");
  const config = JSON.parse(readFileSync(join(root, "factory.config.json"), "utf8"));
  const [owner, repo] = config.private.repo.split("/");
  return { owner, repo, project: config.tracker.githubProject };
}

function gh(args, input) {
  const result = spawnSync("gh", args, { encoding: "utf8", input });
  if (result.error || result.status !== 0) {
    throw new Refused(`gh ${args[0]} failed: ${(result.error?.message ?? result.stderr).trim()}`);
  }
  return result.stdout;
}

/** One GraphQL call; the operation name in `query` is what tests tell calls apart by. */
function graphql(query, variables = {}) {
  const args = ["api", "graphql", "-f", `query=${query}`];
  for (const [key, value] of Object.entries(variables)) {
    // -F turns a numeric-looking string (a cursor, an option id) into an integer; only numbers get it.
    if (value !== undefined) args.push(typeof value === "number" ? "-F" : "-f", `${key}=${value}`);
  }
  return JSON.parse(gh(args)).data;
}

const STATUS_VALUE =
  'status: fieldValueByName(name: "Status") { ... on ProjectV2ItemFieldSingleSelectValue { name } }';
const BLOCKERS = "blockedBy(first: 50) { nodes { number state } }";

function projectItems({ owner, project }) {
  const items = [];
  let after;
  do {
    const query = `query TrackerItems($owner: String!, $number: Int!, $after: String) {
      organization(login: $owner) { projectV2(number: $number) { items(first: 100, after: $after) {
        pageInfo { hasNextPage endCursor }
        nodes { ${STATUS_VALUE} content { ... on Issue { number title state ${BLOCKERS} } } }
      } } }
    }`;
    const { items: page } = graphqlProject(query, { owner, number: project, after });
    items.push(...page.nodes);
    after = page.pageInfo.hasNextPage ? page.pageInfo.endCursor : undefined;
  } while (after);
  return items.filter((it) => it.content?.number);
}

function graphqlProject(query, variables) {
  const project = graphql(query, variables).organization.projectV2;
  if (!project) throw new Refused("the Project was not found");
  return project;
}

function list(t) {
  const lines = projectItems(t)
    .filter(
      ({ status, content }) =>
        status?.name === "Ready" &&
        content.state === "OPEN" &&
        content.blockedBy.nodes.every((b) => b.state === "CLOSED"),
    )
    .map(({ content }) => `#${content.number} ${content.title}`);
  if (lines.length) console.log(lines.join("\n"));
}

function fetchIssue({ owner, repo }, number) {
  const query = `query TrackerIssue($owner: String!, $repo: String!, $number: Int!) {
    repository(owner: $owner, name: $repo) { issue(number: $number) {
      id number title body state milestone { title } ${BLOCKERS}
      projectItems(first: 20) { nodes { id project { number } ${STATUS_VALUE} } }
    } }
  }`;
  const issue = graphql(query, { owner, repo, number }).repository?.issue;
  if (!issue) throw new Refused(`issue #${number} not found`);
  return issue;
}

function read(t, number) {
  const issue = fetchIssue(t, number);
  const item = issue.projectItems.nodes.find((it) => it.project.number === t.project);
  const blockers = issue.blockedBy.nodes.map((b) => `#${b.number} (${b.state.toLowerCase()})`);
  console.log(
    [
      `#${issue.number} ${issue.title}`,
      `Status: ${item?.status?.name ?? "none"}`,
      `Milestone: ${issue.milestone?.title ?? "none"}`,
      `Blocked by: ${blockers.join(", ") || "none"}`,
      "",
      issue.body,
    ].join("\n"),
  );
}

const normal = (name) => name.toLowerCase().replace(/[\s-]+/g, " ");

function setStatus(t, number, wanted) {
  const project = graphqlProject(
    `query TrackerProject($owner: String!, $number: Int!) {
      organization(login: $owner) { projectV2(number: $number) {
        id field(name: "Status") { ... on ProjectV2SingleSelectField { id options { id name } } }
      } }
    }`,
    { owner: t.owner, number: t.project },
  );
  const option = project.field.options.find((o) => normal(o.name) === normal(wanted));
  if (!option) {
    throw new Refused(
      `unknown status "${wanted}"; the Project holds: ${project.field.options.map((o) => o.name).join(", ")}`,
    );
  }
  const issue = fetchIssue(t, number);
  let itemId = issue.projectItems.nodes.find((it) => it.project.number === t.project)?.id;
  if (!itemId) {
    itemId = graphql(
      `mutation TrackerAddItem($project: ID!, $content: ID!) {
        addProjectV2ItemById(input: { projectId: $project, contentId: $content }) { item { id } }
      }`,
      { project: project.id, content: issue.id },
    ).addProjectV2ItemById.item.id;
  }
  graphql(
    `mutation TrackerSetStatus($project: ID!, $item: ID!, $field: ID!, $option: String!) {
      updateProjectV2ItemFieldValue(input: { projectId: $project, itemId: $item, fieldId: $field,
        value: { singleSelectOptionId: $option } }) { projectV2Item { id } }
    }`,
    { project: project.id, item: itemId, field: project.field.id, option: option.id },
  );
  if (option.name === "Done") {
    gh([
      "api",
      "-X",
      "PATCH",
      `repos/${t.owner}/${t.repo}/issues/${number}`,
      "-f",
      "state=closed",
      "-f",
      "state_reason=completed",
    ]);
  }
  console.log(`#${number} is now ${option.name}`);
}

function note(t, number, text) {
  if (!text.trim()) throw new Refused("the note is empty");
  gh([
    "api",
    "-X",
    "POST",
    `repos/${t.owner}/${t.repo}/issues/${number}/comments`,
    "-f",
    `body=${text.trimEnd()}`,
  ]);
  console.log(`#${number}: note added`);
}

function main(argv) {
  const [command, ...rest] = argv;
  const usage = () => {
    console.error(USAGE);
    process.exit(2);
  };
  const number = /^\d+$/.test(rest[0] ?? "") ? Number(rest[0]) : undefined;
  try {
    const t = target();
    if (command === "list" && rest.length === 0) return list(t);
    if (command === "read" && number && rest.length === 1) return read(t, number);
    if (command === "status" && number && rest.length === 2) return setStatus(t, number, rest[1]);
    if (command === "note" && number) {
      if (rest.length === 3 && rest[1] === "-m") return note(t, number, rest[2]);
      if (rest.length === 1) return note(t, number, readFileSync(0, "utf8"));
    }
    usage();
  } catch (error) {
    if (!(error instanceof Refused)) throw error;
    console.error(`not done: ${error.message}`);
    process.exit(1);
  }
}

main(process.argv.slice(2));
