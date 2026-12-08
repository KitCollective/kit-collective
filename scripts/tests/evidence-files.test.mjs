import "./offline-github.mjs";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, describe, test } from "node:test";
import { encodePng } from "../e2e/png.mjs";
import {
  checkUploadSize,
  contentTypeOf,
  ffmpegArgs,
  fileKind,
  formatBytes,
  formatSizeLine,
  imageWidth,
  MAX_IMAGE_WIDTH,
  MAX_UPLOAD_BYTES,
  MAX_VIDEO_WIDTH,
  planFile,
  SUPPORTED_EXTENSIONS,
} from "../lib/evidence-files.mjs";

const png = (width, height = 4) =>
  encodePng({ width, height, data: Buffer.alloc(width * height * 4, 255) });

function jpeg(width, height) {
  const app0 = Buffer.from([0xff, 0xe0, 0x00, 0x04, 0x4a, 0x46]);
  const sof = Buffer.alloc(19);
  sof.set([0xff, 0xc0, 0x00, 0x11, 0x08], 0);
  sof.writeUInt16BE(height, 5);
  sof.writeUInt16BE(width, 7);
  return Buffer.concat([Buffer.from([0xff, 0xd8]), app0, sof]);
}

function gif(width, height) {
  const header = Buffer.alloc(10);
  header.write("GIF89a", 0, "ascii");
  header.writeUInt16LE(width, 6);
  header.writeUInt16LE(height, 8);
  return header;
}

function webp(kind, width, height) {
  const body = Buffer.alloc(30);
  body.write("RIFF", 0, "ascii");
  body.writeUInt32LE(22, 4);
  body.write("WEBP", 8, "ascii");
  if (kind === "VP8X") {
    body.write("VP8X", 12, "ascii");
    body.writeUIntLE(width - 1, 24, 3);
    body.writeUIntLE(height - 1, 27, 3);
  } else if (kind === "VP8L") {
    body.write("VP8L", 12, "ascii");
    body[20] = 0x2f;
    body.writeUInt32LE((width - 1) | ((height - 1) << 14), 21);
  } else {
    body.write("VP8 ", 12, "ascii");
    body.set([0x9d, 0x01, 0x2a], 23);
    body.writeUInt16LE(width, 26);
    body.writeUInt16LE(height, 28);
  }
  return body;
}

describe("file kinds", () => {
  test("images and videos are told apart by extension, case-insensitively", () => {
    assert.equal(fileKind("a.png"), "image");
    assert.equal(fileKind("a.JPG"), "image");
    assert.equal(fileKind("a.jpeg"), "image");
    assert.equal(fileKind("a.gif"), "image");
    assert.equal(fileKind("a.webp"), "image");
    assert.equal(fileKind("a.svg"), "image");
    assert.equal(fileKind("a.mp4"), "video");
    assert.equal(fileKind("A.MOV"), "video");
    assert.equal(fileKind("a.webm"), "video");
    assert.equal(fileKind("a.txt"), null);
    assert.equal(fileKind("png"), null);
    assert.equal(fileKind("a.png.exe"), null);
  });

  test("the content type follows the extension, as GitHub sets it on upload", () => {
    assert.equal(contentTypeOf("a.png"), "image/png");
    assert.equal(contentTypeOf("a.JPG"), "image/jpeg");
    assert.equal(contentTypeOf("a.jpeg"), "image/jpeg");
    assert.equal(contentTypeOf("a.gif"), "image/gif");
    assert.equal(contentTypeOf("a.webp"), "image/webp");
    assert.equal(contentTypeOf("a.svg"), "image/svg+xml");
    assert.equal(contentTypeOf("a.mp4"), "video/mp4");
    assert.equal(contentTypeOf("a.mov"), "video/quicktime");
    assert.equal(contentTypeOf("a.webm"), "video/webm");
    assert.equal(contentTypeOf("a.txt"), null);
  });
});

describe("image width", () => {
  test("is read from a PNG, a JPEG, a GIF and the three WebP layouts", () => {
    assert.equal(imageWidth(png(1234), "png"), 1234);
    assert.equal(imageWidth(jpeg(1500, 900), "jpg"), 1500);
    assert.equal(imageWidth(jpeg(640, 480), "jpeg"), 640);
    assert.equal(imageWidth(gif(1100, 50), "gif"), 1100);
    assert.equal(imageWidth(webp("VP8X", 1300, 70), "webp"), 1300);
    assert.equal(imageWidth(webp("VP8L", 1301, 70), "webp"), 1301);
    assert.equal(imageWidth(webp("VP8", 1302, 70), "webp"), 1302);
  });

  test("is unknown for an SVG and for bytes that are not the named format", () => {
    assert.equal(imageWidth(Buffer.from("<svg width='5000'/>"), "svg"), null);
    assert.equal(imageWidth(Buffer.from("not an image"), "png"), null);
    assert.equal(imageWidth(Buffer.alloc(0), "jpg"), null);
    assert.equal(imageWidth(png(10), "gif"), null);
  });
});

describe("the plan for one file", () => {
  test("limits are 1000 px for images and 720 px for recordings", () => {
    assert.equal(MAX_IMAGE_WIDTH, 1000);
    assert.equal(MAX_VIDEO_WIDTH, 720);
    assert.equal(MAX_UPLOAD_BYTES, 10_000_000);
  });

  test("an image at most 1000 wide, and an SVG, are uploaded as they are", () => {
    assert.equal(planFile({ name: "a.png", width: 1000 }).action, "copy");
    assert.equal(planFile({ name: "a.png", width: 390 }).action, "copy");
    assert.equal(planFile({ name: "a.svg", width: null }).action, "copy");
  });

  test("an image wider than 1000, or of unknown width, is scaled down", () => {
    for (const width of [1001, 1170, 3000]) {
      const plan = planFile({ name: "a.png", width });
      assert.equal(plan.action, "scale", String(width));
      assert.equal(plan.outName, "a.png");
    }
    assert.equal(planFile({ name: "a.jpg", width: null }).action, "scale");
    assert.equal(planFile({ name: "a.gif", width: 1200 }).action, "scale");
  });

  test("every recording is re-encoded to an mp4, even one already small", () => {
    for (const name of ["rec.mp4", "rec.mov", "rec.webm", "REC.MP4"]) {
      const plan = planFile({ name, width: null });
      assert.equal(plan.action, "encode", name);
      assert.equal(plan.outName, `${name.split(".")[0]}.mp4`, name);
    }
  });

  test("a file of another type is refused and named", () => {
    const plan = planFile({ name: "notes.txt", width: null });
    assert.equal(plan.action, "refuse");
    assert.match(plan.reason, /notes\.txt/);
    for (const extension of SUPPORTED_EXTENSIONS) {
      assert.match(plan.reason, new RegExp(extension));
    }
  });
});

describe("ffmpeg arguments", () => {
  test("an image is scaled to at most 1000 wide and never enlarged", () => {
    const args = ffmpegArgs(planFile({ name: "a.png", width: 2000 }), "in.png", "out.png");
    assert.deepEqual(args.slice(-1), ["out.png"]);
    assert.ok(args.includes("in.png"));
    const filter = args[args.indexOf("-vf") + 1];
    assert.match(filter, /min\(1000,iw\)/);
    assert.ok(!args.includes("libx264"));
  });

  test("a still is cut to one frame and an animated GIF keeps all of its frames", () => {
    const still = ffmpegArgs(planFile({ name: "a.png", width: 2000 }), "in.png", "out.png");
    assert.ok(still.includes("-frames:v"));
    const animated = ffmpegArgs(planFile({ name: "a.gif", width: 2000 }), "in.gif", "out.gif");
    assert.ok(!animated.includes("-frames:v"));
  });

  test("a recording is H.264, at most 720 wide, with no sound", () => {
    const args = ffmpegArgs(planFile({ name: "a.mov", width: null }), "in.mov", "out.mp4");
    assert.deepEqual(args.slice(-1), ["out.mp4"]);
    assert.ok(args.includes("-an"));
    assert.equal(args[args.indexOf("-c:v") + 1], "libx264");
    assert.equal(args[args.indexOf("-pix_fmt") + 1], "yuv420p");
    assert.match(args[args.indexOf("-vf") + 1], /min\(720,iw\)/);
  });
});

describe("the size limit", () => {
  test("a file of exactly 10 MB passes and one byte more fails, naming the file", () => {
    assert.equal(checkUploadSize({ name: "ok.png", bytes: 10_000_000 }).ok, true);
    const over = checkUploadSize({ name: "big-screen.png", bytes: 10_000_001 });
    assert.equal(over.ok, false);
    assert.match(over.reason, /big-screen\.png/);
    assert.match(over.reason, /10 MB/);
  });

  test("an empty file fails, naming the file", () => {
    const empty = checkUploadSize({ name: "empty.mp4", bytes: 0 });
    assert.equal(empty.ok, false);
    assert.match(empty.reason, /empty\.mp4/);
  });
});

describe("sizes are printed", () => {
  test("bytes are written in decimal units", () => {
    assert.equal(formatBytes(512), "512 B");
    assert.equal(formatBytes(2_345), "2.3 KB");
    assert.equal(formatBytes(2_400_000), "2.4 MB");
  });

  test("a line holds the name and the size before and after", () => {
    const line = formatSizeLine({ name: "kc__x.png", before: 2_400_000, after: 310_000 });
    assert.match(line, /kc__x\.png/);
    assert.match(line, /2\.4 MB/);
    assert.match(line, /310\.0 KB/);
  });
});

/** The real ffmpeg, when this machine has one: the proof that the arguments do what they say. */
const ffmpegBin = process.env.EVIDENCE_TEST_FFMPEG || "ffmpeg";
const hasFfmpeg = spawnSync(ffmpegBin, ["-version"], { stdio: "ignore" }).status === 0;
const real = { skip: hasFfmpeg ? false : "needs ffmpeg on PATH (or EVIDENCE_TEST_FFMPEG)" };

describe("with the real ffmpeg", real, () => {
  const dir = mkdtempSync(join(tmpdir(), "evidence-ffmpeg-"));
  after(() => rmSync(dir, { recursive: true, force: true }));

  const probe = (file) => {
    const result = spawnSync(ffmpegBin, ["-hide_banner", "-i", file], { encoding: "utf8" });
    const text = result.stderr;
    const video = /Video: (\w+).*?, (\d+)x(\d+)/.exec(text);
    return {
      codec: video?.[1],
      width: Number(video?.[2]),
      height: Number(video?.[3]),
      hasAudio: /Audio:/.test(text),
    };
  };
  const run = (args) => execFileSync(ffmpegBin, ["-y", "-loglevel", "error", ...args]);

  test("a phone-sized recording with sound becomes H.264, 720 wide, without sound", () => {
    const source = join(dir, "phone.mov");
    run([
      ...["-f", "lavfi", "-i", "testsrc=size=1170x2532:rate=10:duration=1"],
      ...["-f", "lavfi", "-i", "sine=frequency=440:duration=1"],
      ...["-pix_fmt", "yuv420p", "-shortest", source],
    ]);
    assert.equal(probe(source).hasAudio, true);
    const plan = planFile({ name: "phone.mov", width: null });
    const out = join(dir, plan.outName);
    run(ffmpegArgs(plan, source, out));
    const result = probe(out);
    assert.equal(result.codec, "h264");
    assert.equal(result.width, 720);
    assert.equal(result.height % 2, 0);
    assert.equal(result.hasAudio, false);
    assert.ok(statSync(out).size < statSync(source).size);
  });

  test("a small recording with an odd width is not enlarged and is encodable", () => {
    const source = join(dir, "small.mp4");
    run([
      ...["-f", "lavfi", "-i", "testsrc=size=400x300:rate=10:duration=1"],
      ...["-pix_fmt", "yuv420p", source],
    ]);
    const plan = planFile({ name: "small.mp4", width: null });
    const out = join(dir, "small-out", plan.outName);
    mkdirSync(join(dir, "small-out"));
    run(ffmpegArgs(plan, source, out));
    const result = probe(out);
    assert.equal(result.codec, "h264");
    assert.equal(result.width, 400);
  });

  test("a 2000 px PNG becomes 1000 wide and a 600 px PNG is left alone by the plan", () => {
    const source = join(dir, "wide.png");
    writeFileSync(source, png(2000, 10));
    const plan = planFile({ name: "wide.png", width: imageWidth(readFileSync(source), "png") });
    assert.equal(plan.action, "scale");
    const out = join(dir, "wide-out.png");
    run(ffmpegArgs(plan, source, out));
    assert.equal(imageWidth(readFileSync(out), "png"), 1000);
    assert.equal(planFile({ name: "n.png", width: 600 }).action, "copy");
  });
});
