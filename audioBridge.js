const { app } = require("electron");
const { spawn } = require("child_process");
const fs = require("fs");
const path = require("path");
const { StringDecoder } = require("string_decoder");

const LEVEL_BAND_KEYS = ["bass", "mids", "highs"];

// Returns { bass, mids, highs } clamped to [0, 1] when the helper sent all three
// as finite numbers, otherwise undefined (older helpers send only "value").
function parseLevelBands(message) {
  if (!message || typeof message !== "object") {
    return undefined;
  }
  const bands = {};
  for (const key of LEVEL_BAND_KEYS) {
    const raw = message[key];
    if (typeof raw !== "number" || !Number.isFinite(raw)) {
      return undefined;
    }
    bands[key] = Math.max(0, Math.min(1, raw));
  }
  return bands;
}

const MAX_MEDIA_STR_LEN = 256;

function parseMediaMessage(message) {
  if (!message || message.type !== "media") {
    return null;
  }

  const active = Boolean(message.active);
  const title = typeof message.title === "string" ? message.title.trim().slice(0, MAX_MEDIA_STR_LEN) : "";
  const artist = typeof message.artist === "string" ? message.artist.trim().slice(0, MAX_MEDIA_STR_LEN) : "";
  const album = typeof message.album === "string" ? message.album.trim().slice(0, MAX_MEDIA_STR_LEN) : "";
  const sourceApp = typeof message.sourceApp === "string" ? message.sourceApp.trim().slice(0, MAX_MEDIA_STR_LEN) : "";
  const status = message.status === "playing" || message.status === "paused" ? message.status : "stopped";
  const positionMs = Number.isFinite(message.positionMs) ? Math.max(0, Math.round(message.positionMs)) : 0;
  const durationMs = Number.isFinite(message.durationMs) ? Math.max(0, Math.round(message.durationMs)) : 0;
  const updatedAtMs = Number.isFinite(message.updatedAtMs) ? Math.round(message.updatedAtMs) : Date.now();

  return {
    active: active && title.length > 0 && status !== "stopped",
    title,
    artist,
    album,
    sourceApp,
    status,
    positionMs,
    durationMs,
    updatedAtMs
  };
}

function createAudioBridge(sendLevel, onStatusChange = () => {}, sendColors = () => {}, sendMedia = () => {}) {
  let helperProcess = null;

  let helperStatus = {
    mode: "simulated",
    reason: "Helper not started yet."
  };

  let lastStatusUpdate = 0;

  let retryCount = 0;
  const MAX_IMMEDIATE_RETRIES = 3;
  const MAX_TOTAL_RETRIES = 10;
  const INITIAL_RETRY_DELAY = 2000; // 2 seconds
  const MAX_RETRY_DELAY = 30000; // 30 seconds
  const RECOVERY_CHECK_INTERVAL = 60000; // 1 minute
  const SUCCESS_RESET_THRESHOLD = 30000; // Reset retry count after 30s of success

  let helperReady = false;
  let stdoutBuffer = "";
  const MAX_STDOUT_BUFFER_BYTES = 64 * 1024;
  // How many consecutive overflows before we kill and restart the helper
  const MAX_OVERFLOW_COUNT = 3;
  let overflowCount = 0;
  let isStopping = false;
  let recoveryTimer = null;
  let retryTimer = null;
  let successStartTime = null;
  const commandChannels = {
    "wallpaper-enabled": { desired: false, lastSent: null, alwaysSync: true, touched: true },
    "media-enabled": { desired: false, lastSent: null, alwaysSync: false, touched: false },
    "bottom-windows": { desired: [], lastSent: null, alwaysSync: false, touched: false }
  };
  let lastValidStdoutTime = 0;

  function valuesEqual(a, b) {
    if (a === b) return true;
    if (Array.isArray(a) && Array.isArray(b)) {
      return a.length === b.length && a.every((val, idx) => val === b[idx]);
    }
    return false;
  }

  function cloneValue(val) {
    return Array.isArray(val) ? [...val] : val;
  }

  function syncCommandChannel(type) {
    const channel = commandChannels[type];
    if (!channel || (!channel.alwaysSync && !channel.touched) || valuesEqual(channel.lastSent, channel.desired)) {
      return;
    }

    const processStdin = helperProcess && helperProcess.stdin;
    if (
      !processStdin ||
      processStdin.destroyed ||
      processStdin.writable === false ||
      processStdin.writableEnded
    ) {
      return;
    }

    const sentValue = cloneValue(channel.desired);
    const payload = JSON.stringify({
      type,
      value: sentValue
    }) + "\n";

    try {
      channel.lastSent = sentValue;
      processStdin.write(payload, (error) => {
        if (
          error &&
          helperProcess &&
          helperProcess.stdin === processStdin &&
          valuesEqual(channel.lastSent, sentValue)
        ) {
          channel.lastSent = null;
        }
      });
    } catch {
      channel.lastSent = null;
    }
  }

  function syncAllCommandChannels() {
    for (const type of Object.keys(commandChannels)) {
      syncCommandChannel(type);
    }
  }

  function resetAllCommandChannels() {
    for (const channel of Object.values(commandChannels)) {
      channel.lastSent = null;
    }
  }

  function setColorMode(mode) {
    commandChannels["wallpaper-enabled"].desired = mode === "wallpaper";
    syncCommandChannel("wallpaper-enabled");
  }

  function setMediaEnabled(enabled) {
    commandChannels["media-enabled"].touched = true;
    commandChannels["media-enabled"].desired = Boolean(enabled);
    syncCommandChannel("media-enabled");
  }

  function setBottomWindows(hwndList) {
    const normalized = Array.isArray(hwndList)
      ? hwndList.map((h) => String(h || "").trim()).filter(Boolean)
      : [];
    commandChannels["bottom-windows"].touched = true;
    commandChannels["bottom-windows"].desired = normalized;
    syncCommandChannel("bottom-windows");
  }

  function updateStatus(nextStatus) {
    if (
      helperStatus.mode === nextStatus.mode &&
      helperStatus.reason === nextStatus.reason
    ) {
      return false;
    }

    helperStatus = nextStatus;
    onStatusChange(helperStatus);
    return true;
  }

  function findHelperBinary() {
    const appPath = app.getAppPath();

    const candidates = [
      // process.resourcesPath is only defined inside a packaged Electron app
      ...(process.resourcesPath
        ? [path.join(process.resourcesPath, "audio-helper", "Paraline.AudioBridge.exe")]
        : []),
      path.join(appPath, "build", "audio-helper", "Paraline.AudioBridge.exe"),
      path.join(appPath, "audio-helper", "bin", "Release", "net8.0-windows10.0.19041.0", "win-x64", "publish", "Paraline.AudioBridge.exe"),
      path.join(appPath, "audio-helper", "bin", "Debug", "net8.0-windows10.0.19041.0", "Paraline.AudioBridge.exe"),
      path.join(appPath, "audio-helper", "bin", "Release", "net8.0-windows10.0.19041.0", "Paraline.AudioBridge.exe"),
      path.join(appPath, "audio-helper", "bin", "Release", "net8.0-windows", "win-x64", "publish", "Paraline.AudioBridge.exe"),
      path.join(appPath, "audio-helper", "bin", "Debug", "net8.0-windows", "Paraline.AudioBridge.exe"),
      path.join(appPath, "audio-helper", "bin", "Release", "net8.0-windows", "Paraline.AudioBridge.exe")
    ];

    return candidates.find((p) => fs.existsSync(p)) || null;
  }

  function start() {
    const helperBinary = findHelperBinary();

    if (!helperBinary) {
      updateStatus({
        mode: "simulated",
        reason:
          "Audio capture helper not found.\n" +
          "- Build C# helper first\n" +
          "- Or run npm run build:helper"
      });
      return;
    }

    if (helperProcess) {
      try {
        helperProcess.kill();
      } catch {
        // Ignore teardown errors on stale process.
      }
      helperProcess = null;
    }

    isStopping = false;
    helperReady = false;
    stdoutBuffer = "";
    overflowCount = 0;

    const proc = spawn(helperBinary, [], {
      windowsHide: true,
      stdio: ["pipe", "pipe", "pipe"]
    });
    helperProcess = proc;
    const stdoutDecoder = new StringDecoder("utf8");

    resetAllCommandChannels();
    if (proc.stdin && typeof proc.stdin.on === "function") {
      const processStdin = proc.stdin;
      processStdin.on("error", () => {
        if (helperProcess === proc && proc.stdin === processStdin) {
          resetAllCommandChannels();
        }
      });
    }
    syncAllCommandChannels();

    proc.stdout.on("data", (chunk) => {
      if (helperProcess !== proc) return;
      stdoutBuffer += Buffer.isBuffer(chunk) ? stdoutDecoder.write(chunk) : String(chunk);

      if (stdoutBuffer.length > MAX_STDOUT_BUFFER_BYTES) {
        stdoutBuffer = "";
        overflowCount++;
        console.warn(
          `[AudioBridge] stdout buffer overflow #${overflowCount} — buffer cleared (${MAX_STDOUT_BUFFER_BYTES} bytes exceeded).`
        );

        // Downgrade status immediately so tray/UI reflects the stall
        helperReady = false;
        successStartTime = null;
        updateStatus({
          mode: "simulated",
          reason:
            `Audio helper stdout overflowed (${overflowCount}/${MAX_OVERFLOW_COUNT}). ` +
            "Audio levels stalled — attempting recovery."
        });

        if (overflowCount >= MAX_OVERFLOW_COUNT) {
          // Too many consecutive overflows — kill the helper and let the
          // existing exit handler schedule a reconnect.
          console.error(
            `[AudioBridge] ${MAX_OVERFLOW_COUNT} consecutive overflows — restarting helper.`
          );
          overflowCount = 0;
          if (helperProcess) {
            helperProcess.kill();
          }
        }

        return;
      }

      // A valid chunk resets the consecutive overflow counter
      overflowCount = 0;

      const lines = stdoutBuffer.split(/\r?\n/);
      stdoutBuffer = lines.pop() || "";

      for (const line of lines) {
        if (!line.trim()) continue;

        try {
          const message = JSON.parse(line);
          lastValidStdoutTime = Date.now();

          if (!helperReady || helperStatus.mode !== "helper") {
            helperReady = true;
            retryCount = 0;
            successStartTime = Date.now();
            clearRecoveryTimer();

            updateStatus({
              mode: "helper",
              reason: "C# helper process connected."
            });
          } else {
            // Reset retry count if helper has been stable
            resetRetryCountOnSuccess();
          }

          if (message.type === "level" && typeof message.value === "number") {
            // value stays the first argument; bands are an optional second one.
            sendLevel(message.value, parseLevelBands(message));
          } else if (message.type === "colors" && Array.isArray(message.value)) {
            sendColors(message.value);
          } else if (message.type === "media") {
            const media = parseMediaMessage(message);
            if (media) {
              sendMedia(media);
            }
          }
        } catch {
          console.warn("Invalid helper message received");
        }
      }
    });

    proc.stderr.on("data", (chunk) => {
      if (helperProcess !== proc) return;
      const errorMessage = chunk.toString().trim();
      console.error(errorMessage);

      // If valid audio frames are actively streaming, do not degrade capture status for background stderr logs
      if (Date.now() - lastValidStdoutTime < 1000) {
        return;
      }

      const now = Date.now();

      if (now - lastStatusUpdate < 1000) return;

      lastStatusUpdate = now;

      updateStatus({
        mode: "helper-error",
        reason:
          "Audio helper error: " +
          (errorMessage || "unknown error")
      });
    });

    proc.on("error", (err) => {
      if (helperProcess !== proc) return;
      helperProcess = null;
      console.error("Failed to spawn audio helper process:", err);
      updateStatus({
        mode: "helper-error",
        reason: `Failed to spawn audio helper: ${err.message}`
      });
      if (!isStopping) {
        scheduleRetry(INITIAL_RETRY_DELAY);
      }
    });

    proc.on("exit", (code) => {
      stdoutDecoder.end();
      if (helperProcess !== proc) {
        return;
      }
      helperProcess = null;

      if (isStopping) {
        clearRecoveryTimer();
        return;
      }

      retryCount++;

      // Calculate exponential backoff delay
      const delay = calculateRetryDelay(retryCount);

      if (retryCount <= MAX_IMMEDIATE_RETRIES) {
        // Immediate retries with exponential backoff
        updateStatus({
          mode: "reconnecting",
          reason: `Helper crashed. Restarting ${retryCount}/${MAX_IMMEDIATE_RETRIES} (retrying in ${Math.round(delay/1000)}s)`
        });

        scheduleRetry(delay);

        return;
      }

      if (retryCount <= MAX_TOTAL_RETRIES) {
        // Extended recovery mode
        updateStatus({
          mode: "reconnecting",
          reason: `Helper crashed. Extended recovery mode (${retryCount}/${MAX_TOTAL_RETRIES}). Next retry in ${Math.round(delay/1000)}s`
        });

        scheduleRetry(delay);

        return;
      }

      // Permanent failure - schedule periodic recovery attempts
      updateStatus({
        mode: "simulated",
        reason:
          `Audio helper stopped permanently (exit ${code}).\n` +
          `Max retry limit reached (${MAX_TOTAL_RETRIES} attempts).\n` +
          "Will attempt recovery every minute."
      });

      // Schedule periodic recovery attempts
      scheduleRecovery();
    });
  }

  function scheduleRetry(delay) {
    clearRetryTimer();

    retryTimer = setTimeout(() => {
      retryTimer = null;

      if (!isStopping) {
        start();
      }
    }, delay);
  }

  function stop() {
    isStopping = true;
    clearRetryTimer();
    clearRecoveryTimer();
    if (retryTimer) {
      clearTimeout(retryTimer);
      retryTimer = null;
    }
    
    if (helperProcess) {
      helperProcess.kill();
      helperProcess = null;
    }

    helperReady = false;
    successStartTime = null;
    lastValidStdoutTime = 0;

    updateStatus({
      mode: "simulated",
      reason: "Helper stopped."
    });
  }

  function getStatus() {
    return helperStatus;
  }

  function calculateRetryDelay(attemptNumber) {
    return Math.min(
      INITIAL_RETRY_DELAY * Math.pow(2, attemptNumber - 1),
      MAX_RETRY_DELAY
    );
  }

  function scheduleRecovery() {
    clearRecoveryTimer();

    recoveryTimer = setTimeout(() => {
      if (isStopping) {
        return;
      }

      retryCount = 0; // Reset retry count for recovery attempt
      start();
    }, RECOVERY_CHECK_INTERVAL);
  }

  function clearRecoveryTimer() {
    if (recoveryTimer) {
      clearTimeout(recoveryTimer);
      recoveryTimer = null;
    }
  }

  function clearRetryTimer() {
    if (retryTimer) {
      clearTimeout(retryTimer);
      retryTimer = null;
    }
  }

  function resetRetryCountOnSuccess() {
    if (retryCount > 0 && successStartTime && Date.now() - successStartTime > SUCCESS_RESET_THRESHOLD) {
      retryCount = 0;
      console.log("Helper stable for 30s, reset retry count");
    }
  }

  function restart() {
    stop();
    isStopping = false;
    start();
  }

  return {
    start,
    stop,
    restart,
    getStatus,
    setColorMode,
    setMediaEnabled,
    setBottomWindows
  };
}

module.exports = {
  createAudioBridge,
  parseLevelBands,
  parseMediaMessage,
  /**
   * Exported for unit testing only.
   * Creates a self-contained stdout-chunk handler that can be driven without
   * spawning an Electron process.  Returns { handleChunk, getOverflowCount }.
   */
  _createStdoutHandler({
    maxBytes = 64 * 1024,
    maxOverflows = 3,
    onOverflow = () => {},
    onKill = () => {},
    onLine = () => {}
  } = {}) {
    let buf = "";
    let overflowCount = 0;

    function handleChunk(chunk) {
      buf += chunk.toString();

      if (buf.length > maxBytes) {
        buf = "";
        overflowCount++;
        onOverflow(overflowCount, maxOverflows);

        if (overflowCount >= maxOverflows) {
          overflowCount = 0;
          onKill();
        }
        return;
      }

      // Valid chunk — reset counter
      overflowCount = 0;

      const lines = buf.split(/\r?\n/);
      buf = lines.pop() || "";
      for (const line of lines) {
        if (line.trim()) onLine(line);
      }
    }

    return {
      handleChunk,
      getOverflowCount: () => overflowCount,
      reset: () => { buf = ""; overflowCount = 0; }
    };
  }
};
