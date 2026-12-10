/**
 * A small stand-in for GitHub, run as `gh` by the tracker tests (repo-boundary/04). It keeps the
 * private repository's issues, one organization Project and its Status field in the JSON file named
 * by `FAKE_GH_STATE`, answers the tracker's GraphQL operations and the REST calls it makes, and
 * writes every call to `FAKE_GH_STATE + ".calls"`. Anything addressed to another repository or
 * Project answers "not found", so a script that reaches the public repository fails loudly.
 */
import { appendFileSync, readFileSync, writeFileSync } from "node:fs";

const PRIVATE_REPO = "KitCollective/kit-collective-private";
const PAGE = 3;

const statePath = process.env.FAKE_GH_STATE;
const state = JSON.parse(readFileSync(statePath, "utf8"));
const args = process.argv.slice(2);
appendFileSync(`${statePath}.calls`, `${JSON.stringify(args)}\n`);

function fail(message) {
  console.error(message);
  process.exit(1);
}

const fields = {};
let method = "GET";
let endpoint;
for (let i = 1; i < args.length; i++) {
  if (args[i] === "-X") {
    method = args[++i];
  } else if (args[i] === "-f" || args[i] === "-F") {
    const flag = args[i];
    const [key, ...rest] = args[++i].split("=");
    const value = rest.join("=");
    // gh turns a numeric-looking -F value into an integer, which a String variable rejects.
    if (flag === "-F" && key !== "number" && /^\d+$/.test(value)) {
      fail(`variable ${key} of type String was provided an Int`);
    }
    fields[key] = value;
  } else if (!endpoint) {
    endpoint = args[i];
  }
}
if (args[0] !== "api") {
  fail(`fake gh: only "gh api" is answered, got ${args[0]}`);
}

const save = () => writeFileSync(statePath, JSON.stringify(state));
const issueByNumber = (number) => state.issues.find((i) => i.number === Number(number));
const itemFor = (issue) => state.items.find((it) => it.issue === issue.number);
const statusOf = (item) => (item?.status ? { name: item.status } : null);
const reply = (data) => console.log(JSON.stringify({ data }));

if (endpoint === "graphql") {
  const operation = fields.query.match(/(?:query|mutation)\s+(\w+)/)?.[1];
  const inProject = fields.owner === "KitCollective" && Number(fields.number) === 1;
  if (operation === "TrackerProject") {
    if (!inProject) fail("Could not resolve to a ProjectV2");
    reply({
      organization: {
        projectV2: {
          id: "P1",
          field: { id: "F1", options: state.statuses.map((name) => ({ id: `O-${name}`, name })) },
        },
      },
    });
  } else if (operation === "TrackerItems") {
    if (!inProject) fail("Could not resolve to a ProjectV2");
    const start = Number(fields.after ?? 0);
    const page = state.items.slice(start, start + PAGE);
    const nodes = page.map((item) => {
      const issue = issueByNumber(item.issue);
      return {
        status: statusOf(item),
        content: {
          number: issue.number,
          title: issue.title,
          state: issue.state,
          blockedBy: {
            nodes: issue.blockedBy.map((n) => ({ number: n, state: issueByNumber(n).state })),
          },
        },
      };
    });
    const more = start + PAGE < state.items.length;
    reply({
      organization: {
        projectV2: {
          items: { pageInfo: { hasNextPage: more, endCursor: String(start + PAGE) }, nodes },
        },
      },
    });
  } else if (operation === "TrackerIssue") {
    if (`${fields.owner}/${fields.repo}` !== PRIVATE_REPO)
      fail("Could not resolve to a Repository");
    const issue = issueByNumber(fields.number);
    if (!issue) fail("Could not resolve to an Issue");
    const item = itemFor(issue);
    reply({
      repository: {
        issue: {
          id: issue.id,
          number: issue.number,
          title: issue.title,
          body: issue.body,
          state: issue.state,
          milestone: issue.milestone ? { title: issue.milestone } : null,
          blockedBy: {
            nodes: issue.blockedBy.map((n) => ({ number: n, state: issueByNumber(n).state })),
          },
          projectItems: {
            nodes: item ? [{ id: item.id, project: { number: 1 }, status: statusOf(item) }] : [],
          },
        },
      },
    });
  } else if (operation === "TrackerAddItem") {
    const issue = state.issues.find((i) => i.id === fields.content);
    const item = { id: `IT-${issue.number}`, issue: issue.number, status: null };
    state.items.push(item);
    save();
    reply({ addProjectV2ItemById: { item: { id: item.id } } });
  } else if (operation === "TrackerSetStatus") {
    const item = state.items.find((it) => it.id === fields.item);
    item.status = fields.option.replace(/^O-/, "");
    save();
    reply({ updateProjectV2ItemFieldValue: { projectV2Item: { id: item.id } } });
  } else {
    fail(`fake gh: unknown operation ${operation}`);
  }
} else {
  const match = endpoint?.match(/^repos\/([^/]+\/[^/]+)\/issues\/(\d+)(\/comments)?$/);
  if (!match || match[1] !== PRIVATE_REPO) fail(`fake gh: 404 ${endpoint}`);
  const issue = issueByNumber(match[2]);
  if (match[3] && method === "POST") {
    issue.comments.push(fields.body);
  } else if (!match[3] && method === "PATCH") {
    issue.state = fields.state.toUpperCase();
    issue.closedAs = fields.state_reason;
  } else {
    fail(`fake gh: ${method} ${endpoint}`);
  }
  save();
  console.log("{}");
}
