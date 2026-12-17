/**
 * audioBridge.test.js
 *
 * Tests for the stdout overflow logic in audioBridge.js.
 * Uses the exported _createStdoutHandler factory so no Electron mocking is needed.
 */

const test = require("node:test");
const assert = require("node:assert");
const { EventEmitter } = require("node:events");

// _createStdoutHandler is a pure factory — no Electron, spawn, or fs involved.
// We need to stub 'electron' so the top-level require in audioBridge.js doesn't crash.
const Module = require("module");
const orig = Module.prototype.require;
const realFs = orig.call(module, "fs");
const realChildProcess = orig.call(module, "child_process");
let fakeHelperExists = false;
let fakeSpawn = null;

Module.prototype.require = function (id) {
  if (id === "electron") return { app: { getAppPath: () => "/fake" } };
  if (id === "fs") {
    return new Proxy(realFs, {
      get(target, prop) {
        if (prop === "existsSync") {
          return (...args) => fakeHelperExists || target.existsSync(...args);
        }

        return target[prop];
      }
    });
  }
  if (id === "child_process") {
    return new Proxy(realChildProcess, {
      get(target, prop) {
        if (prop === "spawn") {
          return (...args) => fakeSpawn ? fakeSpawn(...args) : target.spawn(...args);
        }

        return target[prop];
      }
    });
  }

  return orig.apply(this, arguments);
};

const { createAudioBridge, parseLevelBands, parseMediaMessage, _createStdoutHandler } = require("../audioBridge");

const MAX_BYTES = 64 * 1024;        // mirrors audioBridge default
const BIG = Buffer.alloc(MAX_BYTES + 1, "x");   // always triggers overflow
const SMALL = Buffer.from(JSON.stringify({ type: "level", value: 0.5 }) + "\n");

function createFakeHelperProcess({ writable = true, destroyed = false, writableEnded = false } = {}) {
  const proc = new EventEmitter();
  const stdin = new EventEmitter();
  const writes = [];

  stdin.writable = writable;
  stdin.destroyed = destroyed;
  stdin.writableEnded = writableEnded;
  stdin.write = (payload, callback) => {
    writes.push(payload);
    if (callback) callback(null);
    return true;
  };

  proc.stdin = stdin;
  proc.stdout = new EventEmitter();
  proc.stderr = new EventEmitter();
  proc.kill = () => {
    proc.killed = true;
  };
  proc.writes = writes;
  return proc;
}

// ---------------------------------------------------------------------------
// Test 1 — single overflow calls onOverflow and NOT onKill
// ---------------------------------------------------------------------------
test("_createStdoutHandler - first overflow calls onOverflow, not onKill", () => {
  let overflowCalls = 0;
  let killCalls = 0;

  const h = _createStdoutHandler({
    maxBytes: MAX_BYTES,
    maxOverflows: 3,
    onOverflow: () => overflowCalls++,
    onKill:     () => killCalls++
  });

  h.handleChunk(BIG);

  assert.strictEqual(overflowCalls, 1, "onOverflow should be called once");
  assert.strictEqual(killCalls,     0, "onKill must NOT be called on first overflow");
  assert.strictEqual(h.getOverflowCount(), 1, "overflowCount should be 1");
});

// ---------------------------------------------------------------------------
// Test 2 — reaching maxOverflows calls onKill and resets counter to 0
// ---------------------------------------------------------------------------
test("_createStdoutHandler - 3 consecutive overflows call onKill and reset count", () => {
  let killCalls = 0;

  const h = _createStdoutHandler({
    maxBytes: MAX_BYTES,
    maxOverflows: 3,
    onKill: () => killCalls++
  });

  h.handleChunk(BIG);   // overflow #1
  h.handleChunk(BIG);   // overflow #2
  h.handleChunk(BIG);   // overflow #3 → kill

  assert.strictEqual(killCalls, 1, "onKill should fire exactly once at overflow #3");
  assert.strictEqual(h.getOverflowCount(), 0, "overflowCount must reset to 0 after kill");
});

// ---------------------------------------------------------------------------
// Test 3 — valid chunk resets overflowCount to 0
// ---------------------------------------------------------------------------
test("_createStdoutHandler - valid chunk resets overflow counter", () => {
  const h = _createStdoutHandler({ maxBytes: MAX_BYTES, maxOverflows: 3 });

  h.handleChunk(BIG);   // overflow #1
  assert.strictEqual(h.getOverflowCount(), 1);

  h.handleChunk(SMALL); // valid data → reset
  assert.strictEqual(h.getOverflowCount(), 0, "Valid data should reset overflow counter to 0");
});

// ---------------------------------------------------------------------------
// Test 4 — valid lines are delivered to onLine, not silently dropped
// ---------------------------------------------------------------------------
test("_createStdoutHandler - valid JSON lines reach onLine callback", () => {
  const lines = [];
  const h = _createStdoutHandler({ maxBytes: MAX_BYTES, onLine: (l) => lines.push(l) });

  const payload = Buffer.from(
    JSON.stringify({ type: "level", value: 0.8 }) + "\n" +
    JSON.stringify({ type: "level", value: 0.3 }) + "\n"
  );
  h.handleChunk(payload);

  assert.strictEqual(lines.length, 2, "Both JSON lines should reach onLine");
  assert.ok(lines[0].includes("0.8"));
  assert.ok(lines[1].includes("0.3"));
});

// ---------------------------------------------------------------------------
// Test 5 — reset() clears buffer and overflowCount
// ---------------------------------------------------------------------------
test("_createStdoutHandler - reset() clears state", () => {
  const h = _createStdoutHandler({ maxBytes: MAX_BYTES, maxOverflows: 3 });

  h.handleChunk(BIG);   // overflowCount = 1
  h.reset();

  assert.strictEqual(h.getOverflowCount(), 0, "reset() should clear overflowCount");

  // After reset, the buffer should be empty so a valid small chunk is processed
  const lines = [];
  const h2 = _createStdoutHandler({ maxBytes: MAX_BYTES, onLine: (l) => lines.push(l) });
  h2.handleChunk(BIG);
  h2.reset();
  h2.handleChunk(SMALL);
  assert.strictEqual(lines.length, 1, "After reset, valid chunk should produce a line");
});

// ---------------------------------------------------------------------------
// Test 6 - stop() clears a pending crash retry timer
// ---------------------------------------------------------------------------
test("createAudioBridge - stop clears pending retry timer", () => {
  const originalSetTimeout = global.setTimeout;
  const originalClearTimeout = global.clearTimeout;
  const scheduledTimers = [];
  const spawnedProcesses = [];

  global.setTimeout = (callback, delay) => {
    const timer = { callback, delay, cleared: false };
    scheduledTimers.push(timer);
    return timer;
  };

  global.clearTimeout = (timer) => {
    if (timer) timer.cleared = true;
  };

  fakeHelperExists = true;
  fakeSpawn = () => {
    const proc = new EventEmitter();
    proc.stdout = new EventEmitter();
    proc.stderr = new EventEmitter();
    proc.kill = () => {
      proc.killed = true;
    };
    spawnedProcesses.push(proc);
    return proc;
  };

  try {
    const bridge = createAudioBridge(() => {});

    bridge.start();
    assert.strictEqual(spawnedProcesses.length, 1, "start() should spawn the helper once");

    spawnedProcesses[0].emit("exit", 1);
    assert.strictEqual(scheduledTimers.length, 1, "helper exit should schedule one retry");
    assert.strictEqual(scheduledTimers[0].cleared, false, "retry should be pending before stop()");

    bridge.stop();
    assert.strictEqual(scheduledTimers[0].cleared, true, "stop() should clear the pending retry");

    scheduledTimers[0].callback();
    assert.strictEqual(
      spawnedProcesses.length,
      1,
      "cleared retry callback must not restart the helper after stop()"
    );
  } finally {
    global.setTimeout = originalSetTimeout;
    global.clearTimeout = originalClearTimeout;
    fakeHelperExists = false;
    fakeSpawn = null;
  }
});

test("createAudioBridge - sends and deduplicates wallpaper polling state", () => {
  const spawnedProcesses = [];
  fakeHelperExists = true;
  fakeSpawn = () => {
    const proc = createFakeHelperProcess();
    spawnedProcesses.push(proc);
    return proc;
  };

  try {
    const bridge = createAudioBridge(() => {});

    assert.doesNotThrow(() => bridge.setColorMode("manual"));
    bridge.setColorMode("wallpaper");
    bridge.start();

    assert.deepStrictEqual(spawnedProcesses[0].writes, [
      '{"type":"wallpaper-enabled","value":true}\n'
    ]);

    bridge.setColorMode("wallpaper");
    bridge.setColorMode("manual");
    bridge.setColorMode("system");
    bridge.setColorMode("wallpaper");

    assert.deepStrictEqual(spawnedProcesses[0].writes, [
      '{"type":"wallpaper-enabled","value":true}\n',
      '{"type":"wallpaper-enabled","value":false}\n',
      '{"type":"wallpaper-enabled","value":true}\n'
    ]);
  } finally {
    fakeHelperExists = false;
    fakeSpawn = null;
  }
});

test("createAudioBridge - defaults unknown modes to disabled", () => {
  fakeHelperExists = true;
  const proc = createFakeHelperProcess();
  fakeSpawn = () => proc;

  try {
    const bridge = createAudioBridge(() => {});
    bridge.setColorMode("adaptive");
    bridge.setColorMode("unexpected");
    bridge.start();

    assert.deepStrictEqual(proc.writes, [
      '{"type":"wallpaper-enabled","value":false}\n'
    ]);
  } finally {
    fakeHelperExists = false;
    fakeSpawn = null;
  }
});

test("createAudioBridge - replays the latest state after helper restart", () => {
  const originalSetTimeout = global.setTimeout;
  const originalClearTimeout = global.clearTimeout;
  const scheduledTimers = [];
  const spawnedProcesses = [];

  global.setTimeout = (callback, delay) => {
    const timer = { callback, delay, cleared: false };
    scheduledTimers.push(timer);
    return timer;
  };
  global.clearTimeout = (timer) => {
    if (timer) timer.cleared = true;
  };
  fakeHelperExists = true;
  fakeSpawn = () => {
    const proc = createFakeHelperProcess();
    spawnedProcesses.push(proc);
    return proc;
  };

  try {
    const bridge = createAudioBridge(() => {});
    bridge.setColorMode("wallpaper");
    bridge.start();
    spawnedProcesses[0].emit("exit", 1);
    scheduledTimers[0].callback();

    assert.strictEqual(spawnedProcesses.length, 2);
    assert.deepStrictEqual(spawnedProcesses[1].writes, [
      '{"type":"wallpaper-enabled","value":true}\n'
    ]);
  } finally {
    global.setTimeout = originalSetTimeout;
    global.clearTimeout = originalClearTimeout;
    fakeHelperExists = false;
    fakeSpawn = null;
  }
});

test("createAudioBridge - closed helper stdin does not throw", () => {
  fakeHelperExists = true;
  const proc = createFakeHelperProcess({ writable: false, writableEnded: true });
  fakeSpawn = () => proc;

  try {
    const bridge = createAudioBridge(() => {});
    assert.doesNotThrow(() => bridge.start());
    assert.doesNotThrow(() => bridge.setColorMode("wallpaper"));
    assert.doesNotThrow(() => proc.stdin.emit("error", new Error("closed")));
    assert.deepStrictEqual(proc.writes, []);
  } finally {
    fakeHelperExists = false;
    fakeSpawn = null;
  }
});

test("createAudioBridge - synchronous stdin write failure does not throw", () => {
  fakeHelperExists = true;
  const proc = createFakeHelperProcess();
  proc.stdin.write = () => {
    throw new Error("broken pipe");
  };
  fakeSpawn = () => proc;

  try {
    const bridge = createAudioBridge(() => {});
    assert.doesNotThrow(() => bridge.start());
    assert.doesNotThrow(() => bridge.setColorMode("wallpaper"));
  } finally {
    fakeHelperExists = false;
    fakeSpawn = null;
  }
});

test("createAudioBridge - level and colors stdout messages remain unchanged", () => {
  const levels = [];
  const colors = [];
  fakeHelperExists = true;
  const proc = createFakeHelperProcess();
  fakeSpawn = () => proc;

  try {
    const bridge = createAudioBridge(
      (value) => levels.push(value),
      () => {},
      (value) => colors.push(value)
    );
    bridge.start();
    proc.stdout.emit("data", Buffer.from(
      '{"type":"level","value":0.75}\n' +
      '{"type":"colors","value":["#111111","#222222","#333333"]}\n'
    ));

    assert.deepStrictEqual(levels, [0.75]);
    assert.deepStrictEqual(colors, [["#111111", "#222222", "#333333"]]);
  } finally {
    fakeHelperExists = false;
    fakeSpawn = null;
  }
});

test("createAudioBridge - restart kills old helper and spawns a new one", () => {
  fakeHelperExists = true;
  const proc1 = createFakeHelperProcess();
  const proc2 = createFakeHelperProcess();
  let spawnCount = 0;
  fakeSpawn = () => {
    spawnCount++;
    return spawnCount === 1 ? proc1 : proc2;
  };

  try {
    const bridge = createAudioBridge(() => {});
    bridge.start();
    assert.strictEqual(spawnCount, 1);
    assert.strictEqual(proc1.killed, undefined);

    bridge.restart();
    assert.strictEqual(proc1.killed, true);
    assert.strictEqual(spawnCount, 2);
    bridge.stop();
    assert.strictEqual(proc2.killed, true);
  } finally {
    fakeHelperExists = false;
    fakeSpawn = null;
  }
});

test("createAudioBridge - ignores stderr logs when valid stdout is actively streaming", () => {
  fakeHelperExists = true;
  const proc = createFakeHelperProcess();
  fakeSpawn = () => proc;

  try {
    const bridge = createAudioBridge(() => {});
    bridge.start();

    // Stream a valid level
    proc.stdout.emit("data", Buffer.from('{"type":"level","value":0.44}\n'));
    assert.strictEqual(bridge.getStatus().mode, "helper");

    // Emit diagnostic/background stderr log while streaming is active
    proc.stderr.emit("data", Buffer.from("[WallpaperColorExtractor] Harmless diagnostic\n"));
    // Status should remain helper, not degraded to helper-error
    assert.strictEqual(bridge.getStatus().mode, "helper");

    bridge.stop();
  } finally {
    fakeHelperExists = false;
    fakeSpawn = null;
  }
});

test("createAudioBridge - recovers mode to helper upon receiving valid stdout message", () => {
  fakeHelperExists = true;
  const proc = createFakeHelperProcess();
  fakeSpawn = () => proc;

  try {
    const bridge = createAudioBridge(() => {});
    bridge.start();

    // Stderr when no stdout has arrived yet will set helper-error
    proc.stderr.emit("data", Buffer.from("Capture error before stream start\n"));
    assert.strictEqual(bridge.getStatus().mode, "helper-error");

    // As soon as valid stdout arrives, it should auto-heal to helper
    proc.stdout.emit("data", Buffer.from('{"type":"level","value":0.5}\n'));
    assert.strictEqual(bridge.getStatus().mode, "helper");

    bridge.stop();
  } finally {
    fakeHelperExists = false;
    fakeSpawn = null;
  }
});



// ---------------------------------------------------------------------------
// Multi-band level messages
// ---------------------------------------------------------------------------
function captureLevelCalls(stdoutText) {
  const calls = [];
  fakeHelperExists = true;
  const proc = createFakeHelperProcess();
  fakeSpawn = () => proc;
  try {
    const bridge = createAudioBridge((...args) => calls.push(args));
    bridge.start();
    proc.stdout.emit("data", Buffer.from(stdoutText));
    bridge.stop();
  } finally {
    fakeHelperExists = false;
    fakeSpawn = null;
  }
  return calls;
}

test("createAudioBridge - level messages without bands call sendLevel(value, undefined)", () => {
  const calls = captureLevelCalls('{"type":"level","value":0.42}\n{"type":"level","value":0}\n');
  assert.deepStrictEqual(calls, [[0.42, undefined], [0, undefined]]);
  assert.strictEqual(calls[0].length, 2);
});

test("createAudioBridge - level messages with bands forward a clamped band object", () => {
  const calls = captureLevelCalls(
    '{"type":"level","value":0.31,"bass":0.5,"mids":0.25,"highs":0.125}\n' +
    '{"type":"level","value":0.9,"bass":1.7,"mids":-0.2,"highs":1}\n'
  );
  assert.deepStrictEqual(calls, [
    [0.31, { bass: 0.5, mids: 0.25, highs: 0.125 }],
    [0.9, { bass: 1, mids: 0, highs: 1 }]
  ]);
});

test("createAudioBridge - incomplete or invalid bands fall back to value only", () => {
  const calls = captureLevelCalls(
    '{"type":"level","value":0.2,"bass":0.5,"mids":0.3}\n' +
    '{"type":"level","value":0.2,"bass":"0.5","mids":0.3,"highs":0.1}\n' +
    '{"type":"level","value":0.2,"bass":null,"mids":0.3,"highs":0.1}\n' +
    '{"type":"level","bass":0.5,"mids":0.3,"highs":0.1}\n'
  );
  // The last message has no numeric value, so it is ignored entirely, as before.
  assert.deepStrictEqual(calls, [[0.2, undefined], [0.2, undefined], [0.2, undefined]]);
});

test("parseLevelBands - validates and clamps each band", () => {
  assert.deepStrictEqual(parseLevelBands({ bass: 0.1, mids: 0.2, highs: 0.3 }), { bass: 0.1, mids: 0.2, highs: 0.3 });
  assert.deepStrictEqual(parseLevelBands({ bass: 2, mids: -1, highs: 0.5 }), { bass: 1, mids: 0, highs: 0.5 });
  assert.strictEqual(parseLevelBands({ bass: 0.1, mids: 0.2 }), undefined);
  assert.strictEqual(parseLevelBands({ bass: NaN, mids: 0.2, highs: 0.3 }), undefined);
  assert.strictEqual(parseLevelBands({ bass: Infinity, mids: 0.2, highs: 0.3 }), undefined);
  assert.strictEqual(parseLevelBands(null), undefined);
  assert.strictEqual(parseLevelBands("level"), undefined);
});

// ---------------------------------------------------------------------------
// Desktop Lyrics SMTC media messages & command channels
// ---------------------------------------------------------------------------
test("parseMediaMessage - validates and normalizes media payloads", () => {
  assert.strictEqual(parseMediaMessage(null), null);
  assert.strictEqual(parseMediaMessage({ type: "level", value: 0.5 }), null);

  const parsed = parseMediaMessage({
    type: "media",
    active: true,
    title: " Blinding Lights ",
    artist: " The Weeknd ",
    album: "After Hours",
    status: "playing",
    positionMs: 12345.7,
    durationMs: 200000.4,
    updatedAtMs: 1700000000000,
    sourceApp: "Spotify.exe"
  });
  assert.deepStrictEqual(parsed, {
    active: true,
    title: "Blinding Lights",
    artist: "The Weeknd",
    album: "After Hours",
    status: "playing",
    positionMs: 12346,
    durationMs: 200000,
    updatedAtMs: 1700000000000,
    sourceApp: "Spotify.exe"
  });

  const invalidStatus = parseMediaMessage({
    type: "media",
    active: "yes",
    title: 42,
    status: "invalidStatus",
    positionMs: -10,
    durationMs: -5,
    updatedAtMs: 0
  });
  assert.deepStrictEqual(invalidStatus, {
    active: false,
    title: "",
    artist: "",
    album: "",
    status: "stopped",
    positionMs: 0,
    durationMs: 0,
    updatedAtMs: 0,
    sourceApp: ""
  });
});

test("createAudioBridge - forwards media updates and replays media/bottom-windows commands", () => {
  const mediaUpdates = [];
  const procs = [];
  fakeHelperExists = true;
  fakeSpawn = () => {
    const p = createFakeHelperProcess();
    procs.push(p);
    return p;
  };

  try {
    const bridge = createAudioBridge(
      () => {},
      () => {},
      () => {},
      (media) => mediaUpdates.push(media)
    );

    bridge.setMediaEnabled(true);
    bridge.setBottomWindows(["12345", "67890"]);
    bridge.start();

    assert.strictEqual(procs.length, 1);
    assert.ok(procs[0].writes.includes('{"type":"media-enabled","value":true}\n'));
    assert.ok(procs[0].writes.includes('{"type":"bottom-windows","value":["12345","67890"]}\n'));

    procs[0].stdout.emit(
      "data",
      Buffer.from('{"type":"media","active":true,"title":"Starboy","artist":"The Weeknd","status":"playing","positionMs":5000,"durationMs":230000}\n')
    );

    assert.strictEqual(mediaUpdates.length, 1);
    assert.strictEqual(mediaUpdates[0].title, "Starboy");
    assert.strictEqual(mediaUpdates[0].status, "playing");

    bridge.setBottomWindows([]);
    assert.ok(procs[0].writes.includes('{"type":"bottom-windows","value":[]}\n'));

    bridge.restart();
    assert.strictEqual(procs.length, 2);
    assert.ok(procs[1].writes.includes('{"type":"media-enabled","value":true}\n'));
    assert.ok(procs[1].writes.includes('{"type":"bottom-windows","value":[]}\n'));

    bridge.stop();
  } finally {
    fakeHelperExists = false;
    fakeSpawn = null;
  }
});


test("createAudioBridge - reassembles split UTF-8 chunks and ignores stale exited helper after restart", () => {
  const mediaUpdates = [];
  const procs = [];
  fakeHelperExists = true;
  fakeSpawn = () => {
    const p = createFakeHelperProcess();
    procs.push(p);
    return p;
  };

  try {
    const bridge = createAudioBridge(
      () => {},
      () => {},
      () => {},
      (media) => mediaUpdates.push(media)
    );

    bridge.start();
    assert.strictEqual(procs.length, 1);

    // Split a multi-byte UTF-8 JSON line across two stdout chunks
    const lineBuf = Buffer.from('{"type":"media","active":true,"title":"Café — 音楽","artist":"Mötley","status":"playing","positionMs":1000,"durationMs":10000}\n', "utf8");
    const splitAt = lineBuf.indexOf(Buffer.from("音", "utf8")) + 1;
    procs[0].stdout.emit("data", lineBuf.subarray(0, splitAt));
    procs[0].stdout.emit("data", lineBuf.subarray(splitAt));

    assert.strictEqual(mediaUpdates.length, 1);
    assert.strictEqual(mediaUpdates[0].title, "Café — 音楽");

    const firstProc = procs[0];
    bridge.restart();
    assert.strictEqual(procs.length, 2);

    // Stale events from the replaced process must be ignored and not enqueue retries
    firstProc.stdout.emit("data", Buffer.from('{"type":"media","active":true,"title":"Stale","status":"playing"}\n', "utf8"));
    firstProc.emit("exit", 1);
    assert.strictEqual(mediaUpdates.length, 1);
    assert.strictEqual(procs.length, 2);

    bridge.stop();
  } finally {
    fakeHelperExists = false;
    fakeSpawn = null;
  }
});
