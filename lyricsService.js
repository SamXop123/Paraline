const fs = require("fs");
const path = require("path");

const CACHE_FILE_NAME = "lyrics-cache.json";
const MAX_CACHE_ENTRIES = 200;
const REQUEST_TIMEOUT_MS = 6500;
const LRCLIB_BASE_URL = "https://lrclib.net/api";
const USER_AGENT = "Paraline Desktop Visualizer (https://github.com/SamXop123/Paraline)";

const LRC_TAG_RE = /\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]/g;
const LRC_OFFSET_RE = /^\[offset:\s*([+-]?\d+)\s*\]$/i;
const LRC_META_RE = /^\[(ar|ti|al|au|by|re|ve|length|id):.*\]$/i;

function normalizeWhitespace(value) {
  return typeof value === "string" ? value.trim().replace(/\s+/g, " ") : "";
}

function cleanTrackTitle(title) {
  let clean = normalizeWhitespace(title);
  if (!clean) return "";
  clean = clean
    .replace(/\s*[\(\[]\s*(?:feat\.?|ft\.?|featuring|with|official\s+.*|lyric\s+.*|audio|video|remaster(?:ed)?(?:\s+\d{4})?|live(?:\s+.*)?|explicit|radio\s+edit)\s*[^\)\]]*[\)\]]/gi, "")
    .replace(/\s+-\s+(?:\d{4}\s+)?(?:remaster(?:ed)?(?:\s+\d{4})?|live.*|radio\s+edit|spotify\s+single|single\s+version|acoustic.*|instrumental.*)$/i, "");
  return normalizeWhitespace(clean) || normalizeWhitespace(title);
}

function cleanArtistName(artist) {
  const clean = normalizeWhitespace(artist);
  if (!clean) return "";
  const primary = clean.split(/\s*(?:,|&|\bfeat\.?\b|\bft\.?\b|•|\/)\s*/i)[0];
  return normalizeWhitespace(primary) || clean;
}

function makeCacheKey(title, artist) {
  return `${normalizeWhitespace(title).toLowerCase()}||${normalizeWhitespace(artist).toLowerCase()}`;
}

function parseLrcTimestamp(minStr, secStr, fracStr) {
  const minutes = Number.parseInt(minStr, 10);
  const seconds = Number.parseInt(secStr, 10);
  if (!Number.isFinite(minutes) || !Number.isFinite(seconds)) {
    return null;
  }

  let ms = 0;
  if (typeof fracStr === "string" && fracStr.length > 0) {
    if (fracStr.length === 1) ms = Number.parseInt(fracStr, 10) * 100;
    else if (fracStr.length === 2) ms = Number.parseInt(fracStr, 10) * 10;
    else ms = Number.parseInt(fracStr.slice(0, 3), 10);
  }

  return Math.max(0, minutes * 60000 + seconds * 1000 + ms);
}

function parseLrc(lrcText) {
  if (typeof lrcText !== "string" || !lrcText.trim()) {
    return [];
  }

  const rawLines = lrcText.split(/\r?\n/);
  let offsetMs = 0;
  const parsed = [];

  for (const rawLine of rawLines) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;

    const offsetMatch = trimmed.match(LRC_OFFSET_RE);
    if (offsetMatch) {
      const parsedOffset = Number.parseInt(offsetMatch[1], 10);
      if (Number.isFinite(parsedOffset)) {
        offsetMs = parsedOffset;
      }
      continue;
    }

    if (LRC_META_RE.test(trimmed)) {
      continue;
    }

    const timestamps = [];
    LRC_TAG_RE.lastIndex = 0;
    let match;
    while ((match = LRC_TAG_RE.exec(trimmed)) !== null) {
      const ts = parseLrcTimestamp(match[1], match[2], match[3]);
      if (ts !== null) {
        timestamps.push(ts);
      }
    }

    if (timestamps.length === 0) {
      continue;
    }

    const lyricText = normalizeWhitespace(trimmed.replace(LRC_TAG_RE, ""));
    for (const ts of timestamps) {
      parsed.push({
        timeMs: Math.max(0, ts + offsetMs),
        text: lyricText
      });
    }
  }

  parsed.sort((a, b) => a.timeMs - b.timeMs);

  // Drop leading empty break tags and collapse duplicate consecutive breaks.
  const cleaned = [];
  for (const item of parsed) {
    if (cleaned.length === 0 && !item.text) continue;
    if (cleaned.length > 0) {
      const prev = cleaned[cleaned.length - 1];
      if (!item.text && !prev.text) continue;
      if (item.timeMs === prev.timeMs && item.text === prev.text) continue;
    }
    cleaned.push(item);
  }

  return cleaned;
}

function parsePlainLyrics(plainText) {
  if (typeof plainText !== "string" || !plainText.trim()) {
    return [];
  }

  return plainText
    .split(/\r?\n/)
    .map((line) => normalizeWhitespace(line))
    .filter(Boolean);
}

function pickBestSearchMatch(results, targetDurationSec) {
  if (!Array.isArray(results) || results.length === 0) {
    return null;
  }

  const withSynced = results.filter((item) => typeof item?.syncedLyrics === "string" && item.syncedLyrics.trim());
  const pool = withSynced.length > 0
    ? withSynced
    : results.filter((item) => typeof item?.plainLyrics === "string" && item.plainLyrics.trim());

  if (pool.length === 0) {
    return results[0] || null;
  }

  if (!Number.isFinite(targetDurationSec) || targetDurationSec <= 0) {
    return pool[0];
  }

  let best = pool[0];
  let bestDiff = Infinity;
  for (const item of pool) {
    const dur = Number(item.duration);
    const diff = Number.isFinite(dur) && dur > 0 ? Math.abs(dur - targetDurationSec) : 30;
    if (diff < bestDiff) {
      bestDiff = diff;
      best = item;
    }
  }

  return best;
}

function buildLyricsPayload(record) {
  if (!record) {
    return {
      mode: "none",
      instrumental: false,
      lines: [],
      plainLines: []
    };
  }

  const syncedLines = parseLrc(record.syncedLyrics);
  if (syncedLines.length > 0) {
    return {
      mode: "synced",
      instrumental: false,
      lines: syncedLines,
      plainLines: []
    };
  }

  const plainLines = parsePlainLyrics(record.plainLyrics);
  if (plainLines.length > 0) {
    return {
      mode: "plain",
      instrumental: false,
      lines: [],
      plainLines
    };
  }

  return {
    mode: "none",
    instrumental: Boolean(record.instrumental),
    lines: [],
    plainLines: []
  };
}

function createLyricsService({ userDataPath = null, fetchImpl = null } = {}) {
  const fetcher = typeof fetchImpl === "function" ? fetchImpl : globalThis.fetch;
  const cachePath = userDataPath ? path.join(userDataPath, CACHE_FILE_NAME) : null;
  const memoryCache = new Map();
  const inFlight = new Map();
  let cacheLoaded = false;

  function loadDiskCache() {
    if (cacheLoaded) return;
    cacheLoaded = true;
    if (!cachePath) return;

    try {
      if (!fs.existsSync(cachePath)) return;
      const raw = JSON.parse(fs.readFileSync(cachePath, "utf8"));
      if (!raw || typeof raw !== "object" || Array.isArray(raw)) return;
      for (const [key, value] of Object.entries(raw)) {
        if (value && typeof value === "object" && (value.mode === "synced" || value.mode === "plain" || value.mode === "none")) {
          memoryCache.set(key, value);
        }
      }
    } catch {
      // Ignore corrupt cache files and start fresh.
    }
  }

  function saveDiskCache() {
    if (!cachePath) return;

    try {
      // Evict oldest non-persisted misses first so transient lookups do not push saved lyrics out of the disk cache.
      if (memoryCache.size > MAX_CACHE_ENTRIES) {
        for (const [key, value] of memoryCache.entries()) {
          if (memoryCache.size <= MAX_CACHE_ENTRIES) break;
          if (!value || value.persist === false) {
            memoryCache.delete(key);
          }
        }
      }
      while (memoryCache.size > MAX_CACHE_ENTRIES) {
        const oldestKey = memoryCache.keys().next().value;
        memoryCache.delete(oldestKey);
      }
      const serializable = Object.create(null);
      for (const [key, value] of memoryCache.entries()) {
        if (value && value.persist !== false) {
          serializable[key] = value;
        }
      }
      fs.writeFileSync(cachePath, JSON.stringify(serializable), "utf8");
    } catch {
      // Cache persistence is best-effort.
    }
  }

  async function fetchJson(url) {
    if (typeof fetcher !== "function") {
      return { ok: false, status: 0, data: null };
    }

    const controller = typeof AbortController === "function" ? new AbortController() : null;
    const timeoutId = controller ? setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS) : null;

    try {
      const response = await fetcher(url, {
        headers: { "User-Agent": USER_AGENT },
        signal: controller ? controller.signal : undefined
      });
      if (!response.ok) {
        return { ok: false, status: response.status, data: null };
      }
      const data = await response.json();
      return { ok: true, status: response.status, data };
    } catch {
      return { ok: false, status: 0, data: null };
    } finally {
      if (timeoutId) clearTimeout(timeoutId);
    }
  }

  async function queryLrcLib({ title, artist, album, durationMs }) {
    const durationSec = Number.isFinite(durationMs) && durationMs > 0 ? Math.round(durationMs / 1000) : null;

    const tryGet = async (t, a) => {
      const params = new URLSearchParams();
      params.set("track_name", t);
      if (a) params.set("artist_name", a);
      if (album && t === title) params.set("album_name", album);
      if (durationSec) params.set("duration", String(durationSec));
      const res = await fetchJson(`${LRCLIB_BASE_URL}/get?${params.toString()}`);
      if (res.ok && res.data) {
        const payload = buildLyricsPayload(res.data);
        if (payload.mode !== "none" || payload.instrumental) {
          return { hit: true, payload };
        }
      }
      return { hit: res.status === 404, payload: null };
    };

    const trySearch = async (t, a) => {
      const params = new URLSearchParams();
      params.set("track_name", t);
      if (a) params.set("artist_name", a);
      const res = await fetchJson(`${LRCLIB_BASE_URL}/search?${params.toString()}`);
      if (res.ok && Array.isArray(res.data) && res.data.length > 0) {
        const best = pickBestSearchMatch(res.data, durationSec);
        const payload = buildLyricsPayload(best);
        if (payload.mode !== "none" || payload.instrumental) {
          return { ok: true, payload };
        }
        return { ok: true, payload: null };
      }
      return { ok: res.ok, payload: null };
    };

    const cleanTitle = cleanTrackTitle(title);
    const cleanArtist = cleanArtistName(artist);

    const exactGet = await tryGet(title, artist);
    if (exactGet.payload) return { ok: true, payload: exactGet.payload };

    if (cleanTitle !== title || cleanArtist !== artist) {
      const cleanGet = await tryGet(cleanTitle, cleanArtist);
      if (cleanGet.payload) return { ok: true, payload: cleanGet.payload };
    }

    const searchExact = await trySearch(cleanTitle, cleanArtist);
    if (searchExact.payload) return { ok: true, payload: searchExact.payload };

    if (cleanTitle) {
      const searchTitleOnly = await trySearch(cleanTitle, "");
      if (searchTitleOnly.payload) return { ok: true, payload: searchTitleOnly.payload };
      return { ok: searchExact.ok || searchTitleOnly.ok, payload: buildLyricsPayload(null) };
    }

    return { ok: exactGet.hit, payload: buildLyricsPayload(null) };
  }

  async function getLyricsForTrack(track) {
    const title = normalizeWhitespace(track?.title);
    const artist = normalizeWhitespace(track?.artist);
    const album = normalizeWhitespace(track?.album);
    const durationMs = Number(track?.durationMs) || 0;

    if (!title) {
      return buildLyricsPayload(null);
    }

    loadDiskCache();
    const key = makeCacheKey(title, artist);

    if (memoryCache.has(key)) {
      const cached = memoryCache.get(key);
      // Refresh LRU ordering.
      memoryCache.delete(key);
      memoryCache.set(key, cached);
      return cached;
    }

    if (inFlight.has(key)) {
      return inFlight.get(key);
    }

    const promise = (async () => {
      const result = await queryLrcLib({ title, artist, album, durationMs });
      const entry = {
        ...result.payload,
        title,
        artist,
        fetchedAt: Date.now()
      };

      // Cache found lyrics and confirmed misses; avoid persisting transient offline errors.
      if (result.payload.mode !== "none" || result.payload.instrumental || result.ok) {
        entry.persist = result.payload.mode !== "none" || result.payload.instrumental;
        memoryCache.set(key, entry);
        if (entry.persist) {
          saveDiskCache();
        }
      }

      return entry;
    })().finally(() => {
      inFlight.delete(key);
    });

    inFlight.set(key, promise);
    return promise;
  }

  return {
    getLyricsForTrack
  };
}

module.exports = {
  parseLrc,
  parsePlainLyrics,
  cleanTrackTitle,
  cleanArtistName,
  makeCacheKey,
  createLyricsService
};
