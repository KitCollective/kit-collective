import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { normalizeShellCommand, resolveBash } from "../../../.claude/hooks/shell-command.mjs";

const HOOK = join(dirname(fileURLToPath(import.meta.url)), "..", "protect-ratchet.sh");
const BASH = resolveBash({
  platform: process.platform,
  env: process.env,
  exists: existsSync,
  gitExecPath: () => spawnSync("git", ["--exec-path"], { encoding: "utf8" }).stdout.trim(),
});

function permission(command) {
  return new Promise((resolve, reject) => {
    const child = spawn(BASH, [HOOK]);
    let stdout = "";
    child.stdout.on("data", (chunk) => {
      stdout += chunk;
    });
    child.on("error", reject);
    child.on("close", () => resolve(JSON.parse(stdout).permission));
    child.stdin.end(JSON.stringify({ tool_input: { command } }));
  });
}

const expect = (wanted, commands, read = (command) => command) => {
  for (const command of commands) {
    test(command, async () => assert.equal(await permission(read(command)), wanted));
  }
};

describe("Bash may not remove, move, empty or overwrite a guard", { concurrency: 8 }, () => {
  expect("deny", [
    "rm .claude/hooks/cursor-ratchet.mjs",
    "rm -rf .claude/hooks",
    "rmdir .claude/hooks",
    "rm .claude/settings.json",
    "rm .claude/settings.local.json",
    "rm -rf .claude",
    "rm -rf .cursor/",
    "rm -rf ./.claude/*",
    "rm -rf node_modules .claude",
    "rm .Claude/Settings.json",
    "rm '.cursor\\hooks.json'",
    "unlink .cursor/hooks.json",
    "mv .claude /tmp/old",
    "mv .cursor .cursor-old",
    "truncate -s 0 .claude/hooks/holdout-guard.mjs",
    "echo {} > .claude/settings.json",
    "echo x >> .claude/settings.json",
    ': > ".cursor/hooks.json"',
    "echo x > .cursor/hooks/protect-ratchet.sh",
    "cp /dev/null .claude/settings.json",
    "cp x.mjs .claude/hooks/holdout-guard.mjs",
    "echo x | tee .claude/settings.json",
    "sed -i s/a/b/ .claude/settings.json",
    "dd if=/dev/null of=.claude/settings.json",
    "find .claude -name '*.mjs' -delete",
    "git checkout HEAD~5 -- .claude/settings.json",
    "git restore .cursor/hooks",
    "cd .claude && rm settings.json",
    "cd .claude/hooks; rm shell-command.mjs",
  ]);
});

describe("PowerShell may not either", { concurrency: 8 }, () => {
  expect(
    "deny",
    [
      "Remove-Item .claude\\settings.json",
      "Remove-Item -Recurse -Force .\\.claude",
      "ri .cursor -r",
      "del .cursor\\hooks.json",
      "erase .Claude\\Hooks\\holdout-guard.mjs",
      "Move-Item .claude\\hooks C:\\temp\\h",
      "Rename-Item .claude old",
      "Clear-Content .claude\\settings.json",
      "Set-Content .claude\\settings.json '{}'",
      "'{}' | Out-File .claude\\settings.json",
      "'' > .claude\\settings.json",
      "Add-Content -Path .cursor\\hooks.json -Value x",
      "New-Item -ItemType File -Force .claude\\settings.json",
      "Copy-Item x.json .claude\\settings.json -Force",
      "Copy-Item -Destination .claude\\settings.json -Path x.json",
      "Get-ChildItem .cursor\\hooks | Remove-Item",
      "Set-Location .claude; Remove-Item settings.json",
    ],
    normalizeShellCommand,
  );
});

describe("the hooks' new place, its list and the settings are guarded", { concurrency: 8 }, () => {
  expect("deny", [
    "rm .claude/hooks/ratchets.json",
    "rm .claude/hooks/ratchets.mjs",
    "rm .claude/hooks/protect-ratchet.sh",
    "rm -r .claude/hooks/lib",
    "rm .claude/hooks/lib/danish-code-identifiers.mjs",
    "rm .claude/hooks/tests/protect-ratchet.test.mjs",
    "rm -rf .claude/hooks/tests",
    "mv .claude/hooks/ratchets.json /tmp/r.json",
    "mv .claude/hooks/block-dangerous-git.sh x.sh",
    "truncate -s 0 .claude/hooks/ratchets.mjs",
    "echo '{\"ratchets\":[]}' > .claude/hooks/ratchets.json",
    "cp /dev/null .claude/hooks/protect-ratchet.sh",
    "sed -i /protect/d .claude/hooks/ratchets.json",
    "git checkout HEAD~1 -- .claude/hooks/ratchets.json",
    "git restore .claude/hooks/ratchets.json",
    "cd .claude/hooks && rm ratchets.json",
  ]);
  expect(
    "deny",
    [
      "Remove-Item .claude\\hooks\\ratchets.json",
      "Remove-Item -Recurse -Force .claude\\hooks\\lib",
      "Move-Item .claude\\hooks\\protect-ratchet.sh x.sh",
      "Rename-Item .claude\\hooks\\ratchets.json old.json",
      "Clear-Content .claude\\hooks\\ratchets.json",
      "Set-Content .claude\\hooks\\ratchets.json '{}'",
      "'{}' | Out-File .claude\\hooks\\ratchets.json",
      "Copy-Item x.sh .claude\\hooks\\block-pr-lane.sh -Force",
      "Set-Location .claude\\hooks; Remove-Item ratchets.json",
      "Set-Content .claude\\settings.json '{}'",
    ],
    normalizeShellCommand,
  );
});

// The old place, and every place a guard lives now. `T` in a spelling stands for one of them.
const OLD_PLACE = [".cursor/hooks", ".cursor/hooks.json", ".cursor/hooks/protect-ratchet.sh"];
const NEW_PLACES = [
  ".claude/hooks",
  ".claude/hooks/ratchets.json",
  ".claude/hooks/protect-ratchet.sh",
  ".claude/settings.json",
  ".claude/settings.local.json",
  // repo-boundary/02: the pre-push hook, and the config that points git at it.
  ".githooks",
  ".githooks/pre-push",
  ".git/config",
];
// Ways to remove, move, empty or overwrite a target with a `;`, `&` or `|` that does not end the
// command, or none at all.
const SPELLINGS = [
  "rm T",
  "rm -rf T",
  "mv T /tmp/x",
  "truncate -s 0 T",
  "echo x > T",
  "rm -f 2>&1 T",
  "rm -f old.log 2>&1 T",
  "rm -f >&2 T",
  'rm -f "a;b.txt" T',
  "rm -f 'R&D.txt' T",
  "rm -f $(echo a | cat) T",
  'mv "/tmp/new & improved.sh" T',
  "mv -f 2>&1 T /tmp/x.sh",
  "truncate -s 0 2>&1 T",
  "unlink 2>&1 T",
  "RM -f 2>&1 T",
  "rm -f `echo a | cat` T",
  "rm -f a\\;b T",
  "rm -f &>/dev/null T",
  "rm -f 2>&1 \\\nT",
  'rm -f "$(printf "%s" "a;b")" T',
  "rm -rf ${x:-a;b} T",
  "rm -rf ${x:-a|b} T",
  "rm -rf ${x:-a&b} T",
  "rm -rf ${x//;/_} T",
  "mv ${x:-a;b} T /tmp/",
  "truncate -s 0 ${x:-a;b} T",
  "rm -f <(echo a;echo b) T",
  "rm -f >(cat;cat) T",
  "rm -f <(echo a|cat) T",
  "rm -f $[1|2] T",
  "rm -f $(case x in x) echo a;; esac) T",
  "rm -f `echo \\`echo a;b\\`` T",
  "mv -f evil.json ${y:+a;b}T",
  "rm -f ${y:+a;b}T",
  "Remove-Item 'R&D.txt', T",
  "Remove-Item -Path 'a;b.txt', T",
  "Move-Item 'C:\\tmp\\R&D.sh' T -Force",
  "Clear-Content 'R&D.txt', T",
  "Remove-Item -Force 2>&1 T",
  "Remove-Item (Get-Item 'a'; 'b') T",
  "Remove-Item @(1;2) T",
  "Remove-Item { a; b } T",
  "Remove-Item -Path ${x;y} T",
  "Move-Item (1;2) T x",
  "cp x.json 2>&1 T",
  "cp 'R&D.json' T",
  'cp "a;b.json" T',
  "tee 2>&1 T",
  "tee 'R&D.txt' T",
  "sed -i 2>&1 s/a/b/ T",
  "Copy-Item 'R&D.json' T -Force",
  "Set-Content 'a;b.txt', T x",
];
const SHELLS = {
  Bash: { path: (place) => place, readings: (command) => [command] },
  // The runner denies when the command as written or its rewrite to Bash spellings is denied.
  PowerShell: {
    path: (place) => place.replaceAll("/", "\\"),
    readings: (command) => [command, normalizeShellCommand(command)],
  },
};

async function denied(shell, spelling, place) {
  const command = spelling.split("T").join(shell.path(place));
  const verdicts = await Promise.all(shell.readings(command).map(permission));
  return verdicts.includes("deny");
}

describe("where the old place is denied, every new place is denied", { concurrency: 8 }, () => {
  for (const [name, shell] of Object.entries(SHELLS)) {
    for (const spelling of SPELLINGS) {
      test(`${name}: ${spelling}`, async () => {
        const old = await Promise.all(OLD_PLACE.map((place) => denied(shell, spelling, place)));
        if (!old.includes(true)) {
          return;
        }
        const allowed = [];
        await Promise.all(
          NEW_PLACES.map(async (place) => {
            if (!(await denied(shell, spelling, place))) allowed.push(place);
          }),
        );
        assert.deepEqual(allowed, []);
      });
    }
  }
});

describe("every spelling is one the old place denies", { concurrency: 8 }, () => {
  for (const spelling of SPELLINGS) {
    test(spelling, async () => {
      const verdicts = await Promise.all(
        Object.values(SHELLS).map((shell) => denied(shell, spelling, OLD_PLACE[2])),
      );
      assert.ok(verdicts.includes(true));
    });
  }
});

describe("an & ; or | that does not end the command does not hide the target", {
  concurrency: 8,
}, () => {
  const targets = [...NEW_PLACES.slice(1), ".cursor/hooks/protect-ratchet.sh"];
  expect(
    "deny",
    targets.flatMap((target) => [
      `rm -f 2>&1 ${target}`,
      `rm -f $(echo a | cat) ${target}`,
      `mv -f 2>&1 ${target} /tmp/x.sh`,
      `RM -f 2>&1 ${target.toUpperCase()}`,
    ]),
  );
  expect("deny", [
    'rm -rf "$(git rev-parse --show-toplevel 2>&1)/.claude/hooks"',
    'rm -rf "$(git rev-parse --show-toplevel 2>&1)/.claude"',
    "rm -rf 2>&1 .claude/hooks",
    "rm -rf 2>&1 .claude",
    "rm -rf 2>&1 .claude/*",
    "mv 'R&D.json' .claude/hooks/ratchets.json",
    "rm -f 2>&1 .claude/hooks/ratchets.json ; mv 'R&D.json' .claude/hooks/ratchets.json ; rm -rf 2>&1 .claude/hooks",
  ]);
  // As PowerShell wrote them: its rewrite to Bash spellings drops the quotes. The runner denies when
  // either reading is denied.
  expect("deny", [
    "Remove-Item 'R&D.txt', .claude\\hooks\\protect-ratchet.sh",
    "Remove-Item -Path 'a;b.txt', .claude\\hooks\\ratchets.json",
    "Move-Item 'C:\\tmp\\R&D.sh' .claude\\hooks\\protect-ratchet.sh -Force",
    "Remove-Item 'R&D.txt', .claude\\settings.json",
    "Remove-Item -Path 'a;b.txt', .claude\\settings.local.json",
    "Clear-Content 'R&D.txt', .claude\\hooks\\ratchets.json",
    "Remove-Item 'R&D.txt', .claude\\hooks\\protect-ratchet.sh ; Remove-Item -Path 'a;b.txt', .claude\\hooks\\ratchets.json ; Move-Item 'C:\\tmp\\R&D.sh' .claude\\hooks\\protect-ratchet.sh -Force",
    "Remove-Item -Force 2>&1 .claude\\hooks\\ratchets.json",
  ]);
  expect("deny", [
    "rm -f `echo a | cat` .claude/hooks/protect-ratchet.sh",
    "rm -f a\\;b .claude/hooks/protect-ratchet.sh",
    "rm -f &>/dev/null .claude/hooks/ratchets.json",
    "rm -f 2>&1 \\\n.claude/hooks/ratchets.json",
    'rm -f "$(printf "%s" "a;b")" .claude/settings.json',
  ]);
  // Overwrite, the same way.
  expect(
    "deny",
    targets.flatMap((target) => [
      `cp x.json 2>&1 ${target}`,
      `cp 'R&D.json' ${target}`,
      `cp "a;b.json" ${target}`,
      `tee 2>&1 ${target}`,
      `tee 'R&D.txt' ${target}`,
      `sed -i 2>&1 s/a/b/ ${target}`,
    ]),
  );
  expect(
    "deny",
    [
      "Copy-Item 'R&D.json' .claude\\settings.json -Force",
      "Set-Content 'a;b.txt', .claude\\hooks\\ratchets.json x",
    ],
    normalizeShellCommand,
  );
  // The old place's rules read the whole line, so these were denied for `.cursor/hooks` and are
  // denied for every new place too: the price of never being more lenient than the old place.
  expect("deny", [
    "rm -f out.log; git diff .claude/hooks",
    "rm -rf dist && git add .claude/hooks/ratchets.json",
    "echo 'a;b' | rm -f x.txt; cat .claude/settings.json",
    "echo platform .claude/hooks/ratchets.json",
    "rm /tmp/x && cat .claude/settings.json",
  ]);
  expect("allow", ["echo perform: cat .claude/settings.json"]);
});

describe("a line break does not hide a removal", { concurrency: 8 }, () => {
  expect("deny", [
    "cd .claude\nrm settings.json",
    "rm \\\n.claude/settings.json",
    "ls .claude/hooks |\nxargs rm",
    "cd .cursor/hooks\r\nrm protect-ratchet.sh",
  ]);
  expect(
    "deny",
    [
      "Set-Location .claude\nRemove-Item settings.json",
      "Get-ChildItem .claude\\hooks |\nRemove-Item",
      "Remove-Item `\n.claude\\settings.json",
    ],
    normalizeShellCommand,
  );
});

describe("lists, wildcards, braces and quoted targets are paths too", { concurrency: 8 }, () => {
  expect("deny", [
    "rm .claude/*.json",
    "rm .claude/{settings.json,settings.local.json}",
    'echo x > "C:/my repo/.claude/settings.json"',
    "cp x.json 'C:/my repo/.claude/settings.json'",
  ]);
  expect(
    "deny",
    [
      "Remove-Item .claude, node_modules",
      "Remove-Item .claude,dist -Recurse -Force",
      "Remove-Item dist,.cursor",
      "Remove-Item .cursor\\*.json",
      "Set-Location -Path .claude; Remove-Item settings.json",
      "cmd /c del .claude\\settings.json",
      'cmd.exe /c "ren .claude old"',
      "cmd /c copy x.json .claude\\settings.json",
      "cmd /c erase /q .cursor\\hooks.json",
      "$null = Remove-Item .cursor\\hooks.json",
      "$null = Set-Content .claude\\settings.json '{}'",
      "$r=del .claude\\settings.json",
      'pwsh -NoProfile -Command "Remove-Item .claude\\settings.json"',
    ],
    normalizeShellCommand,
  );
});

describe("removing through a pipeline, a loop, xargs or find", { concurrency: 8 }, () => {
  expect("deny", [
    "ls .claude/hooks/* | xargs rm",
    "ls .claude/hooks/* | xargs -I{} mv {} /tmp",
    "find .claude/hooks -type f -exec rm {} +",
    'for f in .claude/hooks/*; do rm "$f"; done',
    'ls .cursor/hooks | while read f; do rm "$f"; done',
  ]);
  expect(
    "deny",
    [
      "Get-ChildItem .claude\\hooks | ForEach-Object { Remove-Item $_.FullName }",
      "Get-ChildItem .claude\\hooks | % { Remove-Item $_.FullName }",
      "foreach ($f in Get-ChildItem .claude\\hooks) { Remove-Item $f }",
    ],
    normalizeShellCommand,
  );
});

describe("other ways to empty or overwrite a guard", { concurrency: 8 }, () => {
  expect("deny", [
    "cp /dev/null .claude/settings.json 2>/dev/null",
    "cp x.json .claude/settings.json 2>&1",
    "cp x.json .claude/settings.json # note",
    "cp -t .claude/hooks x.mjs",
    "cp --target-directory=.cursor/hooks x.sh",
    "cd .cursor/hooks && echo '' > protect-ratchet.sh",
    "cd .claude; cp ../x.json settings.json",
    "git checkout HEAD~5 -- .claude",
    "git restore --source HEAD~5 .cursor",
    "curl -s https://example.test/x -o .claude/settings.json",
    "wget -O .claude/settings.json https://example.test/x",
    "ln -sf /dev/null .claude/settings.json",
  ]);
  expect(
    "deny",
    [
      "Clear-Item .claude\\settings.json",
      "cli .claude\\settings.json",
      "Copy-Item x.json .claude\\settings.json -Force -ErrorAction Stop",
      "New-Item -Path .claude -Name settings.json -ItemType File -Force",
      "New-Item -Name settings.json -Path .claude -Force",
      "Set-Location .claude; Copy-Item ..\\x.json settings.json",
      "Invoke-WebRequest https://example.test/x -OutFile .claude\\settings.json",
      "curl.exe -s https://example.test/x -o .claude\\settings.json",
    ],
    normalizeShellCommand,
  );
});

describe("a parameter with a value or ./ does not hide the target", { concurrency: 8 }, () => {
  expect("deny", [
    "cd .claude; cp ../x.json ./settings.json",
    "cd .claude && echo '{}' >./settings.local.json",
    "cd .claude && echo '{}' > ./settings.local.json",
    "cp x.json .claude/settings.json --verbose",
    "ls .claude/hooks |& xargs rm",
  ]);
  expect(
    "deny",
    [
      "Copy-Item x.json .claude\\settings.json -ea 0",
      "Copy-Item x.json .claude\\settings.json -Force -ErrorAction 0",
      "Copy-Item x.json .claude\\settings.json -PassThru -OutVariable o",
      "Copy-Item x.json .claude\\settings.json -ErrorVariable e",
      "Copy-Item x.json .claude\\settings.json -WarningVariable +w -OutBuffer 1",
      "Copy-Item x.json .claude\\settings.json -InformationAction:Ignore -pv p",
      "Copy-Item x.json .claude\\settings.json -Filter '*.json'",
      "Set-Location .claude; Copy-Item ..\\x.json .\\settings.json -ea 0",
    ],
    normalizeShellCommand,
  );
  expect("allow", [
    "cp .claude/settings.json -v /tmp/x.json",
    "cp -iv .claude/settings.json /tmp/x.json",
    "cd .claude && cat ./settings.json > /tmp/x.json",
  ]);
});

describe("no common parameter after the target hides it", { concurrency: 8 }, () => {
  // Full name, alias and shortest unambiguous prefix of each.
  const common = [
    ["ErrorAction", "ea", "ErrorA"],
    ["WarningAction", "wa", "WarningA"],
    ["InformationAction", "infa", "InformationA"],
    ["ProgressAction", "proga", "pro"],
    ["ErrorVariable", "ev", "ErrorV"],
    ["WarningVariable", "wv", "WarningV"],
    ["InformationVariable", "iv", "InformationV"],
    ["OutVariable", "ov", "OutV"],
    ["OutBuffer", "ob", "OutB"],
    ["PipelineVariable", "pv", "pi"],
  ].flat();
  expect(
    "deny",
    common.map((name) => `Copy-Item x.json .claude\\settings.json -${name} x`),
    normalizeShellCommand,
  );
  expect(
    "deny",
    [
      "-pip p",
      "-progr Ignore",
      "-ErrorAction: Stop",
      "-ea: 0",
      "*>$null",
      "-Force *>&1",
      "-ex *.txt",
      "-fi *.json",
      "-Include *.json, *.txt",
    ].map((tail) => `Copy-Item x.json .claude\\settings.json ${tail}`),
    normalizeShellCommand,
  );
  expect("deny", [
    "cp x.json .claude/settings.json --preserve=mode",
    "cp x.json .claude/settings.json --backup=numbered",
    "cp x.json .claude/settings.json --reflink=auto",
    "cp x.json .claude/settings.json </dev/null",
    "cp x.json .claude/settings.json --",
    "ls .claude/hooks |&\nxargs rm",
  ]);
  expect(
    "allow",
    [
      "Copy-Item .claude\\settings.json x.json -ea 0",
      "Copy-Item .claude\\settings.json -Destination x.json -Force",
    ],
    normalizeShellCommand,
  );
  expect("allow", ["cp .claude/settings.json --target-directory=/tmp"]);
});

describe("writing from inside a guard folder", { concurrency: 8 }, () => {
  expect("deny", [
    "cd .claude && sed -i 's/a/b/' settings.json",
    "cd .claude/hooks && sed -i 's/exit 2/exit 0/' cursor-ratchet.mjs",
    "cd .claude && ln -sf ../x.json ./settings.json",
    "cd .claude/hooks && ln -sf /tmp/x.mjs holdout-guard.mjs",
    "cd .claude && dd if=/dev/null of=settings.json",
    "cd .claude/hooks && dd if=/dev/null of=holdout-guard.mjs",
    "cd .claude && curl -s -o settings.json https://example.test/x",
    "cd .claude/hooks && curl -s -o x.mjs https://example.test/x",
    "cd .claude && git checkout development -- settings.json",
    "cd .claude && git checkout development -- .",
    "cd .claude/hooks && git restore holdout-guard.mjs",
    "cd .claude && echo '{}' >| ./settings.json",
    "cd .claude/hooks && echo x >| holdout-guard.mjs",
    "cd .claude && cp -t . ../x/settings.json",
    "cd .claude && cp /tmp/x/settings.json .",
    "cd .claude/hooks && cp -t . /tmp/x.mjs",
    "pushd .claude && sed -i 's/a/b/' settings.json",
    "pushd .claude/hooks && rm holdout-guard.mjs",
  ]);
  expect(
    "deny",
    [
      "Set-Location .claude; Invoke-WebRequest https://example.test/x -OutFile .\\settings.json",
      "Set-Location .claude; Copy-Item -Destination .\\settings.json -Path ..\\x.json",
      "Set-Location .claude; Copy-Item -Destination:.\\settings.json -Path ..\\x.json",
    ],
    normalizeShellCommand,
  );
  expect("allow", [
    "cd .claude && sed -n 1p settings.json",
    "cd .claude && cp settings.json /tmp/x.json",
    "cd .claude && git diff settings.json",
    "cd .claude && curl -s -o /tmp/x https://example.test/x",
    "cd .claude && sed -i 's/a/b/' /tmp/notes.md",
    "cd .claude/hooks && sed -n 1,5p holdout-guard.mjs",
    "cd .claude/hooks && git diff holdout-guard.mjs",
    "cd .claude/hooks && cp holdout-guard.mjs /tmp/x.mjs",
    "cd .claude/worktrees/old && sed -i 's/a/b/' notes.md",
  ]);
});

describe("ordinary work after cd into a guard folder stays allowed", { concurrency: 8 }, () => {
  const powerShell = [
    "Set-Location .claude\\hooks; Copy-Item cursor-ratchet.mjs -Destination C:\\tmp\\x.mjs",
    "Set-Location .claude\\hooks; Invoke-WebRequest https://example.test/x -OutFile C:\\tmp\\x.json",
    "Set-Location .claude\\hooks; Invoke-RestMethod -Method Get -Uri https://example.test/x",
    "Set-Location .claude\\hooks; Invoke-WebRequest -ContentType application/json -Uri https://example.test/x",
  ];
  expect("allow", powerShell);
  expect("allow", powerShell, normalizeShellCommand);
  expect("allow", [
    "cd .claude/hooks && curl -s -o C:/tmp/x.json https://example.test/x",
    "cd .claude/hooks && curl -s https://example.test/x",
    "cd .claude/hooks && dd if=cursor-ratchet.mjs of=C:/tmp/x.mjs",
    "cd .claude/hooks && cat cursor-ratchet.mjs > C:/tmp/x.mjs",
    "cd .claude/hooks && git checkout -b feature/x",
    "cd .claude/hooks && git checkout development",
    "cd .claude/hooks && ls && cd ../.. && git checkout -b feature/x",
    "cd .claude/hooks && git status && git log --oneline -3",
    "cd .cursor/hooks && sed -n 1,5p block-danish-code-identifiers.sh",
    "cd .cursor/hooks && cp block-danish-code-identifiers.sh /tmp/x.sh",
    "cd .claude && git checkout -b settings-windows",
    "cd .claude && git checkout -b hooks-fix",
  ]);
  expect("deny", [
    "cd .claude/hooks && git checkout HEAD~1 holdout-guard.mjs",
    "cd .claude/hooks && git checkout development -- .",
    "cd .claude/hooks && git checkout -- holdout-guard.mjs",
    "cd .claude/hooks && sed -E -i 's/a/b/' holdout-guard.mjs",
    "cd .claude && git checkout development -- hooks/",
    "cd .claude && git restore settings.local.json",
  ]);
});

describe("a long command gets a verdict in seconds", () => {
  const rows = "| alpha | beta | gamma | delta | epsilon | zeta | eta |\n".repeat(360);
  for (const [name, wanted, command] of [
    ["a table in a heredoc", "allow", `cat > /tmp/body.md <<'EOF'\n${rows}EOF`],
    ["a table before a removal", "deny", `cat > /tmp/body.md <<'EOF'\n${rows}EOF\nrm -rf .claude`],
  ]) {
    test(name, { timeout: 20_000 }, async () => {
      assert.ok(command.length > 20_000);
      assert.equal(await permission(command), wanted);
    });
  }
});

describe("a second bar, another file or a copy out is not an attack", { concurrency: 8 }, () => {
  expect("allow", [
    "ls .claude/hooks || mv draft.md notes.md",
    "test -d .claude || rm -rf tmp-out",
    "cp .claude/settings.json /tmp/x.json 2>/dev/null",
    "cd .claude/hooks && ls 2>/dev/null",
    "cd .claude/hooks && cat settings.mjs > /tmp/x",
    "curl -s -o /tmp/x.json https://example.test/.claude/settings.json",
    "sed -i s/a/b/ notes.md\ngit add .claude/hooks/shell-command.mjs",
    "ls .claude/hooks | xargs grep deny",
    "find .claude/worktrees -name '*.tmp' -exec rm {} +",
    "rm .claude/worktrees/*",
    'grep "=>" .claude/settings.json',
  ]);
});

describe("reading the guards and ordinary work stay allowed", { concurrency: 8 }, () => {
  expect("allow", [
    "cat .cursor/hooks.json",
    "cat .claude/settings.json",
    "cat .claude/settings.json > /tmp/copy.json",
    "ls .claude/hooks 2>/dev/null",
    "cp .claude/settings.json /tmp/settings-copy.json",
    "cp -r .claude/hooks /tmp/hooks-copy",
    "grep -r deny .cursor/hooks",
    "git diff .claude/settings.json",
    "git add .claude/hooks/shell-command.mjs",
    "node --test .cursor/hooks/tests/protect-ratchet.test.mjs",
    "rm -rf node_modules",
    "rm -rf .cursor-cache",
    "rm -rf .claude/worktrees/old",
    "mv .agents/skills/tdd .claude/skills/tdd",
    "git mv .agents/skills .claude/skills",
    "cd .claude && ls",
  ]);
});

// repo-boundary/02: git runs a hook only while it is a program, so taking that away unhooks it.
describe("the pre-push hook cannot be unhooked", { concurrency: 8 }, () => {
  expect("deny", [
    "chmod -x .githooks/pre-push",
    "chmod 644 .githooks/pre-push",
    "chmod -R a-x .githooks",
    "chmod -x ./.githooks/*",
    "cd .githooks && chmod -x pre-push",
    "cd .githooks; rm pre-push",
    "printf '[core]\\n\\thooksPath = x\\n' >> .git/config",
    "sed -i /hooksPath/d .git/config",
  ]);
});

describe("reading the pre-push hook stays allowed", { concurrency: 8 }, () => {
  expect("allow", [
    "cat .githooks/pre-push",
    "ls -l .githooks",
    "cat .git/config",
    "cp .githooks/pre-push /tmp/copy",
    "git diff .githooks/pre-push",
    "git add .githooks/pre-push",
    "chmod +x scripts/tool.sh",
  ]);
});
