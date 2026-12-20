// Electron main process: renders README preview frames from the real themes.
//   electron scripts/theme-previews/capture.js <outDir> <fps> <seconds> [themeId ...]
// Writes <outDir>/<themeId>/0000.png ... (1280x720, 2x supersampled).
const { app, BrowserWindow } = require("electron");
const fs = require("node:fs");
const path = require("node:path");

// Fail fast: an uncaught error in an Electron main process otherwise opens a
// modal dialog and the capture hangs.
process.on("uncaughtException", (error) => {
  console.error(error);
  process.exit(1);
});

const [outDir, fpsArg, secondsArg, ...only] = process.argv.slice(2);
const fps = Number(fpsArg);
const seconds = Number(secondsArg);
const WARMUP_SECONDS = 10;   // let mist settle, frost grow and layouts finish building
const SIM_HZ = 60;

const themes = JSON.parse(fs.readFileSync(path.join(__dirname, "themes.json"), "utf8").replace(/^\uFEFF/, ""));
delete themes._comment;
const ids = only.length ? only : Object.keys(themes);

app.commandLine.appendSwitch("force-device-scale-factor", "1");

app.whenReady().then(async () => {
  try {
    const win = new BrowserWindow({
      show: false,
      width: 1300,
      height: 760,
      webPreferences: { backgroundThrottling: false, contextIsolation: true, sandbox: true }
    });
    for (const id of ids) {
      await win.loadFile(path.join(__dirname, "harness.html"));
      const dir = path.join(outDir, id);
      fs.rmSync(dir, { recursive: true, force: true });
      fs.mkdirSync(dir, { recursive: true });
      await win.webContents.executeJavaScript(
        `previewHarness.init(${JSON.stringify(id)}, ${JSON.stringify(themes[id])}); previewHarness.warmup(${WARMUP_SECONDS});`
      );
      const stepsPerFrame = Math.round(SIM_HZ / fps);
      const total = Math.round(seconds * fps);
      for (let i = 0; i < total; i++) {
        const url = await win.webContents.executeJavaScript(`previewHarness.frame(${stepsPerFrame})`);
        fs.writeFileSync(path.join(dir, String(i).padStart(4, "0") + ".png"), Buffer.from(url.split(",")[1], "base64"));
      }
      console.log(`captured ${id}: ${total} frames`);
    }
    app.exit(0);
  } catch (error) {
    console.error(error);
    app.exit(1);
  }
});
