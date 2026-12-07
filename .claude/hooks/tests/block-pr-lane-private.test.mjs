// repository-boundary/14: a pull request into a private repository's `main` is allowed only as one
// readable `gh pr create --repo <listed repo> --base main ...` command. Every other spelling is
// judged as before. Each case runs through the hook itself and through the real ratchet runner, as
// a Bash and as a PowerShell tool call, against a copy of the hooks with a fixture config.
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, before, describe, test } from "node:test";
import { fileURLToPath } from "node:url";

const REPO = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const PRODUCT = "KitCollective/kit-collective";
const PRIVATE = "KitCollective/kit-collective-private";
const P = PRIVATE;
const DENIED = /requires --base development/;

const fixtureConfig = (pullRequestRepos) => ({
  github: { ownerRepo: PRODUCT },
  private: { repo: PRIVATE, branch: "main", pullRequestRepos },
});

let root;

before(() => {
  root = realpathSync(mkdtempSync(join(tmpdir(), "pr-lane-private-")));
  cpSync(join(REPO, ".claude/hooks"), join(root, ".claude/hooks"), { recursive: true });
  // The real runner with only this guard on its list: both readings, without the other hooks' cost.
  writeFileSync(
    join(root, ".claude/hooks/ratchets.json"),
    JSON.stringify({ ratchets: ["block-pr-lane.sh"] }),
  );
  writeConfig(fixtureConfig([PRIVATE]));
});

after(() => rmSync(root, { recursive: true, force: true }));

function writeConfig(config) {
  const text = typeof config === "string" ? config : JSON.stringify(config);
  writeFileSync(join(root, "factory.config.json"), text);
}

/** The hook on its own, as the existing block-pr-lane tests run it. */
function hook(command, at = root) {
  const result = spawnSync("bash", [join(at, ".claude/hooks/block-pr-lane.sh")], {
    input: JSON.stringify({ command }),
    encoding: "utf8",
  });
  const body = JSON.parse(result.stdout || "{}");
  return { status: result.status, permission: body.permission, message: body.user_message ?? "" };
}

/** The real runner, as Claude Code calls it for a Bash or PowerShell tool call. */
function runner(command, tool, at = root) {
  const payload = JSON.stringify({ tool_name: tool, cwd: at, tool_input: { command } });
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [join(at, ".claude/hooks/ratchets.mjs")], {
      cwd: at,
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

async function assertAllowed(command, tool) {
  if (tool === "Bash") {
    const direct = hook(command);
    assert.equal(direct.permission, "allow", `hook: ${command}\n${direct.message}`);
    assert.equal(direct.status, 0);
  }
  const result = await runner(command, tool);
  assert.equal(result.status, 0, `${tool}: ${command}\n${result.stderr}`);
}

async function assertDenied(command, tool) {
  if (tool === "Bash") {
    const direct = hook(command);
    assert.equal(direct.permission, "deny", `hook: ${command}`);
    assert.equal(direct.status, 2);
    assert.match(direct.message, DENIED);
  }
  const result = await runner(command, tool);
  assert.equal(result.status, 2, `${tool}: ${command}\n${result.stderr}`);
  assert.match(result.stderr, DENIED, `${tool}: ${command}`);
}

describe("a pull request into a listed private repository's main is allowed", {
  concurrency: 8,
}, () => {
  const cases = [
    ["--repo", "Bash", `gh pr create --repo ${P} --base main --title x`],
    ["-R", "Bash", `gh pr create -R ${P} --base main --head feature/x --body-file pr.md`],
    ["--repo= and --base=", "Bash", `gh pr create --repo=${P} --base=main --draft --fill`],
    ["quoted values", "Bash", `gh pr create --repo '${P}' --base "main" --title "a b"`],
    ["--repo, PowerShell", "PowerShell", `gh.exe pr create --repo '${P}' --base main --title x`],
    ["-R, PowerShell", "PowerShell", `gh pr create -R "${P}" --base main -t 'a b' -b x`],
  ];
  for (const [name, tool, command] of cases) {
    test(name, () => assertAllowed(command, tool));
  }
});

// Each case: [name, Bash spelling, PowerShell spelling]. Every one is denied today and stays denied.
// The runner judges a PowerShell `gh.exe` command only in its rewritten reading, which drops the
// quotes PowerShell drops; the cases that test the as-written text are spelled with `gh`.
const DENY_CASES = [
  [
    "no repository named",
    "gh pr create --base main --title x",
    "gh.exe pr create --base main --title x",
  ],
  [
    "the product repository",
    `gh pr create --repo ${PRODUCT} --base main`,
    `gh.exe pr create --repo '${PRODUCT}' --base main`,
  ],
  [
    "the product repository with -R",
    `gh pr create -R ${PRODUCT} --base main`,
    `gh.exe pr create -R "${PRODUCT}" --base main`,
  ],
  [
    "a repository not on the list",
    "gh pr create --repo Other/repo-private --base main",
    "gh.exe pr create --repo 'Other/repo-private' --base main",
  ],
  [
    "a listed name in another case",
    "gh pr create --repo kitcollective/kit-collective-private --base main",
    "gh.exe pr create --repo 'kitcollective/kit-collective-private' --base main",
  ],
  [
    "the repository from an environment variable",
    'gh pr create --repo "$REPO" --base main',
    "gh.exe pr create --repo $env:REPO --base main",
  ],
  [
    "the repository from a variable",
    "gh pr create --repo $REPO --base main",
    "gh.exe pr create --repo $repo --base main",
  ],
  [
    "the repository from a braced variable",
    `gh pr create --repo \${REPO} --base main`,
    `gh.exe pr create --repo \${repo} --base main`,
  ],
  [
    "the repository from a command",
    "gh pr create --repo $(cat repo.txt) --base main",
    "gh.exe pr create --repo $(Get-Content repo.txt) --base main",
  ],
  [
    "the repository from GH_REPO",
    `GH_REPO=${P} gh pr create --base main`,
    `$env:GH_REPO='${P}'; gh.exe pr create --base main`,
  ],
  [
    "two repository flags",
    `gh pr create --repo ${P} -R ${PRODUCT} --base main`,
    `gh.exe pr create --repo '${P}' -R '${PRODUCT}' --base main`,
  ],
  [
    "the same repository flag twice",
    `gh pr create --repo ${P} --repo ${P} --base main`,
    `gh.exe pr create -R '${P}' --repo '${P}' --base main`,
  ],
  [
    "two creations joined by ;",
    `gh pr create --repo ${P} --base main; gh pr create --base main --title y`,
    `gh.exe pr create --repo '${P}' --base main; gh.exe pr create --base main --title y`,
  ],
  [
    "two creations joined by &&",
    `gh pr create --repo ${P} --base main && gh pr create --base main`,
    `gh.exe pr create --repo '${P}' --base main && gh.exe pr create --base main`,
  ],
  [
    "two creations joined by a pipe",
    `gh pr create --repo ${P} --base main | gh pr create --base main`,
    `gh.exe pr create --repo '${P}' --base main | gh.exe pr create --base main`,
  ],
  [
    "two creations on two lines",
    `gh pr create --repo ${P} --base main\ngh pr create --base main`,
    `gh.exe pr create --repo '${P}' --base main\ngh.exe pr create --base main`,
  ],
  [
    "two creations without a separator",
    `gh pr create --repo ${P} --base main gh pr create --base main`,
    `gh.exe pr create --repo '${P}' --base main gh pr create --base main`,
  ],
  [
    "the listed name only in the title",
    `gh pr create --title ${P} --base main`,
    `gh.exe pr create --title '${P}' --base main`,
  ],
  [
    "the repository flag only inside the body text",
    `gh pr create --body "--repo ${P}" --base main`,
    `gh.exe pr create --body '--repo ${P}' --base main`,
  ],
  [
    "a base other than main",
    `gh pr create --repo ${P} --base release`,
    `gh.exe pr create --repo '${P}' --base release`,
  ],
  ["no base", `gh pr create --repo ${P} --title x`, `gh.exe pr create --repo '${P}' --title x`],
  [
    "two bases",
    `gh pr create --repo ${P} --base main --base production`,
    `gh.exe pr create --repo '${P}' --base main --base production`,
  ],
  [
    "a quote inside a word",
    `gh pr create --repo Kit"Collective/kit-collective-private" --base main`,
    `gh pr create --repo Kit'Collective/kit-collective-private' --base main`,
  ],
  [
    "two quoted strings in one word",
    `gh pr create --repo '${P}''' --base main`,
    `gh.exe pr create --repo '${P}''x' --base main`,
  ],
  [
    "a quoted value glued to a flag",
    `gh pr create --base main --title 'x'--repo ${P}`,
    `gh pr create --base main --title "x"--repo '${P}'`,
  ],
  [
    "a quoted value after =",
    `gh pr create --repo="${P}" --base main`,
    `gh pr create --repo='${P}' --base main`,
  ],
  [
    "a continued line",
    `gh pr create --repo ${P} \\\n  --base main`,
    `gh pr create --repo '${P}' \`\n  --base main`,
  ],
  [
    "an escaped character",
    "gh pr create --repo KitCollective\\/kit-collective-private --base main",
    "gh.exe pr create --repo KitCollective`/kit-collective-private --base main",
  ],
  [
    "a comma that PowerShell splits into arguments",
    `gh pr create --title x,-R,${PRODUCT} --repo ${P} --base main`,
    `gh.exe pr create --title x,-R,${PRODUCT} --repo '${P}' --base main`,
  ],
  [
    "stop-parsing",
    `gh pr create --% --repo ${P} --base main`,
    `gh.exe pr create --% --repo ${P} --base main`,
  ],
  [
    "curly quotes",
    `gh pr create --repo \u2018${P}\u2019 --base main`,
    `gh.exe pr create --repo \u201C${P}\u201D --base main`,
  ],
  [
    "a curly quote inside straight quotes",
    `gh pr create --repo ${P} --base main --title 'x’; gh pr create --base production; ‘y'`,
    `gh pr create --repo '${P}' --base main --title 'x’; gh pr create --base production; ‘y'`,
  ],
  [
    "a line break inside quotes",
    `gh pr create --repo ${P} --base main --title 'a\nb'`,
    `gh pr create --repo '${P}' --base main --title "a\nb"`,
  ],
  [
    "a backslash inside quotes",
    `gh pr create --repo ${P} --base main --title 'a\\b'`,
    `gh pr create --repo '${P}' --base main --title 'a\\b'`,
  ],
  [
    "a command inside a double-quoted value",
    `gh pr create --repo ${P} --base main --title "$(gh pr create --base production)"`,
    `gh pr create --repo '${P}' --base main --title "$(gh.exe pr create --base production)"`,
  ],
  [
    "a double quote inside single quotes",
    `gh pr create --repo ${P} --base main --title 'x" -R ${PRODUCT} "'`,
    `gh pr create --repo '${P}' --base main --title 'x" -R ${PRODUCT} "'`,
  ],
  [
    "a cmd caret inside gh",
    `cmd /c g^h pr create --repo ${P} --base release`,
    `cmd /c g^h.exe pr create --repo ${P} --base release`,
  ],
  [
    "a block comment between gh and pr",
    `gh <#x#> pr create --repo ${P} --base release`,
    `gh.exe <# x #> pr create --repo '${P}' --base release`,
  ],
  [
    "an empty quoted value, which Windows PowerShell drops",
    `gh pr create --title '' --repo ${P} --base main`,
    `gh.exe pr create --title "" --repo '${P}' --base main`,
  ],
  [
    "a quoted flag name",
    `gh pr create "-R" ${P} --base main`,
    `gh pr create '--repo' '${P}' --base main`,
  ],
  [
    "another gh command naming gh pr create in its text",
    `gh pr edit --repo ${P} --base main --title 'gh pr create'`,
    `gh.exe pr edit --repo '${P}' --base main --title 'gh pr create'`,
  ],
  [
    "another shell",
    `bash -c 'gh pr create --repo ${P} --base main'`,
    `cmd /c gh pr create --repo ${P} --base main`,
  ],
  [
    "a command in front",
    `command gh pr create --repo ${P} --base main`,
    `& gh.exe pr create --repo '${P}' --base main`,
  ],
  [
    "a directory change first",
    `cd /tmp && gh pr create --repo ${P} --base main`,
    `Set-Location C:/x; gh.exe pr create --repo '${P}' --base main`,
  ],
  [
    "a flag the guard does not know",
    `gh pr create --repo ${P} --base main --web`,
    `gh.exe pr create --repo '${P}' --base main --web`,
  ],
  [
    "a short flag glued to its value",
    `gh pr create -R${P} --base main`,
    `gh.exe pr create -R${P} --base main`,
  ],
  [
    "a redirect",
    `gh pr create --repo ${P} --base main > out.txt`,
    `gh.exe pr create --repo '${P}' --base main > out.txt`,
  ],
  [
    "a comment",
    `gh pr create --repo ${P} --base main # x`,
    `gh.exe pr create --repo '${P}' --base main # x`,
  ],
  [
    "an end-of-flags marker",
    `gh pr create --repo ${P} --base main -- x`,
    `gh.exe pr create --repo '${P}' --base main -- x`,
  ],
];

describe("everything else is judged as before", { concurrency: 8 }, () => {
  for (const [name, bash, powershell] of DENY_CASES) {
    test(`${name} (Bash)`, () => assertDenied(bash, "Bash"));
    test(`${name} (PowerShell)`, () => assertDenied(powershell, "PowerShell"));
  }
});

// The runner reads a PowerShell command as written and rewritten (shell-command.mjs), and the
// rewrite drops backticks, quotes, paths, suffixes and wrappers. The allow needs both readings, so
// each spelling below must deny with every program spelling, as a Bash and a PowerShell call.
const PROGRAMS = [
  "gh",
  "gh.exe",
  "GH.EXE",
  "C:\\tools\\gh.exe",
  '"C:\\Program Files\\GitHub CLI\\gh.exe"',
  '& "C:\\Program Files\\GitHub CLI\\gh.exe"',
];
const DIVERGING = [
  ["a backtick inside a single-quoted base", (g) => `${g} pr create --repo '${P}' --base 'mai\`n'`],
  ["a backtick inside a double-quoted base", (g) => `${g} pr create --repo '${P}' --base "mai\`n"`],
  ["a backtick inside a plain base", (g) => `${g} pr create --repo '${P}' --base mai\`n`],
  [
    "a backtick inside the repository",
    (g) => `${g} pr create --repo 'KitCollective/kit-collective\`-private' --base main`,
  ],
  ["a backtick-newline continuation", (g) => `${g} pr create --repo '${P}' \`\n--base main`],
  ["a continuation before pr", (g) => `${g} \`\npr create --repo '${P}' --base main`],
  [
    "a quote inside the repository word",
    (g) => `${g} pr create --repo Kit"Collective/kit-collective-private" --base main`,
  ],
  ["a quote inside the base word", (g) => `${g} pr create --repo '${P}' --base 'ma'in`],
  ["quoted subcommand words", (g) => `${g} 'pr' "create" --repo '${P}' --base main`],
  ["a backtick inside pr", (g) => `${g} p\`r create --repo '${P}' --base main`],
  [
    "a backslash in the repository",
    (g) => `${g} pr create --repo KitCollective\\kit-collective-private --base main`,
  ],
  ["a base from the environment", (g) => `${g} pr create --repo '${P}' --base $env:BASE`],
  ["an assignment in front", (g) => `$url = ${g} pr create --repo '${P}' --base main`],
  ["cmd /c in front", (g) => `cmd /c ${g} pr create --repo ${P} --base main`],
  ["pwsh -c in front", (g) => `pwsh -c '${g} pr create --repo ${P} --base main'`],
  ["a trailing separator", (g) => `${g} pr create --repo '${P}' --base main;`],
  ["a leading separator", (g) => `; ${g} pr create --repo '${P}' --base main`],
];

describe("a spelling the two readings see differently is denied", { concurrency: 8 }, () => {
  for (const [name, spell] of DIVERGING) {
    for (const program of PROGRAMS) {
      for (const tool of ["Bash", "PowerShell"]) {
        test(`${name}: ${program} (${tool})`, async () => {
          const command = spell(program);
          const result = await runner(command, tool);
          assert.equal(result.status, 2, `${tool}: ${command}\n${result.stderr}`);
          assert.match(result.stderr, DENIED, `${tool}: ${command}`);
        });
      }
    }
  }
});

describe("the plain forms are allowed with gh and gh.exe in any case", { concurrency: 8 }, () => {
  for (const program of ["gh", "gh.exe", "GH.EXE"]) {
    for (const form of [`--repo '${P}' --base main`, `-R ${P} --base main --title x`]) {
      for (const tool of ["Bash", "PowerShell"]) {
        test(`${program} pr create ${form} (${tool})`, async () => {
          const command = `${program} pr create ${form}`;
          const result = await runner(command, tool);
          assert.equal(result.status, 0, `${tool}: ${command}\n${result.stderr}`);
        });
      }
    }
  }
});

describe("a gh.exe pull request the old rules allow is still allowed", { concurrency: 8 }, () => {
  for (const command of [
    "gh.exe pr create --base development --title x",
    "GH.EXE pr create --base staging --head development --title promote",
    "gh.exe pr create --base production --head staging --title release",
  ]) {
    for (const tool of ["Bash", "PowerShell"]) {
      test(`${command} (${tool})`, async () => {
        const result = await runner(command, tool);
        assert.equal(result.status, 0, `${tool}: ${command}\n${result.stderr}`);
      });
    }
  }
});

describe("the list in the factory settings", () => {
  const allowedForm = `gh pr create --repo ${P} --base main --title x`;
  // Each case swaps the fixture config, so run them one at a time.
  const bad = {
    "holds the product repository": fixtureConfig([PRIVATE, PRODUCT]),
    "holds the product repository in another case": fixtureConfig([
      PRIVATE,
      "kitcollective/KIT-COLLECTIVE",
    ]),
    "is missing": { github: { ownerRepo: PRODUCT }, private: { repo: PRIVATE } },
    "is empty": fixtureConfig([]),
    "is not a list": fixtureConfig(PRIVATE),
    "holds a name that is not owner/repo": fixtureConfig([PRIVATE, "KitCollective/x y"]),
    "has no product repository to compare": { private: { pullRequestRepos: [PRIVATE] } },
    "is not JSON": "{ not json",
  };
  for (const [name, config] of Object.entries(bad)) {
    test(`allows nothing new when it ${name}`, async () => {
      writeConfig(config);
      try {
        await assertDenied(allowedForm, "Bash");
      } finally {
        writeConfig(fixtureConfig([PRIVATE]));
      }
    });
  }

  test("allows nothing new without a config file", async () => {
    rmSync(join(root, "factory.config.json"));
    try {
      await assertDenied(allowedForm, "Bash");
    } finally {
      writeConfig(fixtureConfig([PRIVATE]));
    }
  });

  for (const file of ["factory.config.json", "factory.config.example.json"]) {
    test(`${file} lists the private repository and never the product repository`, () => {
      const config = JSON.parse(readFileSync(join(REPO, file), "utf8"));
      const list = config.private.pullRequestRepos;
      assert.ok(Array.isArray(list) && list.length > 0, `${file}: private.pullRequestRepos`);
      assert.ok(list.includes(config.private.repo), `${file}: lists private.repo`);
      const product = config.github.ownerRepo.toLowerCase();
      assert.ok(!list.some((name) => name.toLowerCase() === product), `${file}: lists the product`);
      // The guard allows only `--base main`; the private repository's branch must be that.
      assert.equal(config.private.branch, "main", `${file}: private.branch`);
    });
  }

  test("the checkout's own hook allows the form with the real config", () => {
    const result = hook(`gh pr create --repo ${PRIVATE} --base main --title x`, REPO);
    assert.equal(result.permission, "allow", result.message);
  });

  test("the checkout's own runner, with every ratchet, allows it from PowerShell", async () => {
    const command = `gh.exe pr create --repo '${PRIVATE}' --base main --title x`;
    const result = await runner(command, "PowerShell", REPO);
    assert.equal(result.status, 0, result.stderr);
  });
});
