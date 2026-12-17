const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const {
  parseLrc,
  parsePlainLyrics,
  cleanTrackTitle,
  cleanArtistName,
  makeCacheKey,
  createLyricsService
} = require("../lyricsService");

test("cleanTrackTitle & cleanArtistName normalize noisy streaming suffixes", () => {
  assert.strictEqual(cleanTrackTitle("Midnight City (Remastered 2011) [Live] - Spotify Single"), "Midnight City");
  assert.strictEqual(cleanTrackTitle("Blinding Lights (feat. Someone)"), "Blinding Lights");
  assert.strictEqual(cleanArtistName("Daft Punk, Pharrell Williams feat. Nile Rodgers"), "Daft Punk");
  assert.strictEqual(makeCacheKey(" Blinding Lights ", "The Weeknd"), "blinding lights||the weeknd");
});

test("parseLrc parses timestamps, multi-tag lines, and global offset safely", () => {
  const raw = [
    "[ti:Sample Song]",
    "[offset:500]",
    "[00:05.50]First line here",
    "[00:10.000][01:02.25]Repeated chorus line",
    "[00:15.10]",
    "[00:20.00]Final line"
  ].join("\n");

  const lines = parseLrc(raw);
  assert.deepStrictEqual(lines, [
    { timeMs: 6000, text: "First line here" },
    { timeMs: 10500, text: "Repeated chorus line" },
    { timeMs: 15600, text: "" },
    { timeMs: 20500, text: "Final line" },
    { timeMs: 62750, text: "Repeated chorus line" }
  ]);
});

test("parsePlainLyrics trims empty padding without stripping valid stanzas", () => {
  const lines = parsePlainLyrics("\nLine one\n  \nLine two\n\nLine three\n");
  assert.deepStrictEqual(lines, ["Line one", "Line two", "Line three"]);
});

test("createLyricsService fetches synced lyrics, caches to disk, and falls back to search", async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "paraline-lyrics-test-"));
  const calls = [];

  const mockFetch = async (url) => {
    calls.push(url);
    if (url.includes("/api/get?")) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          syncedLyrics: "[00:01.00]Hello desktop\n[00:04.50]Paraline lyrics",
          plainLyrics: "Hello desktop\nParaline lyrics"
        })
      };
    }
    return { ok: false, status: 404, json: async () => null };
  };

  try {
    const service = createLyricsService({ userDataPath: tmpDir, fetchImpl: mockFetch });
    const res1 = await service.getLyricsForTrack({
      title: "Nightcall",
      artist: "Kavinsky",
      album: "OutRun",
      durationMs: 258000
    });

    assert.strictEqual(res1.mode, "synced");
    assert.strictEqual(res1.lines.length, 2);
    assert.strictEqual(res1.lines[0].text, "Hello desktop");
    assert.strictEqual(calls.length, 1);

    // Second call uses disk cache even in a new service instance with zero new network calls
    const service2 = createLyricsService({ userDataPath: tmpDir, fetchImpl: mockFetch });
    const res2 = await service2.getLyricsForTrack({
      title: "Nightcall",
      artist: "Kavinsky"
    });
    assert.strictEqual(res2.mode, "synced");
    assert.strictEqual(calls.length, 1);

    // Search fallback when /api/get returns 404
    const searchCalls = [];
    const fallbackFetch = async (url) => {
      searchCalls.push(url);
      if (url.includes("/api/get?")) {
        return { ok: false, status: 404 };
      }
      if (url.includes("/api/search?")) {
        return {
          ok: true,
          status: 200,
          json: async () => ([
            {
              trackName: "Instant Crush",
              artistName: "Daft Punk",
              duration: 337,
              syncedLyrics: "[00:08.00]I didn't want to be the one to forget"
            }
          ])
        };
      }
      return { ok: false, status: 500 };
    };

    const service3 = createLyricsService({ userDataPath: tmpDir, fetchImpl: fallbackFetch });
    const res3 = await service3.getLyricsForTrack({
      title: "Instant Crush",
      artist: "Daft Punk",
      durationMs: 337000
    });
    assert.strictEqual(res3.mode, "synced");
    assert.strictEqual(res3.lines[0].timeMs, 8000);
    assert.ok(searchCalls.some((u) => u.includes("/api/get?")));
    assert.ok(searchCalls.some((u) => u.includes("/api/search?")));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});


test("createLyricsService skips disk write on confirmed miss and keeps persisted cache intact", async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "paraline-lyrics-miss-test-"));
  const hitFetch = async (url) => {
    if (url.includes("/api/get?")) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          syncedLyrics: "[00:02.00]Kept line",
          plainLyrics: "Kept line"
        })
      };
    }
    return { ok: false, status: 404, json: async () => null };
  };

  const missFetch = async (url) => {
    if (url.includes("/api/search?")) {
      return { ok: true, status: 200, json: async () => [] };
    }
    return { ok: false, status: 404, json: async () => null };
  };

  try {
    const service = createLyricsService({ userDataPath: tmpDir, fetchImpl: hitFetch });
    const hit = await service.getLyricsForTrack({ title: "Kept Track", artist: "Artist" });
    assert.strictEqual(hit.mode, "synced");

    const cacheFile = path.join(tmpDir, "lyrics-cache.json");
    assert.strictEqual(fs.existsSync(cacheFile), true);
    const mtimeAfterHit = fs.statSync(cacheFile).mtimeMs;

    const missService = createLyricsService({ userDataPath: tmpDir, fetchImpl: missFetch });
    const miss = await missService.getLyricsForTrack({ title: "__proto__", artist: "Unknown" });
    assert.strictEqual(miss.mode, "none");
    assert.strictEqual(miss.persist, false);

    // Miss lookup did not rewrite the disk cache or lose the persisted entry
    assert.strictEqual(fs.statSync(cacheFile).mtimeMs, mtimeAfterHit);
    const reloaded = JSON.parse(fs.readFileSync(cacheFile, "utf8"));
    assert.strictEqual(Object.keys(reloaded).length, 1);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
