/** harness-v2/43: the publish command's logic, with a replaced `gh` and `ffmpeg` that keep state. */
import "./offline-github.mjs";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, extname, join } from "node:path";
import { after, describe, test } from "node:test";
import { encodePng } from "../e2e/png.mjs";
import { contentTypeOf, imageWidth } from "../lib/evidence-files.mjs";
import {
  checkGhVersion,
  evidenceMarker,
  extractAttachments,
  findStamp,
  hasMarker,
  MIN_GH_VERSION,
  publishEvidence,
  STAMP_FILE,
} from "../lib/publish-evidence.mjs";

const HEAD = "1234567890abcdef1234567890abcdef12345678";
const OTHER_HEAD = "fedcba0987654321fedcba0987654321fedcba09";
const PUBLIC_REPO = "Org/public";
const PRIVATE_REPO = "Org/private";
const asset = (uuid) => `https://github.com/user-attachments/assets/${uuid}`;

const png = (width, height = 4) =>
  encodePng({ width, height, data: Buffer.alloc(width * height * 4, 200) });

/** A GitHub and an ffmpeg that remember what they were asked, so a second run can be judged. */
function makeWorld(options = {}) {
  const world = {
    ghVersion: "2.106.1",
    ghInstalled: true,
    signedIn: true,
    hasFfmpeg: true,
    prHead: HEAD,
    privateRepos: new Set([PRIVATE_REPO]),
    comments: new Map(),
    assets: new Map(),
    calls: [],
    deleted: [],
    nextId: 100,
    ffmpegBytes: undefined,
    hideAssets: false,
    tamper: undefined,
    render: undefined,
    postFails: false,
    deleteFails: false,
    patchFails: false,
    ...options,
  };
  const out = (text) => ({ code: 0, stdout: Buffer.from(text), stderr: "" });
  const fail = (stderr, code = 1) => ({ code, stdout: Buffer.alloc(0), stderr });
  const listOf = (repo, number) => {
    const key = `${repo}#${number}`;
    if (!world.comments.has(key)) {
      world.comments.set(key, []);
    }
    return world.comments.get(key);
  };
  world.commentsOn = (repo, number) => listOf(repo, number);
  world.commentCalls = () =>
    world.calls.filter((c) => c[0] === "gh" && c[2] === "comment").map((c) => c.slice(1));
  world.ffmpegRuns = () => world.calls.filter((c) => c[0] === "ffmpeg" && c[1] !== "-version");

  world.run = async (cmd, args) => {
    world.calls.push([cmd, ...args]);
    if (cmd === "ffmpeg") {
      if (!world.hasFfmpeg) {
        return { ...fail("ENOENT", 127), missing: true };
      }
      if (args[0] === "-version") {
        return out("ffmpeg version 7.0\n");
      }
      const input = readFileSync(args[args.indexOf("-i") + 1]);
      const output = args.at(-1);
      if (args.includes("libx264")) {
        writeFileSync(
          output,
          Buffer.alloc(world.ffmpegBytes ?? Math.max(1000, input.length >> 3), 7),
        );
      } else {
        writeFileSync(
          output,
          world.ffmpegBytes ? Buffer.alloc(world.ffmpegBytes, 9) : png(1000, 2),
        );
      }
      return out("");
    }
    if (cmd !== "gh") {
      return fail(`unexpected command ${cmd}`, 127);
    }
    if (!world.ghInstalled) {
      return { ...fail("ENOENT", 127), missing: true };
    }
    const [a, b] = args;
    if (a === "--version") {
      return out(`gh version ${world.ghVersion} (2026-12-04)\nhttps://x\n`);
    }
    if (a === "auth" && b === "status") {
      return world.signedIn
        ? out("Logged in\n")
        : fail("You are not logged into any GitHub hosts.");
    }
    const repo = args[args.indexOf("--repo") + 1];
    if (a === "pr" && b === "view") {
      return out(`${world.prHead}\n`);
    }
    if (a === "api" && /^repos\/[^/]+\/[^/]+$/.test(b)) {
      return out(world.privateRepos.has(b.slice("repos/".length)) ? "true\n" : "false\n");
    }
    const list = /^repos\/([^/]+\/[^/]+)\/issues\/(\d+)\/comments$/.exec(b ?? "");
    if (a === "api" && list) {
      return out(JSON.stringify([listOf(list[1], list[2])]));
    }
    const path = args.find((arg) => /^repos\//.test(arg)) ?? "";
    const one = /^repos\/([^/]+\/[^/]+)\/issues\/comments\/(\d+)$/.exec(path);
    if (a === "api" && one) {
      if (args.includes("DELETE")) {
        if (world.deleteFails) {
          return fail("HTTP 403: Must have admin rights to Repository.");
        }
        world.deleted.push(Number(one[2]));
        for (const [key, items] of world.comments) {
          world.comments.set(
            key,
            items.filter((c) => String(c.id) !== one[2]),
          );
        }
        return out("");
      }
      const found = [...world.comments.values()].flat().find((c) => String(c.id) === one[2]);
      if (args.includes("PATCH")) {
        if (world.patchFails) {
          return fail("HTTP 500");
        }
        const body = args.find((arg) => arg.startsWith("body="))?.slice("body=".length);
        if (!found || body === undefined) {
          return fail("Not Found (HTTP 404)");
        }
        found.body = body;
        return out(JSON.stringify(found));
      }
      return found ? out(JSON.stringify(found)) : fail("Not Found (HTTP 404)");
    }
    if (a === "api" && args.includes("--include")) {
      const url = args.at(-1);
      let found = world.assets.get(url);
      if (!found || world.hideAssets) {
        return fail("gh: Not Found (HTTP 404)");
      }
      if (world.tamper) {
        found = world.tamper(found, url);
      }
      return {
        code: 0,
        stdout: Buffer.concat([
          Buffer.from(`HTTP/2.0 ${found.status ?? 200} OK\r\nContent-Type: ${found.type}\r\n\r\n`),
          found.data,
        ]),
        stderr: "",
      };
    }
    if ((a === "pr" || a === "issue") && b === "comment") {
      if (world.postFails) {
        return fail("HTTP 502");
      }
      const number = args[2];
      const body = args[args.indexOf("--body") + 1];
      const parts = [body];
      for (let i = 0; i < args.length; i++) {
        if (args[i] !== "--attach") {
          continue;
        }
        const path = args[i + 1];
        const name = basename(path);
        const url = asset(`uuid-${world.assets.size + 1}`);
        world.assets.set(url, { data: readFileSync(path), type: contentTypeOf(name) });
        const stem = name.replace(extname(name), "");
        const image = contentTypeOf(name).startsWith("image/");
        parts.push(
          world.render ? world.render({ name, url, image }) : image ? `![${stem}](${url})` : url,
        );
      }
      const id = world.nextId++;
      const place = a === "pr" ? "pull" : "issues";
      const html_url = `https://github.com/${repo}/${place}/${number}#issuecomment-${id}`;
      listOf(repo, number).push({ id, html_url, body: parts.join("\n\n") });
      return out(`${html_url}\n`);
    }
    return fail(`unexpected gh call: ${args.join(" ")}`);
  };
  return world;
}

const dirs = [];
after(() => {
  for (const dir of dirs) {
    rmSync(dir, { recursive: true, force: true });
  }
});

/** Files in a folder stamped with the head they were made from. */
function makeFiles(specs, { stamp = HEAD } = {}) {
  const dir = mkdtempSync(join(tmpdir(), "evidence-test-"));
  dirs.push(dir);
  const paths = [];
  for (const [name, data] of Object.entries(specs)) {
    const path = join(dir, name);
    writeFileSync(path, data);
    paths.push(path);
  }
  if (stamp) {
    writeFileSync(join(dir, STAMP_FILE), `${stamp}\n`);
  }
  return { dir, paths };
}

function setup(options) {
  const world = makeWorld(options);
  const logs = [];
  const errors = [];
  const deps = {
    run: world.run,
    log: (line) => logs.push(line),
    error: (line) => errors.push(line),
    platform: "win32",
  };
  const input = (files, over = {}) => ({
    ticket: "harness-v2/43",
    pr: 7,
    head: HEAD,
    surface: "web",
    holdsRealPeopleData: false,
    files,
    repo: PUBLIC_REPO,
    privateRepo: PRIVATE_REPO,
    privateIssue: 9,
    ...over,
  });
  return { world, logs, errors, deps, input, text: () => [...logs, ...errors].join("\n") };
}

describe("gh version", () => {
  test("2.99.0 is the first accepted version, compared as numbers", () => {
    assert.equal(MIN_GH_VERSION, "2.99.0");
    for (const ok of ["2.99.0", "2.99.1", "2.100.0", "2.106.1", "3.0.0"]) {
      assert.equal(checkGhVersion(`gh version ${ok} (2026-12-04)\nhttps://x`), null, ok);
    }
    for (const old of ["2.98.9", "2.9.0", "2.60.1", "1.99.9"]) {
      assert.match(
        checkGhVersion(`gh version ${old} (2025-01-01)`),
        new RegExp(old.replaceAll(".", "\\.")),
        old,
      );
    }
  });

  test("text that holds no version is a problem", () => {
    assert.match(checkGhVersion("something else"), /version/);
    assert.match(checkGhVersion(""), /version/);
  });
});

describe("markers and attachments in text", () => {
  test("a marker names the kind, the pull request and the full head", () => {
    const marker = evidenceMarker({ kind: "evidence", pr: 7, head: HEAD });
    assert.match(marker, /^<!--.*-->$/);
    assert.ok(marker.includes(HEAD));
    const found = hasMarker([{ body: `${marker}\nmore` }], {
      kind: "evidence",
      pr: 7,
      head: HEAD,
    });
    assert.equal(found, true);
  });

  test("a marker that is not the first line of a comment is a quote, not our comment", () => {
    const key = { kind: "evidence", pr: 7, head: HEAD };
    const quoted = [{ body: `someone wrote:\n${evidenceMarker(key)}\nmore` }];
    assert.equal(hasMarker(quoted, key), false);
  });

  test("a marker of another kind, pull request or head does not match", () => {
    const comments = [{ body: evidenceMarker({ kind: "evidence", pr: 7, head: HEAD }) }];
    assert.equal(hasMarker(comments, { kind: "pointer", pr: 7, head: HEAD }), false);
    assert.equal(hasMarker(comments, { kind: "evidence", pr: 8, head: HEAD }), false);
    assert.equal(hasMarker(comments, { kind: "evidence", pr: 7, head: OTHER_HEAD }), false);
    assert.equal(hasMarker(comments, { kind: "evidence", pr: 70, head: HEAD }), false);
    const plain = [{ body: "no marker" }, { body: null }];
    assert.equal(hasMarker(plain, { kind: "evidence", pr: 7, head: HEAD }), false);
  });

  test("attachments are read in order with how each is shown", () => {
    const body = [
      "intro",
      `![shot one](${asset("aaa")})`,
      asset("bbb"),
      `[a link](${asset("ccc")})`,
      `<img src="${asset("ddd")}" width="300">`,
      `<video src="${asset("eee")}"></video>`,
      "![elsewhere](https://example.com/x.png)",
    ].join("\n\n");
    assert.deepEqual(
      extractAttachments(body).map(({ url, shownAs }) => [url, shownAs]),
      [
        [asset("aaa"), "image"],
        [asset("bbb"), "player"],
        [asset("ccc"), "link"],
        [asset("ddd"), "image"],
        [asset("eee"), "player"],
      ],
    );
  });

  test("a URL inside a sentence is not a player", () => {
    const [found] = extractAttachments(`see ${asset("zzz")} for more`);
    assert.equal(found.shownAs, "link");
  });
});

describe("the head stamp", () => {
  test("is found in the file's folder and in a folder above it", () => {
    const { dir, paths } = makeFiles({ "a.png": png(10) });
    assert.equal(findStamp(paths[0]), HEAD);
    mkdirSync(join(dir, "nested", "deeper"), { recursive: true });
    assert.equal(findStamp(join(dir, "nested", "deeper", "b.png")), HEAD);
  });

  test("is null when no folder up the path holds one, or it is not a full head", () => {
    const { paths } = makeFiles({ "a.png": png(10) }, { stamp: null });
    assert.equal(findStamp(paths[0]), null);
    const bad = makeFiles({ "a.png": png(10) }, { stamp: "abc123" });
    assert.equal(findStamp(bad.paths[0]), null);
  });
});

describe("tools are checked before anything is posted", () => {
  test("a gh older than 2.99.0 is named with how to update, and nothing is posted", async () => {
    const t = setup({ ghVersion: "2.98.0" });
    const { paths } = makeFiles({ "a.png": png(500) });
    const result = await publishEvidence(t.input(paths), t.deps);
    assert.equal(result.exit, 3);
    assert.match(t.text(), /2\.98\.0/);
    assert.match(t.text(), /2\.99\.0/);
    assert.match(t.text(), /winget upgrade|brew upgrade/);
    assert.equal(t.world.commentCalls().length, 0);
  });

  test("a gh that is not signed in says to run gh auth login", async () => {
    const t = setup({ signedIn: false });
    const { paths } = makeFiles({ "a.png": png(500) });
    const result = await publishEvidence(t.input(paths), t.deps);
    assert.equal(result.exit, 3);
    assert.match(t.text(), /gh auth login/);
    assert.equal(t.world.commentCalls().length, 0);
  });

  test("a missing gh is named with where to install it", async () => {
    const t = setup({ ghInstalled: false });
    const { paths } = makeFiles({ "a.png": png(500) });
    const result = await publishEvidence(t.input(paths), t.deps);
    assert.equal(result.exit, 3);
    assert.match(t.text(), /gh is not installed/);
    assert.match(t.text(), /winget install GitHub.cli/);
  });

  test("a missing ffmpeg is named with the install command of the machine, when a recording needs it", async () => {
    for (const [platform, hint] of [
      ["win32", /winget install/],
      ["darwin", /brew install ffmpeg/],
      ["linux", /apt/],
    ]) {
      const t = setup({ hasFfmpeg: false });
      t.deps.platform = platform;
      const { paths } = makeFiles({ "rec.mp4": Buffer.alloc(5000, 1) });
      const result = await publishEvidence(t.input(paths), t.deps);
      assert.equal(result.exit, 3, platform);
      assert.match(t.text(), /ffmpeg/, platform);
      assert.match(t.text(), hint, platform);
      assert.equal(t.world.commentCalls().length, 0);
    }
  });

  test("ffmpeg is not needed for an image that already fits", async () => {
    const t = setup({ hasFfmpeg: false });
    const { paths } = makeFiles({ "a.png": png(600) });
    const result = await publishEvidence(t.input(paths), t.deps);
    assert.equal(result.exit, 0, t.text());
  });

  test("an image that has to be scaled needs ffmpeg too", async () => {
    const t = setup({ hasFfmpeg: false });
    const { paths } = makeFiles({ "a.png": png(1600) });
    const result = await publishEvidence(t.input(paths), t.deps);
    assert.equal(result.exit, 3);
    assert.match(t.text(), /ffmpeg/);
  });

  test("every problem is listed together", async () => {
    const t = setup({ ghVersion: "2.50.0", hasFfmpeg: false });
    const { paths } = makeFiles({ "rec.mp4": Buffer.alloc(5000, 1) });
    await publishEvidence(t.input(paths), t.deps);
    assert.match(t.text(), /2\.50\.0/);
    assert.match(t.text(), /ffmpeg/);
  });
});

describe("the head", () => {
  test("a head that is not the pull request's current head is refused and nothing is posted", async () => {
    const t = setup({ prHead: OTHER_HEAD });
    const { paths } = makeFiles({ "a.png": png(500) });
    const result = await publishEvidence(t.input(paths), t.deps);
    assert.equal(result.exit, 4);
    assert.match(t.text(), /head/);
    assert.ok(t.text().includes(OTHER_HEAD.slice(0, 7)));
    assert.equal(t.world.commentCalls().length, 0);
  });

  test("files made from another head are refused and named", async () => {
    const t = setup();
    const { paths } = makeFiles({ "old-shot.png": png(500) }, { stamp: OTHER_HEAD });
    const result = await publishEvidence(t.input(paths), t.deps);
    assert.equal(result.exit, 4);
    assert.match(t.text(), /old-shot\.png/);
    assert.equal(t.world.commentCalls().length, 0);
  });

  test("a mix of right and wrong files posts none", async () => {
    const t = setup();
    const good = makeFiles({ "good.png": png(500) });
    const bad = makeFiles({ "bad.png": png(500) }, { stamp: OTHER_HEAD });
    const result = await publishEvidence(t.input([...good.paths, ...bad.paths]), t.deps);
    assert.equal(result.exit, 4);
    assert.match(t.text(), /bad\.png/);
    assert.equal(t.world.commentCalls().length, 0);
  });

  test("a file with no stamp is refused, saying how to stamp it", async () => {
    const t = setup();
    const { paths } = makeFiles({ "loose.png": png(500) }, { stamp: null });
    const result = await publishEvidence(t.input(paths), t.deps);
    assert.equal(result.exit, 4);
    assert.match(t.text(), /loose\.png/);
    assert.match(t.text(), /--stamp/);
    assert.equal(t.world.commentCalls().length, 0);
  });

  test("a head that is not a full commit id is a usage error", async () => {
    const t = setup();
    const { paths } = makeFiles({ "a.png": png(500) });
    for (const head of ["abc123", "", "g".repeat(40), HEAD.toUpperCase()]) {
      const result = await publishEvidence(t.input(paths, { head }), t.deps);
      assert.equal(result.exit, 2, head);
    }
    assert.equal(t.world.calls.length, 0);
  });

  test("two files with the same name are refused: the comment could not tell them apart", async () => {
    const t = setup();
    const one = makeFiles({ "same.png": png(500) });
    const two = makeFiles({ "same.png": png(600) });
    const result = await publishEvidence(t.input([...one.paths, ...two.paths]), t.deps);
    assert.equal(result.exit, 4);
    assert.match(t.text(), /same.png/);
    assert.equal(t.world.commentCalls().length, 0);
  });

  test("no files, or a missing file, is a usage error", async () => {
    const t = setup();
    assert.equal((await publishEvidence(t.input([]), t.deps)).exit, 2);
    const result = await publishEvidence(t.input([join(tmpdir(), "no-such-evidence.png")]), t.deps);
    assert.equal(result.exit, 2);
    assert.match(t.text(), /no-such-evidence\.png/);
  });
});

describe("where it is posted", () => {
  test("a website change is posted on the public pull request, and the private issue is untouched", async () => {
    const t = setup();
    const { paths } = makeFiles({ "home.png": png(600) });
    const result = await publishEvidence(t.input(paths), t.deps);
    assert.equal(result.exit, 0, t.text());
    assert.equal(t.world.commentsOn(PUBLIC_REPO, 7).length, 1);
    assert.equal(t.world.commentsOn(PRIVATE_REPO, 9).length, 0);
    const [call] = t.world.commentCalls();
    assert.deepEqual(call.slice(0, 5), ["pr", "comment", "7", "--repo", PUBLIC_REPO]);
  });

  test("an app change is posted on the private issue, and the public pull request only names that issue", async () => {
    const t = setup();
    const { paths } = makeFiles({
      "kc__flow__01-screen.png": png(600),
      "rec.mp4": Buffer.alloc(5000, 1),
    });
    const result = await publishEvidence(t.input(paths, { surface: "app" }), t.deps);
    assert.equal(result.exit, 0, t.text());
    const privateBody = t.world
      .commentsOn(PRIVATE_REPO, 9)
      .map((c) => c.body)
      .join("\n");
    assert.ok(privateBody.includes("user-attachments"));
    const publicComments = t.world.commentsOn(PUBLIC_REPO, 7);
    assert.equal(publicComments.length, 1);
    const pointer = publicComments[0].body;
    assert.match(pointer, /private issue 9/);
    assert.ok(pointer.includes(HEAD.slice(0, 7)));
    assert.ok(!pointer.includes("user-attachments"));
    assert.ok(!pointer.includes("kc__flow"));
    assert.ok(!pointer.includes("rec.mp4"));
    assert.ok(!pointer.includes(PRIVATE_REPO));
    assert.ok(!/#9\b/.test(pointer), "a bare #9 would link to a public issue");
    const [privatePost] = t.world.commentCalls().filter((c) => c[4] === PRIVATE_REPO);
    assert.deepEqual(privatePost.slice(0, 5), ["issue", "comment", "9", "--repo", PRIVATE_REPO]);
  });

  test("admin, an unknown surface and a case-variant of web all go private", async () => {
    for (const surface of ["admin", "tablet", "Web", ""]) {
      const t = setup();
      const { paths } = makeFiles({ "a.png": png(600) });
      const result = await publishEvidence(t.input(paths, { surface }), t.deps);
      assert.equal(result.exit, 0, `${surface}: ${t.text()}`);
      assert.equal(t.world.commentsOn(PRIVATE_REPO, 9).length, 1, surface);
      const leaked = t.world
        .commentsOn(PUBLIC_REPO, 7)
        .some((c) => c.body.includes("user-attachments"));
      assert.equal(leaked, false, surface);
    }
  });

  test("website evidence that holds real people's data goes private", async () => {
    const t = setup();
    const { paths } = makeFiles({ "a.png": png(600) });
    const result = await publishEvidence(t.input(paths, { holdsRealPeopleData: true }), t.deps);
    assert.equal(result.exit, 0, t.text());
    assert.equal(t.world.commentsOn(PRIVATE_REPO, 9).length, 1);
    const leaked = t.world
      .commentsOn(PUBLIC_REPO, 7)
      .some((c) => c.body.includes("user-attachments"));
    assert.equal(leaked, false);
  });

  test("a private route with no private issue given stops before anything is posted", async () => {
    const t = setup();
    const { paths } = makeFiles({ "a.png": png(600) });
    for (const over of [
      { privateRepo: undefined },
      { privateIssue: undefined },
      { privateRepo: undefined, privateIssue: undefined },
    ]) {
      const result = await publishEvidence(t.input(paths, { surface: "app", ...over }), t.deps);
      assert.equal(result.exit, 2);
      assert.match(t.text(), /private/i);
    }
    assert.equal(t.world.commentCalls().length, 0);
  });

  test("a 'private' repo that is the public repo, or that GitHub says is not private, is refused", async () => {
    const same = setup({ privateRepos: new Set([PRIVATE_REPO, PUBLIC_REPO.toLowerCase()]) });
    const { paths } = makeFiles({ "a.png": png(600) });
    const sameResult = await publishEvidence(
      same.input(paths, { surface: "app", privateRepo: PUBLIC_REPO.toLowerCase() }),
      same.deps,
    );
    assert.equal(sameResult.exit, 4);
    assert.match(same.text(), /is the public repository/);
    assert.equal(same.world.commentCalls().length, 0);

    const open = setup({ privateRepos: new Set() });
    const openResult = await publishEvidence(open.input(paths, { surface: "app" }), open.deps);
    assert.equal(openResult.exit, 4);
    assert.match(open.text(), /not private/);
    assert.equal(open.world.commentCalls().length, 0);
  });
});

describe("files are compressed before upload", () => {
  test("a wide image is scaled to 1000 wide before it is uploaded; a narrow one is sent as it is", async () => {
    const t = setup();
    const narrow = png(500);
    const { paths } = makeFiles({ "wide.png": png(1600), "narrow.png": narrow });
    const result = await publishEvidence(t.input(paths), t.deps);
    assert.equal(result.exit, 0, t.text());
    assert.equal(t.world.ffmpegRuns().length, 1);
    const uploaded = [...t.world.assets.values()].map((a) => a.data);
    assert.equal(uploaded.length, 2);
    const widths = uploaded.map((data) => imageWidth(data, "png")).sort((a, b) => a - b);
    assert.deepEqual(widths, [500, 1000]);
    assert.ok(uploaded.some((data) => data.equals(narrow)));
  });

  test("a recording is encoded without sound as an mp4, whatever it was", async () => {
    const t = setup();
    const { paths } = makeFiles({ "kc__flow.mov": Buffer.alloc(800_000, 3) });
    const result = await publishEvidence(t.input(paths), t.deps);
    assert.equal(result.exit, 0, t.text());
    const [run] = t.world.ffmpegRuns();
    assert.ok(run.includes("-an"));
    assert.ok(run.includes("libx264"));
    const [post] = t.world.commentCalls();
    const attached = post[post.indexOf("--attach") + 1];
    assert.equal(basename(attached), "kc__flow.mp4");
    const [stored] = [...t.world.assets.values()];
    assert.equal(stored.type, "video/mp4");
    assert.ok(stored.data.length < 800_000);
  });

  test("the size before and after is printed for every file", async () => {
    const t = setup();
    const { paths } = makeFiles({ "wide.png": png(1600), "narrow.png": png(500) });
    await publishEvidence(t.input(paths), t.deps);
    const lines = t.logs.join("\n");
    assert.match(lines, /wide\.png: .* -> .*/);
    assert.match(lines, /narrow\.png: .* -> .*/);
  });

  test("a file still over 10 MB after compression fails the command, names the file, and posts nothing", async () => {
    const t = setup({ ffmpegBytes: 10_000_001 });
    const { paths } = makeFiles({
      "fine.png": png(500),
      "huge-recording.mp4": Buffer.alloc(5000, 1),
    });
    const result = await publishEvidence(t.input(paths), t.deps);
    assert.equal(result.exit, 4);
    assert.match(t.text(), /huge-recording\.mp4/);
    assert.match(t.text(), /10 MB/);
    assert.equal(t.world.commentCalls().length, 0);
  });

  test("a file of an unsupported type fails the command and is named; none is left out silently", async () => {
    const t = setup();
    const { paths } = makeFiles({ "a.png": png(500), "notes.txt": Buffer.from("hi") });
    const result = await publishEvidence(t.input(paths), t.deps);
    assert.equal(result.exit, 4);
    assert.match(t.text(), /notes\.txt/);
    assert.equal(t.world.commentCalls().length, 0);
  });
});

describe("the posted evidence", () => {
  test("names the head and the ticket, shows an image inline and a recording as a player, and says it was read back", async () => {
    const t = setup();
    const { paths } = makeFiles({ "home.png": png(600), "flow.mp4": Buffer.alloc(5000, 1) });
    const result = await publishEvidence(t.input(paths), t.deps);
    assert.equal(result.exit, 0, t.text());
    assert.equal(result.status, "published");
    const [comment] = t.world.commentsOn(PUBLIC_REPO, 7);
    assert.ok(comment.body.includes(HEAD));
    assert.ok(comment.body.includes("harness-v2/43"));
    assert.ok(hasMarker([comment], { kind: "evidence", pr: 7, head: HEAD }));
    const shown = extractAttachments(comment.body)
      .map((a) => a.shownAs)
      .sort();
    assert.deepEqual(shown, ["image", "player"]);
    assert.match(t.logs.join("\n"), /read back/i);
    assert.match(t.logs.join("\n"), /issuecomment-/);
  });

  for (const [title, tamper, problem] of [
    [
      "another size",
      (found) => ({ ...found, data: found.data.subarray(0, found.data.length - 1) }),
      /size/,
    ],
    ["another type", (found) => ({ ...found, type: "application/octet-stream" }), /type/],
  ]) {
    test(`an attachment that reads back with ${title} fails the command, is not reported, and the comment is removed`, async () => {
      const t = setup({ tamper });
      const { paths } = makeFiles({ "home.png": png(600) });
      const result = await publishEvidence(t.input(paths), t.deps);
      assert.equal(result.exit, 5);
      assert.notEqual(result.status, "published");
      assert.match(t.text(), problem);
      assert.match(t.text(), /home\.png/);
      assert.deepEqual(t.world.deleted, [100]);
      assert.equal(t.world.commentsOn(PUBLIC_REPO, 7).length, 0);
      assert.ok(!/published/i.test(t.logs.join("\n")));
    });
  }

  test("an attachment that cannot be read back signed in fails the command", async () => {
    const t = setup({ hideAssets: true });
    const { paths } = makeFiles({ "home.png": png(600) });
    const result = await publishEvidence(t.input(paths), t.deps);
    assert.equal(result.exit, 5);
    assert.match(t.text(), /home\.png/);
    assert.match(t.text(), /404|read/);
  });

  test("an attachment GitHub answers with anything but 200 fails the command", async () => {
    const t = setup({ tamper: (found) => ({ ...found, status: 403 }) });
    const { paths } = makeFiles({ "home.png": png(600) });
    const result = await publishEvidence(t.input(paths), t.deps);
    assert.equal(result.exit, 5);
    assert.match(t.text(), /home.png/);
    assert.match(t.text(), /403/);
  });

  test("an image that is posted as a plain link, not shown, fails the command", async () => {
    const t = setup({ render: ({ url }) => `[file](${url})` });
    const { paths } = makeFiles({ "home.png": png(600) });
    const result = await publishEvidence(t.input(paths), t.deps);
    assert.equal(result.exit, 5);
    assert.match(t.text(), /home\.png/);
    assert.match(t.text(), /image/);
  });

  test("a recording that is posted as an image, not a player, fails the command", async () => {
    const t = setup({ render: ({ url }) => `![clip](${url})` });
    const { paths } = makeFiles({ "flow.mp4": Buffer.alloc(5000, 1) });
    const result = await publishEvidence(t.input(paths), t.deps);
    assert.equal(result.exit, 5);
    assert.match(t.text(), /flow\.mp4/);
    assert.match(t.text(), /player/);
  });

  test("a comment that holds fewer attachments than were uploaded fails the command", async () => {
    const t = setup({ render: ({ name }) => `(${name} lost)` });
    const { paths } = makeFiles({ "home.png": png(600) });
    const result = await publishEvidence(t.input(paths), t.deps);
    assert.equal(result.exit, 5);
  });

  test("a post that gh refuses fails the command", async () => {
    const t = setup({ postFails: true });
    const { paths } = makeFiles({ "home.png": png(600) });
    const result = await publishEvidence(t.input(paths), t.deps);
    assert.equal(result.exit, 5);
    assert.match(t.text(), /502/);
  });
});

describe("running twice", () => {
  test("a second run for the same head posts nothing, uploads nothing, and exits 0 saying so", async () => {
    const t = setup();
    const { paths } = makeFiles({ "home.png": png(1600) });
    const first = await publishEvidence(t.input(paths), t.deps);
    assert.equal(first.exit, 0, t.text());
    const comments = t.world.commentCalls().length;
    const ffmpegRuns = t.world.ffmpegRuns().length;
    const assets = t.world.assets.size;
    t.logs.length = 0;
    const second = await publishEvidence(t.input(paths), t.deps);
    assert.equal(second.exit, 0);
    assert.equal(second.status, "already-published");
    assert.match(t.logs.join("\n"), /already/i);
    assert.equal(t.world.commentCalls().length, comments);
    assert.equal(t.world.ffmpegRuns().length, ffmpegRuns);
    assert.equal(t.world.assets.size, assets);
    assert.equal(t.world.commentsOn(PUBLIC_REPO, 7).length, 1);
  });

  test("the private route is also posted once, and the pointer once", async () => {
    const t = setup();
    const { paths } = makeFiles({ "a.png": png(600) });
    await publishEvidence(t.input(paths, { surface: "app" }), t.deps);
    const second = await publishEvidence(t.input(paths, { surface: "app" }), t.deps);
    assert.equal(second.status, "already-published");
    assert.equal(t.world.commentsOn(PRIVATE_REPO, 9).length, 1);
    assert.equal(t.world.commentsOn(PUBLIC_REPO, 7).length, 1);
  });

  test("when the evidence is on the private issue but the pointer is missing, only the pointer is posted", async () => {
    const t = setup();
    const { paths } = makeFiles({ "a.png": png(600) });
    await publishEvidence(t.input(paths, { surface: "app" }), t.deps);
    t.world.comments.set(`${PUBLIC_REPO}#7`, []);
    const before = t.world.assets.size;
    const result = await publishEvidence(t.input(paths, { surface: "app" }), t.deps);
    assert.equal(result.exit, 0, t.text());
    assert.equal(t.world.commentsOn(PRIVATE_REPO, 9).length, 1);
    assert.equal(t.world.commentsOn(PUBLIC_REPO, 7).length, 1);
    assert.equal(t.world.assets.size, before);
  });

  test("a new head is a new post", async () => {
    const t = setup();
    const first = makeFiles({ "a.png": png(600) });
    await publishEvidence(t.input(first.paths), t.deps);
    t.world.prHead = OTHER_HEAD;
    const second = makeFiles({ "a.png": png(600) }, { stamp: OTHER_HEAD });
    const result = await publishEvidence(t.input(second.paths, { head: OTHER_HEAD }), t.deps);
    assert.equal(result.exit, 0, t.text());
    assert.equal(t.world.commentsOn(PUBLIC_REPO, 7).length, 2);
  });

  test("the same head on another pull request is a new post", async () => {
    const t = setup();
    const { paths } = makeFiles({ "a.png": png(600) });
    await publishEvidence(t.input(paths, { surface: "app", pr: 7 }), t.deps);
    const result = await publishEvidence(t.input(paths, { surface: "app", pr: 8 }), t.deps);
    assert.equal(result.exit, 0, t.text());
    assert.equal(t.world.commentsOn(PRIVATE_REPO, 9).length, 2);
  });

  test("a run that failed verification can be run again", async () => {
    const t = setup({ hideAssets: true });
    const { paths } = makeFiles({ "a.png": png(600) });
    assert.equal((await publishEvidence(t.input(paths), t.deps)).exit, 5);
    t.world.hideAssets = false;
    const again = await publishEvidence(t.input(paths), t.deps);
    assert.equal(again.exit, 0, t.text());
    assert.equal(t.world.commentsOn(PUBLIC_REPO, 7).length, 1);
  });
});

describe("a comment that was not verified is never counted as published", () => {
  const KEY = { kind: "evidence", pr: 7, head: HEAD };
  const failedRun = async (t, paths, over = { surface: "app" }) => {
    t.world.tamper = (found) => ({ ...found, data: found.data.subarray(0, found.data.length - 1) });
    t.world.deleteFails = true;
    const first = await publishEvidence(t.input(paths, over), t.deps);
    t.world.tamper = undefined;
    return first;
  };

  test("failed read-back and a delete that is refused: the next run neither reports success nor posts the pointer", async () => {
    const t = setup();
    const { paths } = makeFiles({ "a.png": png(600) });
    const first = await failedRun(t, paths);
    assert.equal(first.exit, 5);
    assert.equal(t.world.commentsOn(PRIVATE_REPO, 9).length, 1, "the comment is still there");
    t.logs.length = 0;
    t.errors.length = 0;
    const second = await publishEvidence(t.input(paths, { surface: "app" }), t.deps);
    assert.notEqual(second.exit, 0, t.text());
    assert.ok(!["published", "already-published"].includes(second.status), second.status);
    assert.equal(t.world.commentsOn(PUBLIC_REPO, 7).length, 0, "no pointer to unverified evidence");
    assert.equal(t.world.commentsOn(PRIVATE_REPO, 9).length, 1, "nothing more was posted");
    assert.match(t.errors.join("\n"), /issuecomment-100/);
    assert.match(t.errors.join("\n"), /delete/i);
    assert.ok(!/published/i.test(t.logs.join("\n")), t.logs.join("\n"));
  });

  test("the same on the public route: the second run exits non-zero and posts nothing more", async () => {
    const t = setup();
    const { paths } = makeFiles({ "a.png": png(600) });
    assert.equal((await failedRun(t, paths, {})).exit, 5);
    const second = await publishEvidence(t.input(paths), t.deps);
    assert.notEqual(second.exit, 0, t.text());
    assert.equal(t.world.commentsOn(PUBLIC_REPO, 7).length, 1);
  });

  test("the leftover comment carries no published marker, only an unverified one", async () => {
    const t = setup();
    const { paths } = makeFiles({ "a.png": png(600) });
    await failedRun(t, paths);
    const [left] = t.world.commentsOn(PRIVATE_REPO, 9);
    assert.equal(hasMarker([left], KEY), false);
    assert.equal(hasMarker([left], { ...KEY, kind: "unverified" }), true);
  });

  test("a verified comment carries the published marker and no unverified one", async () => {
    const t = setup();
    const { paths } = makeFiles({ "a.png": png(600) });
    assert.equal((await publishEvidence(t.input(paths), t.deps)).exit, 0, t.text());
    const [comment] = t.world.commentsOn(PUBLIC_REPO, 7);
    assert.equal(hasMarker([comment], KEY), true);
    assert.equal(hasMarker([comment], { ...KEY, kind: "unverified" }), false);
    assert.equal(extractAttachments(comment.body).length, 1, "the edit kept the attachment");
  });

  test("a comment that quotes the marker in the middle is not a published one: the evidence is posted", async () => {
    const t = setup();
    const { paths } = makeFiles({ "a.png": png(600) });
    t.world.commentsOn(PUBLIC_REPO, 7).push({
      id: 1,
      body: `I saw this:\n${evidenceMarker({ kind: "evidence", pr: 7, head: HEAD })}`,
    });
    const result = await publishEvidence(t.input(paths), t.deps);
    assert.equal(result.exit, 0, t.text());
    assert.equal(result.status, "published");
    assert.equal(t.world.commentsOn(PUBLIC_REPO, 7).length, 2);
  });

  test("when the comment cannot be marked as verified it is treated as not verified: removed, not reported", async () => {
    const t = setup({ patchFails: true });
    const { paths } = makeFiles({ "a.png": png(600) });
    const result = await publishEvidence(t.input(paths), t.deps);
    assert.equal(result.exit, 5);
    assert.notEqual(result.status, "published");
    assert.deepEqual(t.world.deleted, [100]);
    assert.equal(t.world.commentsOn(PUBLIC_REPO, 7).length, 0);
  });
});

describe("what is printed for the session and what may go on the public pull request", () => {
  const SECRET = "SecretOrg/secret-repo";
  const PRIVATE_MARK = "PRIVATE (do not paste on a public pull request): ";
  const SAFE_MARK = "Safe for the public pull request: ";
  const secretish = /SecretOrg|secret-repo|user-attachments|kc__|\.png|\.mp4|issues\/9/;
  const privateSetup = (options) => {
    const t = setup({ privateRepos: new Set([SECRET]), ...options });
    const files = makeFiles({
      "kc__flow__01-screen.png": png(600),
      "rec.mp4": Buffer.alloc(5000, 1),
    });
    const input = (over) => t.input(files.paths, { surface: "app", privateRepo: SECRET, ...over });
    return { t, input };
  };
  const lines = (t) => [...t.logs, ...t.errors];

  test("the private route: every line with private detail is marked, and one safe line is exactly the public pointer", async () => {
    const { t, input } = privateSetup();
    const result = await publishEvidence(input(), t.deps);
    assert.equal(result.exit, 0, t.text());
    const safe = lines(t).filter((line) => line.startsWith(SAFE_MARK));
    assert.equal(safe.length, 1, t.text());
    const pointer = t.world.commentsOn(PUBLIC_REPO, 7)[0];
    assert.ok(
      safe[0].includes(`Visual evidence for head \`${HEAD.slice(0, 7)}\` is on private issue 9.`),
    );
    assert.ok(
      safe[0].includes(`https://github.com/${PUBLIC_REPO}/pull/7#issuecomment-${pointer.id}`),
    );
    assert.ok(!secretish.test(safe[0]), `the safe line leaks: ${safe[0]}`);
    const unmarked = lines(t).filter(
      (line) => secretish.test(line) && !line.startsWith(PRIVATE_MARK),
    );
    assert.deepEqual(unmarked, []);
    assert.ok(
      lines(t).some((line) => line.startsWith(PRIVATE_MARK) && /issuecomment-100/.test(line)),
      "the private link is still shown to the session, marked",
    );
  });

  test("a failure that names the private comment is marked as private too", async () => {
    const { t, input } = privateSetup({
      tamper: (found) => ({ ...found, data: found.data.subarray(0, found.data.length - 1) }),
      deleteFails: true,
    });
    const result = await publishEvidence(input(), t.deps);
    assert.equal(result.exit, 5);
    assert.ok(lines(t).some((line) => /issuecomment-100/.test(line)));
    assert.deepEqual(
      lines(t).filter((line) => secretish.test(line) && !line.startsWith(PRIVATE_MARK)),
      [],
    );
    assert.ok(
      !lines(t).some((line) => line.startsWith(SAFE_MARK)),
      "no safe line when nothing was published",
    );
  });

  test("a refusal that names the private repository is marked as private", async () => {
    const { t, input } = privateSetup({ privateRepos: new Set() });
    const result = await publishEvidence(input(), t.deps);
    assert.equal(result.exit, 4);
    assert.ok(lines(t).some((line) => line.includes(SECRET)));
    assert.deepEqual(
      lines(t).filter((line) => line.includes(SECRET) && !line.startsWith(PRIVATE_MARK)),
      [],
    );
  });

  test("a second run says the safe line again, on both routes, and nothing private", async () => {
    const { t, input } = privateSetup();
    await publishEvidence(input(), t.deps);
    t.logs.length = 0;
    const second = await publishEvidence(input(), t.deps);
    assert.equal(second.status, "already-published");
    const safe = lines(t).filter((line) => line.startsWith(SAFE_MARK));
    assert.equal(safe.length, 1, t.text());
    assert.ok(safe[0].includes("is on private issue 9."));
    assert.ok(!secretish.test(safe[0]), safe[0]);
    const open = setup();
    const { paths } = makeFiles({ "home.png": png(600) });
    await publishEvidence(open.input(paths), open.deps);
    open.logs.length = 0;
    await publishEvidence(open.input(paths), open.deps);
    assert.ok(
      open.logs.some((line) => line.startsWith(SAFE_MARK) && line.includes("issuecomment-")),
    );
  });

  test("the public route prints its public links normally, and the same safe line", async () => {
    const t = setup();
    const { paths } = makeFiles({ "home.png": png(600) });
    const result = await publishEvidence(t.input(paths), t.deps);
    assert.equal(result.exit, 0, t.text());
    const url = `https://github.com/${PUBLIC_REPO}/pull/7#issuecomment-100`;
    assert.ok(t.logs.some((line) => line.includes("Published evidence")));
    assert.ok(t.logs.some((line) => line.includes(url) && !line.startsWith(PRIVATE_MARK)));
    assert.ok(t.logs.some((line) => line.startsWith(SAFE_MARK) && line.includes(url)));
    assert.ok(
      !lines(t).some((line) => line.startsWith(PRIVATE_MARK)),
      "nothing on the public route is private",
    );
  });
});
