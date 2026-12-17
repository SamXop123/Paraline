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

})();
