(() => {
  const rootEl = document.getElementById("lyrics-root");
  const stageEl = document.getElementById("lyrics-stage");
  const viewportEl = document.getElementById("lyrics-viewport");
  const trackPillEl = document.getElementById("track-pill");
  const trackTitleEl = document.getElementById("track-title");
  const trackSepEl = document.getElementById("track-sep");
  const trackArtistEl = document.getElementById("track-artist");

  const COLOR_MAP = {
    white: "#ffffff",
    warmGold: "#fbbf24",
    cyan: "#22d3ee"
  };

  const VALID_STYLES = new Set(["kineticPop", "posterPunch", "depth3d", "frostedEditorial", "beatGlow"]);
  const VALID_POSITIONS = new Set(["center", "bottom", "top", "topLeft", "bottomLeft"]);
  const FRAME_INTERVAL_MS = 33; // ~30 FPS cap for smooth lyric timing with minimal compositor load

  let state = {
    desktopLyrics: {
      enabled: false,
      style: "kineticPop",
      position: "center",
      colorMode: "matchTheme",
      customColor: "#ffffff",
      displayMode: "primary",
      fontScale: 1.0,
      opacity: 0.92,
      audioReactive: true,
      showTrackInfo: false,
      timingOffsetMs: 0
    },
    themeAccentColor: "#38bdf8",
    media: {
      active: false,
      title: "",
      artist: "",
      status: "stopped",
      positionMs: 0,
      durationMs: 0,
      updatedAtMs: 0
    },
    lyrics: null,
    receivedAtMs: Date.now(),
    receivedPerfMs: performance.now()
  };

  let smoothAudio = 0;
  let smoothBass = 0;
  let rafId = null;
  let lastTickPerf = 0;

  let lastRenderedSignature = "";
  let lastWordSignature = "";
  let wordTimingsCacheKey = "";
  let wordTimingsCache = [];
  let cachedWordEls = [];
  let posterLayoutCacheKey = "";
  let posterLayoutCache = [];

  let lastBeatScaleStr = "";
  let lastAuraScaleStr = "";
  let lastAuraOpacityStr = "";
  let lastProgressStr = "";
  let lastAppliedStyleSig = "";
  let lastTrackBadgeSig = "";

  function hexToRgbTuple(hex) {
    if (typeof hex !== "string" || !/^#[0-9a-fA-F]{6}$/.test(hex)) {
      return "56, 189, 248";
    }
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    return `${r}, ${g}, ${b}`;
  }

  function resolveAccentHex() {
    const cfg = state.desktopLyrics || {};
    if (cfg.colorMode === "custom" && /^#[0-9a-fA-F]{6}$/.test(cfg.customColor || "")) {
      return cfg.customColor;
    }
    if (cfg.colorMode && COLOR_MAP[cfg.colorMode]) {
      return COLOR_MAP[cfg.colorMode];
    }
    if (/^#[0-9a-fA-F]{6}$/.test(state.themeAccentColor || "")) {
      return state.themeAccentColor;
    }
    return "#38bdf8";
  }

  function applyTrackBadge() {
    const cfg = state.desktopLyrics || {};
    const media = state.media || {};
    const isPaused = media.status !== "playing";
    rootEl.classList.toggle("is-paused", isPaused);

    const visible = Boolean(cfg.showTrackInfo && media.active && media.title);
    const badgeSig = visible ? `${media.title}|${media.artist || ""}` : "hidden";
    if (badgeSig === lastTrackBadgeSig) {
      return;
    }
    lastTrackBadgeSig = badgeSig;

    if (visible) {
      trackTitleEl.textContent = media.title;
      trackArtistEl.textContent = media.artist || "";
      if (trackSepEl) {
        trackSepEl.style.display = media.artist ? "" : "none";
      }
      trackPillEl.classList.remove("is-hidden");
    } else {
      trackPillEl.classList.add("is-hidden");
    }
  }

  function applyThemeStyles() {
    const cfg = state.desktopLyrics || {};
    const accentHex = resolveAccentHex();
    const style = VALID_STYLES.has(cfg.style) ? cfg.style : "kineticPop";
    const position = VALID_POSITIONS.has(cfg.position) ? cfg.position : "center";
    const scaleStr = String(cfg.fontScale || 1.0);
    const opacityStr = String(cfg.opacity ?? 0.92);
    const styleSig = `${accentHex}|${style}|${position}|${scaleStr}|${opacityStr}`;

    if (styleSig !== lastAppliedStyleSig) {
      lastAppliedStyleSig = styleSig;
      const docStyle = document.documentElement.style;
      docStyle.setProperty("--lyric-accent", accentHex);
      docStyle.setProperty("--lyric-accent-rgb", hexToRgbTuple(accentHex));
      docStyle.setProperty("--lyric-scale", scaleStr);
      docStyle.setProperty("--lyric-opacity", opacityStr);

      for (const s of VALID_STYLES) {
        rootEl.classList.toggle(`style-${s}`, s === style);
      }
      for (const p of VALID_POSITIONS) {
        rootEl.classList.toggle(`pos-${p}`, p === position);
      }
    }

    applyTrackBadge();
  }

  function getCurrentSongTimeMs() {
    const media = state.media || {};
    const cfg = state.desktopLyrics || {};
    const offset = Number.isFinite(cfg.timingOffsetMs) ? cfg.timingOffsetMs : 0;
    const basePos = Number.isFinite(media.positionMs) ? media.positionMs : 0;

    if (media.status !== "playing") {
      return Math.max(0, basePos + offset);
    }

    let snapshotLagMs = 0;
    if (Number.isFinite(media.updatedAtMs) && media.updatedAtMs > 0) {
      const delta = state.receivedAtMs - media.updatedAtMs;
      if (delta > 0 && delta < 120000) {
        snapshotLagMs = delta;
      }
    }

    const localElapsedMs = Math.max(0, performance.now() - state.receivedPerfMs);
    const computed = basePos + snapshotLagMs + localElapsedMs + offset;
    const durationLimit = Number.isFinite(media.durationMs) && media.durationMs > 0
      ? media.durationMs + 1500
      : Number.POSITIVE_INFINITY;

    return Math.max(0, Math.min(durationLimit, computed));
  }

  function findActiveLineIndexBinary(lines, songTimeMs) {
    let low = 0;
    let high = lines.length - 1;
    let ans = -1;
    while (low <= high) {
      const mid = (low + high) >> 1;
      if (lines[mid].timeMs <= songTimeMs) {
        ans = mid;
        low = mid + 1;
      } else {
        high = mid - 1;
      }
    }
    return ans;
  }

  function findActiveLineState(songTimeMs) {
    const lyrics = state.lyrics;
    if (!lyrics || (lyrics.mode !== "synced" && lyrics.mode !== "plain")) {
      return null;
    }

    if (lyrics.mode === "synced" && Array.isArray(lyrics.lines) && lyrics.lines.length > 0) {
      const lines = lyrics.lines;
      const activeIdx = findActiveLineIndexBinary(lines, songTimeMs);

      if (activeIdx === -1) {
        const untilFirst = lines[0].timeMs - songTimeMs;
        if (untilFirst > 4000) {
          return {
            synced: true,
            interlude: true,
            activeIdx: -1,
            lines,
            progress: 0
          };
        }
        return {
          synced: true,
          interlude: true,
          activeIdx: -1,
          lines,
          nextLine: lines[0].text,
          progress: 0
        };
      }

      const activeLine = lines[activeIdx];
      const nextLineObj = lines[activeIdx + 1] || null;
      const startMs = activeLine.timeMs;
      const fallbackEnd = Number.isFinite(state.media?.durationMs) && state.media.durationMs > startMs
        ? state.media.durationMs
        : startMs + 4200;
      const rawEndMs = nextLineObj ? nextLineObj.timeMs : fallbackEnd;
      const durationMs = Math.max(900, Math.min(9500, rawEndMs - startMs));
      const progress = Math.max(0, Math.min(1, (songTimeMs - startMs) / durationMs));
      const isLongInstrumentalGap = (rawEndMs - startMs) > 10500 && (songTimeMs - startMs) > 6500;

      return {
        synced: true,
        interlude: !activeLine.text || isLongInstrumentalGap,
        activeIdx,
        lines,
        progress
      };
    }

    const plainStrings = Array.isArray(lyrics.plainLines) ? lyrics.plainLines : [];
    if (plainStrings.length === 0) {
      return null;
    }

    const lines = plainStrings.map((text) => ({ timeMs: null, text }));
    const durationMs = Number.isFinite(state.media?.durationMs) && state.media.durationMs > 5000
      ? state.media.durationMs
      : lines.length * 3600;
    const clampedRatio = Math.max(0, Math.min(0.999, songTimeMs / durationMs));
    const idx = Math.floor(clampedRatio * lines.length);
    const stepSize = durationMs / lines.length;
    const progress = Math.max(0, Math.min(1, (songTimeMs - idx * stepSize) / stepSize));

    return {
      synced: false,
      interlude: false,
      activeIdx: idx,
      lines,
      progress
    };
  }

  function computeWordWindows(text) {
    if (text === wordTimingsCacheKey) {
      return wordTimingsCache;
    }

    const words = String(text || "").trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      wordTimingsCacheKey = text;
      wordTimingsCache = [];
      return wordTimingsCache;
    }

    const weights = words.map((w) => {
      const lenWeight = Math.max(2.2, Math.min(12, w.length));
      const punctPause = /[,;:.!?]$/.test(w) ? 1.8 : 0;
      return lenWeight + punctPause;
    });
    const total = weights.reduce((sum, w) => sum + w, 0) || 1;

    let cursor = 0;
    wordTimingsCache = words.map((word, idx) => {
      const span = weights[idx] / total;
      const entry = {
        word,
        start: cursor,
        end: cursor + span
      };
      cursor += span;
      return entry;
    });
    wordTimingsCacheKey = text;
    return wordTimingsCache;
  }

  function createWordElements(text, baseClass) {
    const fragment = document.createDocumentFragment();
    const windows = computeWordWindows(text);
    const createdEls = [];
    windows.forEach((entry) => {
      const span = document.createElement("span");
      span.className = `${baseClass} is-future`;
      span.textContent = entry.word;
      createdEls.push(span);
      fragment.appendChild(span);
    });
    cachedWordEls = createdEls;
    return fragment;
  }

})();
