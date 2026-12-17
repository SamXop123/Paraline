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

module.exports = {
  parseLrc,
  parsePlainLyrics,
  cleanTrackTitle,
  cleanArtistName,
  makeCacheKey
};
