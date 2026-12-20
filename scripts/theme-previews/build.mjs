// Builds the animated README previews for the themes in themes.json from the
// real desktop theme code.
//
//   node scripts/theme-previews/build.mjs            (all themes in themes.json)
//   node scripts/theme-previews/build.mjs polaris    (just one)
//
// 1. capture.js runs each theme in a hidden Electron window (60 Hz simulation,
//    synthetic music) and saves 2x supersampled card frames.
// 2. This script downsizes them to 640x360, crossfades the tail into the head
//    so the loop has no visible jump, and writes previews/<id>-preview.webp.
// Needs the root devDependencies (electron) and landing/node_modules (sharp).
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "../..");
const require = createRequire(import.meta.url);
const sharp = require(path.join(root, "landing/node_modules/sharp"));
const electron = require(path.join(root, "node_modules/electron"));

const FPS = 20;
const LOOP_SECONDS = 6;      // length of the finished loop
const FADE_SECONDS = 1;      // tail rendered past the loop and blended into its start
const W = 640;
const H = 360;
const QUALITY = Number(process.env.PREVIEW_QUALITY || 82);

// --encode-only reuses frames from a previous --keep-frames run (for tuning the encoder).
const args = process.argv.slice(2);
const encodeOnly = args.includes("--encode-only");
const keepFrames = args.includes("--keep-frames") || encodeOnly;
const only = args.filter((arg) => !arg.startsWith("--"));
const framesDir = path.join(os.tmpdir(), "paraline-theme-previews");
const themes = JSON.parse(fs.readFileSync(path.join(here, "themes.json"), "utf8").replace(/^\uFEFF/, ""));
delete themes._comment;
const ids = only.length ? only : Object.keys(themes);

if (!encodeOnly) {
  const capture = spawnSync(electron, [path.join(here, "capture.js"), framesDir, String(FPS), String(LOOP_SECONDS + FADE_SECONDS), ...ids], {
    stdio: "inherit",
    timeout: 15 * 60 * 1000
  });
  if (capture.status !== 0) process.exit(capture.status ?? 1);
}

const loopFrames = LOOP_SECONDS * FPS;
const fadeFrames = FADE_SECONDS * FPS;

for (const id of ids) {
  const dir = path.join(framesDir, id);
  const files = fs.readdirSync(dir).filter((f) => f.endsWith(".png")).sort();
  if (files.length < loopFrames + fadeFrames) throw new Error(`${id}: expected ${loopFrames + fadeFrames} frames, got ${files.length}`);

  const raw = [];
  for (const file of files) {
    raw.push(await sharp(path.join(dir, file)).resize(W, H, { kernel: "lanczos3" }).ensureAlpha().raw().toBuffer());
  }

  // out(t) = render(t) for t >= fade; before that, blend from render(t + loop)
  // into render(t). The last frame (render(loop - 1)) then leads straight into
  // out(0) = render(loop), so the loop is continuous.
  const frameBytes = W * H * 4;
  const sheet = Buffer.alloc(frameBytes * loopFrames);
  for (let i = 0; i < loopFrames; i++) {
    const target = sheet.subarray(i * frameBytes, (i + 1) * frameBytes);
    if (i >= fadeFrames) {
      raw[i].copy(target);
      continue;
    }
    const mix = i / fadeFrames;
    const a = raw[i + loopFrames];
    const b = raw[i];
    for (let p = 0; p < frameBytes; p++) target[p] = Math.round(a[p] + (b[p] - a[p]) * mix);
  }

  const outFile = path.join(root, "previews", `${id}-preview.webp`);
  await sharp(sheet, { raw: { width: W, height: H * loopFrames, channels: 4, pageHeight: H } })
    .webp({
      quality: QUALITY,
      alphaQuality: 90,
      effort: 6,
      smartSubsample: true,
      smartDeblock: true,
      // Encode every frame whole. The default min-size mode re-encodes only the
      // changed rectangles, which shows as blocky patches in soft gradients.
      minSize: false,
      mixed: false,
      loop: 0,
      delay: new Array(loopFrames).fill(1000 / FPS)
    })
    .toFile(outFile);
  console.log(`wrote previews/${id}-preview.webp (${(fs.statSync(outFile).size / 1024).toFixed(0)} KB)`);
}
if (!keepFrames) fs.rmSync(framesDir, { recursive: true, force: true });
