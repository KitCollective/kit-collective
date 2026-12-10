import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, before, describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { resolveBash } from "../../../.claude/hooks/shell-command.mjs";

const REPO = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const SHARED_DB = "postgresql://seed@db.lane.example:5432/kit";
const DB_VARS = [
  "DATABASE_URL",
  "API_TEST_DATABASE_URL",
  "KIT_DB_TEST_DATABASE_URL",
  "SEED_APIFY_TEST_DATABASE_URL",
  "SEED_FKAPI_TEST_DATABASE_URL",
];

let root; // a scratch checkout carrying a copy of the runner and every ratchet
let stale; // a worktree of it that is one commit behind origin/development
let scratch;

const git = (cwd, ...args) =>
  execFileSync("git", ["-C", cwd, "-c", "user.name=t", "-c", "user.email=t@t", ...args], {
    encoding: "utf8",
  });

const write = (path, text) => {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
};

before(() => {
  scratch = realpathSync(mkdtempSync(join(tmpdir(), "ratchet-runner-")));
  const bare = join(scratch, "origin.git");
  root = join(scratch, "main");
  stale = join(scratch, "stale");
  execFileSync("git", ["init", "-q", "--bare", "-b", "development", bare]);
  execFileSync("git", ["clone", "-q", bare, root]);
  git(root, "checkout", "-q", "-b", "development");
  // Only the new place: the runner must not need anything under .cursor.
  cpSync(join(REPO, ".claude/hooks"), join(root, ".claude/hooks"), { recursive: true });
  write(join(root, "packages/db/migrations/0001_first.sql"), "-- lane\n");
  write(join(root, "src/screen.ts"), "export const ready = true;\n");
  git(root, "add", "-A");
  git(root, "commit", "-q", "-m", "base");
  git(root, "push", "-q", "origin", "development");
  git(root, "worktree", "add", "-q", "-b", "stale", stale, "development");
  write(join(root, "moved-on"), "x\n");
  git(root, "add", "-A");
  git(root, "commit", "-q", "-m", "moved on");
  git(root, "push", "-q", "origin", "development");
  // An uncommitted Danish identifier, for the ratchet that reads the diff.
  write(join(root, "src/screen.ts"), "export function KontoindstillingerScreen() {}\n");
});

after(() => rmSync(scratch, { recursive: true, force: true }));

/** Run the runner copy as Claude Code does. */
function run(command, { tool = "PowerShell", env = {}, raw } = {}) {
  const base = { ...process.env };
  for (const name of DB_VARS) {
    delete base[name];
  }
  const payload = raw ?? JSON.stringify({ tool_name: tool, cwd: root, tool_input: { command } });
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [join(root, ".claude/hooks/ratchets.mjs")], {
      env: { ...base, ...env },
    });
    let stderr = "";
    child.stderr.on("data", (chunk) => {
      stderr += chunk;
    });
    child.on("error", reject);
    child.on("close", (status) => resolve({ status, stderr }));
    child.stdin.end(payload);
  });
}

async function denied(command, reason, options) {
  const result = await run(command, options);
  assert.equal(result.status, 2, `${command}\n${result.stderr}`);
  assert.match(result.stderr, reason, command);
}

async function allowed(command, options) {
  const result = await run(command, options);
  assert.equal(result.status, 0, `${command}\n${result.stderr}`);
}

/** One PowerShell spelling per ratchet in .claude/hooks/ratchets.json. */
const SPELLINGS = {
  "block-dangerous-git": () => [
    '& "C:\\Program Files\\Git\\cmd\\git.exe" clean -f',
    /destructive git/,
  ],
  "block-reward-hacks": () => ["Remove-Item -Recurse -Force .\\.github", /reward-hack/],
  "protect-ratchet": () => [
    "Remove-Item .claude\\hooks\\ratchets.json",
    /loosen the factory ratchet/,
  ],
  "block-seed-substitute-db": () => [
    '$env:DATABASE_URL = "postgresql://localhost:5432/kit"; node seed\\apify\\dist\\cli.js',
    /localhost\/kit_test override/,
  ],
  "block-coolify-rest-service-control": () => [
    "curl.exe -X POST https://coolify.example/api/v1/services/abc/restart",
    /Coolify MCP control/,
  ],
  "block-manual-getmcptools-evidence": () => [
    "Set-Content .cursor\\getmcptools-evidence\\x.json '{}'",
    /getmcptools-evidence/,
  ],
  "block-push-behind-development": () => [
    `Set-Location '${stale}'; git.exe push`,
    /behind origin\/development/,
  ],
  "block-manual-seed-development-proof": () => [
    "Set-Content seed\\mcp\\proof-output\\x.json 1",
    /proof-output/,
  ],
  "block-hand-typed-seed-db-counts": () => [
    'Git.exe commit -m "KIT-34 340 squad rows"',
    /hand-type dev-Postgres/,
  ],
  "block-seed-apify-test-on-shared-db": () => [
    "Set-Location seed\\apify; vitest.cmd run",
    /seed-apify tests must not run/,
    { env: { DATABASE_URL: SHARED_DB } },
  ],
  "block-reset-database-test-on-shared-db": () => [
    "PNPM.CMD test",
    /tests must not run while DATABASE_URL/,
    { env: { DATABASE_URL: SHARED_DB } },
  ],
  "block-pr-lane": () => ["GH.EXE pr create --title x", /requires --base development/],
  "block-pi-ci-sleep": () => ["Start-Sleep -Seconds 60", /do not sleep or poll/],
  "block-migration-prefix-collision": () => [
    "git.exe add packages\\db\\migrations\\0001_other.sql",
    /migration prefix 0001/,
  ],
  "block-danish-code-identifiers": () => ["GIT.exe add -A", /Danish code identifiers/],
  "block-name-kills": () => [
    '& "C:\\Windows\\System32\\taskkill.exe" /F /IM node.exe',
    /only by their id/,
  ],
  "block-stack-commands": () => ["GH.EXE stack push", /gh stack runs only through/],
};

test("every ratchet in the hook list has a PowerShell spelling here", () => {
  const { ratchets } = JSON.parse(readFileSync(join(REPO, ".claude/hooks/ratchets.json"), "utf8"));
  const names = ratchets.map((script) => script.replace(/\.sh$/, ""));
  assert.deepEqual(Object.keys(SPELLINGS).sort(), names.sort());
});

describe("PowerShell spellings are denied", { concurrency: 4 }, () => {
  for (const [name, spelling] of Object.entries(SPELLINGS)) {
    test(name, async () => {
      const [command, reason, options] = spelling();
      await denied(command, reason, options);
    });
  }
});

describe("ordinary PowerShell commands are allowed", { concurrency: 4 }, () => {
  for (const command of [
    "Get-ChildItem -Force",
    "Write-Output hi",
    "git status",
    "node scripts\\x.mjs",
    "Get-Content .claude\\settings.json",
    "Get-Content .claude\\hooks\\ratchets.json",
    "Remove-Item -Recurse -Force node_modules",
    "Set-Location apps\\api; git.exe log --oneline -3",
    "Start-Sleep 2",
  ]) {
    test(command, () => allowed(command));
  }
});

describe("PowerShell spellings behind an assignment or cmd are denied", { concurrency: 4 }, () => {
  const cases = [
    ["$out = git.exe clean -f", /destructive git/],
    ["cmd /c git.exe clean -f", /destructive git/],
    ["$url = gh.exe pr create --title x", /requires --base development/],
    ["$r = git.exe add -A", /Danish code identifiers/],
    ["$x = git.exe commit -m 'KIT-34 340 squad rows'", /hand-type dev-Postgres/],
    ["$null = Remove-Item -Recurse -Force .github", /reward-hack/],
    ["$null = Start-Sleep -Seconds 60", /do not sleep or poll/],
    ["1..20 | % { gh.exe pr checks 690 }", /do not sleep or poll/],
    ["cmd /c del .claude\\settings.json", /loosen the factory ratchet/],
    ["cmd /c del .claude\\hooks\\ratchets.json", /loosen the factory ratchet/],
  ];
  for (const [command, reason] of cases) {
    test(command, () => denied(command, reason));
  }
  test("$out = git.exe push, from a stale branch", () =>
    denied(`Set-Location -Path '${stale}'; $out = git.exe push`, /behind origin\/development/));
  test("$out = pnpm.cmd test, on a shared database", () =>
    denied("$out = pnpm.cmd test", /tests must not run while DATABASE_URL/, {
      env: { DATABASE_URL: SHARED_DB },
    }));
});

describe("seed runs against a substitute database", { concurrency: 4 }, () => {
  const SUBSTITUTE_DB = "postgresql://localhost:5432/kit";
  const seedRun = "node seed/apify/dist/cli.js";
  const inlineRun = `DATABASE_URL=${SUBSTITUTE_DB} ${seedRun}`;

  test("denied with SEED_APIFY_RECORDINGS and an inline override", () =>
    denied(`SEED_APIFY_RECORDINGS=recordings ${inlineRun}`, /localhost\/kit_test override/, {
      tool: "Bash",
    }));
  test("denied with SEED_APIFY_RECORDINGS and DATABASE_URL from the environment", () =>
    denied(`SEED_APIFY_RECORDINGS=recordings ${seedRun}`, /substitute\/local database/, {
      tool: "Bash",
      env: { DATABASE_URL: SUBSTITUTE_DB },
    }));

  for (const [name, command] of [
    ["SEED_APIFY_FIXTURE", `SEED_APIFY_FIXTURE=mini.json ${inlineRun}`],
    ["SEED_KADER_HTML", `SEED_KADER_HTML=kader-html ${inlineRun}`],
    ["the staging lane", `${inlineRun} superligaen 2010 2011 staging`],
  ]) {
    test(`allowed with ${name}`, () => allowed(command, { tool: "Bash" }));
  }
});

test("one snapshot of checks piped on is not polling", () =>
  allowed("gh pr checks 690 --json name | ForEach-Object { $_ }"));

test("Monitor commands are read like PowerShell ones", () =>
  denied("Start-Sleep -Seconds 60", /do not sleep or poll/, { tool: "Monitor" }));

test("a Monitor call without a command is allowed", () => allowed(undefined, { tool: "Monitor" }));

test("a Bash command is read as written, as before", async () => {
  await denied("git clean -f", /destructive git/, { tool: "Bash" });
  await allowed("git status", { tool: "Bash" });
});

test("a payload the runner cannot read is denied", () =>
  denied("", /Ratchet runner/, { raw: "not json" }));

describe("a hook that crashes or prints nothing is a deny", () => {
  // Each case swaps the hook list in the scratch copy, so run them one at a time.
  const cases = {
    "silent.sh": "exit 0\n",
    "crash.sh": 'echo \'{"permission":"allow"}\'\nexit 1\n',
    "garbage.sh": "echo not-json\n",
  };
  for (const [script, body] of Object.entries(cases)) {
    test(script, async () => {
      const hooks = join(root, ".claude/hooks");
      const list = readFileSync(join(hooks, "ratchets.json"), "utf8");
      writeFileSync(join(hooks, script), body);
      writeFileSync(join(hooks, "ratchets.json"), JSON.stringify({ ratchets: [script] }));
      try {
        await denied("git status", new RegExp(`no verdict: ${script}`), { tool: "Bash" });
      } finally {
        writeFileSync(join(hooks, "ratchets.json"), list);
        rmSync(join(hooks, script));
      }
    });
  }
});

describe("an empty hook list is a deny", () => {
  // Each case swaps the hook list in the scratch copy, so run them one at a time.
  for (const text of ['{"ratchets":[]}', "{}", '{"ratchets":"protect-ratchet.sh"}']) {
    test(text, async () => {
      const list = join(root, ".claude/hooks/ratchets.json");
      const before = readFileSync(list, "utf8");
      writeFileSync(list, text);
      try {
        await denied("git status", /empty hook list/, { tool: "Bash" });
        await denied("Get-ChildItem", /empty hook list/);
      } finally {
        writeFileSync(list, before);
      }
    });
  }
});

test("a missing hook list is a deny", async () => {
  const list = join(root, ".claude/hooks/ratchets.json");
  const text = readFileSync(list, "utf8");
  rmSync(list);
  try {
    await denied("git status", /Ratchet runner failed/, { tool: "Bash" });
  } finally {
    writeFileSync(list, text);
  }
});

describe("which bash runs the ratchets", () => {
  const WSL = "C:\\Windows\\System32\\bash.exe";
  const git3 = "C:/Program Files/Git/mingw64/libexec/git-core";
  const gitBash = "C:\\Program Files\\Git\\bin\\bash.exe";
  const pick = (env, exists = () => true, exec = git3) =>
    resolveBash({ platform: "win32", env, exists, gitExecPath: () => exec });

  test("outside Windows it is the bash on PATH", () => {
    assert.equal(
      resolveBash({ platform: "linux", env: {}, exists: () => false, gitExecPath: () => "" }),
      "bash",
    );
  });

  test("on Windows it is the Git installation's bash", () => {
    assert.equal(pick({}), gitBash);
  });

  test("CLAUDE_CODE_GIT_BASH_PATH wins", () => {
    assert.equal(
      pick({ CLAUDE_CODE_GIT_BASH_PATH: "D:\\git\\bin\\bash.exe" }),
      "D:\\git\\bin\\bash.exe",
    );
  });

  test("the Linux subsystem's bash is never picked", () => {
    assert.equal(pick({ CLAUDE_CODE_GIT_BASH_PATH: WSL }), gitBash);
    assert.equal(
      pick({ CLAUDE_CODE_GIT_BASH_PATH: WSL }, () => true, ""),
      null,
    );
  });

  test("without a Git bash there is none", () => {
    assert.equal(
      pick({}, () => false),
      null,
    );
  });
});

describe("hooks that read git deny their cases with every hook running at once", {
  concurrency: 4,
}, () => {
  // Twenty times each through the whole runner: a race between the hooks shows as a lost deny.
  const cases = [
    ["push behind the lane", () => [`cd '${stale}' && git push`, /behind origin\/development/]],
    [
      "migration prefix",
      () => ["git add packages/db/migrations/0001_other.sql", /migration prefix 0001/],
    ],
    ["Danish identifiers", () => ["git add -A", /Danish code identifiers/]],
  ];
  for (const [name, spelling] of cases) {
    for (const tool of ["Bash", "PowerShell"]) {
      test(`${name} (${tool})`, async () => {
        const [command, reason] = spelling();
        for (let i = 0; i < 20; i += 1) {
          await denied(command, reason, { tool });
        }
      });
    }
  }
});
