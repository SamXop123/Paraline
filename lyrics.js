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
  const VISUAL_SYNC_LEAD_MS = 115; // Anticipate vocal onset to offset DWM compositing + CSS rise time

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
    const computed = basePos + snapshotLagMs + localElapsedMs + VISUAL_SYNC_LEAD_MS + offset;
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
      const durationMs = Math.max(350, Math.min(9500, rawEndMs - startMs));
      const progress = Math.max(0, Math.min(1, (songTimeMs - startMs) / durationMs));
      const speechFraction = Math.max(0.78, Math.min(0.90, 0.91 - durationMs / 32000));
      const wordProgress = Math.max(0, Math.min(1, progress / speechFraction));
      const isLongInstrumentalGap = (rawEndMs - startMs) > 10500 && (songTimeMs - startMs) > 6500;

      return {
        synced: true,
        interlude: !activeLine.text || isLongInstrumentalGap,
        activeIdx,
        lines,
        progress,
        wordProgress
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
      const lenWeight = Math.max(2.0, Math.min(10, w.length));
      const punctPause = /[,;:.!?]$/.test(w) ? 0.45 : 0;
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

  const POSTER_POWER_WORDS = new Set([
    "love", "hate", "heart", "soul", "mind", "eyes",
    "never", "always", "forever", "nothing", "nothin", "everything", "nobody",
    "someone", "everyone", "alone", "alive", "dead", "die", "live", "cry",
    "burn", "fire", "fall", "falling", "break", "broken", "gone", "stay",
    "staying", "leave", "leaving", "home", "dream", "dreams", "truth", "pain",
    "god", "baby", "time", "world", "night", "light", "dark", "cold", "warm",
    "free", "real", "miss", "missing", "need", "want", "feel", "feeling",
    "hold", "kiss", "run", "running", "stop", "stops", "wait", "waiting",
    "mine", "yours", "only", "zero", "end", "lost", "found",
    "hurt", "hurts", "bleed", "heaven", "hell", "ghost", "scars", "tears",
    "fade", "save", "saved", "crazy", "high", "low", "deep", "still", "close",
    "far", "remember", "forget", "promise", "tonight", "again", "blood", "kissed"
  ]);

  const POSTER_OPENER_WORDS = new Set([
    "but", "and", "wait", "now", "no", "yes", "maybe", "look", "listen",
    "cause", "'cause", "oh", "yeah", "don't", "won't", "can't", "please"
  ]);

  const POSTER_FILLER_WORDS = new Set([
    "a", "an", "the", "to", "of", "in", "on", "at", "by", "for", "with",
    "from", "as", "is", "am", "are", "was", "were", "be", "been", "do",
    "did", "does", "have", "has", "had", "that", "this", "these", "those",
    "i", "we", "us", "me",
    "it", "its", "it's", "if", "or", "when", "where", "while", "ever", "just",
    "so", "than", "then", "not", "my", "your", "our", "their", "he", "she",
    "they", "them", "him", "her", "i'm", "you're", "we're"
  ]);

  function normalizePosterWord(raw) {
    return String(raw || "").replace(/^[^a-zA-Z0-9']+|[^a-zA-Z0-9']+$/g, "").toLowerCase();
  }

  function scorePosterWord(raw, idx, total) {
    const clean = normalizePosterWord(raw);
    if (!clean) return -5;

    let score = 0;
    if (POSTER_POWER_WORDS.has(clean)) score += 5.5;
    if (clean === "you") score += 2.6;
    if (POSTER_FILLER_WORDS.has(clean)) score -= 2.4;
    if (idx === 0 && total >= 4 && POSTER_OPENER_WORDS.has(clean)) score += 3.6;

    // Climax position in second half of phrase beats early pronouns/auxiliaries
    if (idx >= Math.floor(total * 0.52)) {
      score += 2.2;
    }

    if (clean.length >= 6 && !POSTER_FILLER_WORDS.has(clean)) {
      score += 1.9;
    } else if (clean.length <= 4 && !POSTER_FILLER_WORDS.has(clean)) {
      score += 0.9;
    }

    if (/[!?]$/.test(raw)) score += 2.4;
    if (/[,;:]$/.test(raw)) score += 0.7;

    return score;
  }

  function packPosterRun(indices, words, rows) {
    if (indices.length === 0) return;

    const joinLen = (arr) => arr.reduce((sum, i, pos) => sum + words[i].length + (pos > 0 ? 1 : 0), 0);
    let cursor = 0;
    while (cursor < indices.length) {
      const remainingCount = indices.length - cursor;
      const sliceAll = indices.slice(cursor);
      const totalChars = joinLen(sliceAll);

      let take = remainingCount;
      if (totalChars > 19 || remainingCount > 4) {
        // Choose balanced 2-4 word chunk targeting 12-18 chars
        let bestTake = Math.min(remainingCount, 3);
        for (let k = 2; k <= Math.min(4, remainingCount); k++) {
          const chunk = indices.slice(cursor, cursor + k);
          const chars = joinLen(chunk);
          bestTake = k;
          if (chars >= 11 && chars <= 18) {
            // Avoid trailing tiny filler word when more words remain and split stays healthy
            const tailClean = normalizePosterWord(words[indices[cursor + k - 1]]);
            if (remainingCount - k >= 2 && POSTER_FILLER_WORDS.has(tailClean) && k >= 3) {
              bestTake = k - 1;
            }
            break;
          }
          if (chars > 18) {
            bestTake = Math.max(2, k - 1);
            break;
          }
        }
        // Avoid stranding a lone 1-word leftover if previous chunk could share cleanly
        if (remainingCount - bestTake === 1 && joinLen(indices.slice(cursor)) <= 22) {
          bestTake = remainingCount;
        }
        take = bestTake;
      }

      const rowIndices = indices.slice(cursor, cursor + take);
      const textLen = joinLen(rowIndices);
      const tier = take === 1
        ? (rowIndices[0] === words.length - 1 ? "medium" : "large")
        : (textLen >= 15 || take >= 4 ? "small" : "medium");

      rows.push({
        wordIndices: rowIndices,
        tier
      });
      cursor += take;
    }
  }

  function buildPosterRows(text) {
    if (text === posterLayoutCacheKey && posterLayoutCache.length > 0) {
      return posterLayoutCache;
    }

    const words = String(text || "").trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      posterLayoutCacheKey = text;
      posterLayoutCache = [];
      return posterLayoutCache;
    }

    if (words.length === 1) {
      posterLayoutCacheKey = text;
      posterLayoutCache = [{ wordIndices: [0], tier: "hero" }];
      return posterLayoutCache;
    }

    if (words.length === 2) {
      const s0 = scorePosterWord(words[0], 0, 2);
      const s1 = scorePosterWord(words[1], 1, 2);
      const heroIdx = s1 >= s0 ? 1 : 0;
      posterLayoutCacheKey = text;
      posterLayoutCache = [
        { wordIndices: [0], tier: heroIdx === 0 ? "hero" : "large" },
        { wordIndices: [1], tier: heroIdx === 1 ? "hero" : "medium" }
      ];
      return posterLayoutCache;
    }

    const scores = words.map((w, i) => scorePosterWord(w, i, words.length));
    let heroIdx = 0;
    let bestScore = -Infinity;
    for (let i = 0; i < words.length; i++) {
      // Avoid making idx 0 the primary hero when phrase has >=4 words and a strong climax word later
      const adj = (words.length >= 4 && i === 0) ? scores[i] - 2.0 : scores[i];
      if (adj > bestScore) {
        bestScore = adj;
        heroIdx = i;
      }
    }

    const standalone = new Set([heroIdx]);
    const clean0 = normalizePosterWord(words[0]);
    if (words.length >= 5 && heroIdx >= 2 && (POSTER_OPENER_WORDS.has(clean0) || scores[0] >= 3.0)) {
      standalone.add(0);
    }

    // Also isolate closing payoff word when hero sits right before the end (e.g. "YOU / LEAVING", "LOVE / YOU")
    if (heroIdx === words.length - 2 && words[words.length - 1].length >= 2) {
      standalone.add(words.length - 1);
    }

    const rows = [];
    let buffer = [];
    for (let i = 0; i < words.length; i++) {
      if (standalone.has(i)) {
        if (buffer.length > 0) {
          packPosterRun(buffer, words, rows);
          buffer = [];
        }
        let tier = "large";
        if (i === heroIdx) {
          tier = "hero";
        } else if (i === words.length - 1 && words[i].length <= words[heroIdx].length && scores[i] < scores[heroIdx]) {
          tier = "medium";
        }
        rows.push({ wordIndices: [i], tier });
      } else {
        buffer.push(i);
      }
    }
    if (buffer.length > 0) {
      packPosterRun(buffer, words, rows);
    }

    posterLayoutCacheKey = text;
    posterLayoutCache = rows;
    return rows;
  }

  function measureOpticalWidthFactor(str) {
    let sum = 0;
    for (let i = 0; i < str.length; i++) {
      const ch = str[i].toUpperCase();
      if (ch === " ") sum += 0.30;
      else if ("I1!'.,|".includes(ch)) sum += 0.34;
      else if ("MW".includes(ch)) sum += 0.84;
      else if ("ABCDEFGHJKLNOPQRSTUVXYZ".includes(ch)) sum += 0.63;
      else sum += 0.56;
    }
    return Math.max(1.4, sum);
  }

  function computePosterRowSizes(rows, words, fontScale) {
    const scale = Math.max(0.65, Math.min(1.8, fontScale || 1.0));
    const targetBlockWidth = 285 * Math.min(1.35, 0.72 + scale * 0.28);

    const bounds = {
      hero: [34 * scale, 74 * scale],
      large: [26 * scale, 60 * scale],
      medium: [18 * scale, 36 * scale],
      small: [14 * scale, 22 * scale]
    };

    const sizes = rows.map((row) => {
      const rowText = row.wordIndices.map((idx) => words[idx]).join(" ");
      const optical = measureOpticalWidthFactor(rowText);
      const fitPx = targetBlockWidth / optical;
      const [minPx, maxPx] = bounds[row.tier] || bounds.medium;
      return Math.max(minPx, Math.min(maxPx, fitPx));
    });

    const totalHeight = sizes.reduce((acc, px) => acc + px * 0.92, 0);
    const maxStageHeight = 360 * Math.min(1.35, 0.72 + scale * 0.28);
    if (totalHeight > maxStageHeight && totalHeight > 0) {
      const shrink = maxStageHeight / totalHeight;
      return sizes.map((px) => Math.max(12, px * shrink));
    }
    return sizes;
  }

  function updatePosterReveal(progress, isSynced) {
    if (!cachedWordEls || cachedWordEls.length === 0) {
      return;
    }

    const effectiveProgress = isSynced ? Math.min(1, progress + 0.04) : 1;
    let currentIdx = -1;
    let revealedUntil = isSynced ? 0 : cachedWordEls.length - 1;

    for (let i = 0; i < wordTimingsCache.length; i++) {
      if (effectiveProgress >= wordTimingsCache[i].start) {
        revealedUntil = i;
      }
      if (currentIdx === -1 && progress >= wordTimingsCache[i].start && progress < wordTimingsCache[i].end) {
        currentIdx = i;
      }
    }
    if (progress >= 0.999 && wordTimingsCache.length > 0) {
      currentIdx = wordTimingsCache.length - 1;
    }

    const posterSig = `${wordTimingsCacheKey}|${revealedUntil}|${currentIdx}`;
    if (posterSig === lastWordSignature) {
      return;
    }
    lastWordSignature = posterSig;

    for (let i = 0; i < cachedWordEls.length; i++) {
      const el = cachedWordEls[i];
      const shouldReveal = !isSynced || i <= revealedUntil;
      if (shouldReveal) {
        if (!el.classList.contains("is-revealed")) {
          el.classList.add("is-revealed");
        }
      } else if (el.classList.contains("is-revealed")) {
        el.classList.remove("is-revealed");
      }

      const isCurrent = i === currentIdx;
      if (isCurrent) {
        if (!el.classList.contains("is-current")) {
          el.classList.add("is-current");
        }
      } else if (el.classList.contains("is-current")) {
        el.classList.remove("is-current");
      }
    }
  }

  function updateWordHighlightClasses(progress) {
    if (!cachedWordEls || cachedWordEls.length === 0) {
      return;
    }

    let currentIdx = -1;
    for (let i = 0; i < wordTimingsCache.length; i++) {
      if (progress >= wordTimingsCache[i].start && progress < wordTimingsCache[i].end) {
        currentIdx = i;
        break;
      }
    }
    if (progress >= 0.999 && wordTimingsCache.length > 0) {
      currentIdx = wordTimingsCache.length - 1;
    }

    const wordSig = `${wordTimingsCacheKey}|${currentIdx}`;
    if (wordSig === lastWordSignature) {
      return;
    }
    lastWordSignature = wordSig;

    for (let i = 0; i < cachedWordEls.length; i++) {
      const el = cachedWordEls[i];
      el.classList.remove("is-past", "is-current", "is-future");
      if (currentIdx === -1) {
        el.classList.add("is-future");
      } else if (i < currentIdx) {
        el.classList.add("is-past");
      } else if (i === currentIdx) {
        el.classList.add("is-current");
      } else {
        el.classList.add("is-future");
      }
    }
  }

  function createInterludeDots() {
    const dots = document.createElement("div");
    dots.className = "interlude-dots";
    dots.appendChild(document.createElement("span"));
    dots.appendChild(document.createElement("span"));
    dots.appendChild(document.createElement("span"));
    return dots;
  }

  function renderLinesView(lineState) {
    const style = (state.desktopLyrics && state.desktopLyrics.style) || "kineticPop";
    const lines = lineState.lines;
    const idx = lineState.activeIdx;
    const lineAt = (i) => (i >= 0 && i < lines.length ? lines[i].text : "");

    const prev2 = lineAt(idx - 2);
    const prev1 = lineAt(idx - 1);
    const activeText = lineState.interlude ? "__INTERLUDE__" : lineAt(idx);
    const next1 = idx === -1 ? (lineState.nextLine || "") : lineAt(idx + 1);
    const next2 = idx === -1 ? lineAt(1) : lineAt(idx + 2);

    const fontScale = Number(state.desktopLyrics?.fontScale) || 1.0;
    const scaleSig = style === "posterPunch" ? `|${fontScale.toFixed(2)}` : "";
    const contextSig = style === "depth3d"
      ? `|${prev2}|${prev1}|${next2}`
      : (style === "frostedEditorial" ? `|${prev1}` : "");
    const sig = `${style}|${idx}|${lineState.interlude ? "1" : "0"}|${activeText}|${next1}${contextSig}${scaleSig}`;
    if (sig !== lastRenderedSignature) {
      lastRenderedSignature = sig;
      lastWordSignature = "";
      cachedWordEls = [];
      viewportEl.innerHTML = "";

      if (style === "posterPunch") {
        const poster = document.createElement("div");
        poster.className = "poster-stage";

        if (activeText === "__INTERLUDE__") {
          poster.appendChild(createInterludeDots());
        } else {
          const windows = computeWordWindows(activeText);
          const words = windows.map((w) => w.word);
          const rows = buildPosterRows(activeText);
          const rowSizes = computePosterRowSizes(rows, words, fontScale);
          const wordElsByIndex = new Array(words.length);

          rows.forEach((row, rowIdx) => {
            const rowEl = document.createElement("div");
            rowEl.className = `poster-row tier-${row.tier}` + (row.tier === "hero" ? " is-hero-row" : "");
            rowEl.style.fontSize = `${rowSizes[rowIdx].toFixed(1)}px`;

            row.wordIndices.forEach((wIdx) => {
              const span = document.createElement("span");
              span.className = "poster-word" + (wIdx === 0 || !lineState.synced ? " is-revealed" : "");
              span.textContent = words[wIdx];
              wordElsByIndex[wIdx] = span;
              rowEl.appendChild(span);
            });

            poster.appendChild(rowEl);
          });

          cachedWordEls = wordElsByIndex.filter(Boolean);
        }

        viewportEl.appendChild(poster);
      } else if (style === "depth3d") {
        const wrap = document.createElement("div");
        wrap.className = "depth3d-stage";

        const makeSlot = (text, cls) => {
          const el = document.createElement("div");
          el.className = `depth-slot ${cls}` + (text ? "" : " slot-empty");
          if (text === "__INTERLUDE__") {
            el.appendChild(createInterludeDots());
          } else {
            el.textContent = text;
          }
          return el;
        };

        wrap.appendChild(makeSlot(prev2, "slot-prev2"));
        wrap.appendChild(makeSlot(prev1, "slot-prev1"));
        wrap.appendChild(makeSlot(activeText, "slot-active"));
        wrap.appendChild(makeSlot(next1, "slot-next1"));
        wrap.appendChild(makeSlot(next2, "slot-next2"));
        viewportEl.appendChild(wrap);
      } else if (style === "frostedEditorial") {
        const card = document.createElement("div");
        card.className = "editorial-card";

        if (prev1) {
          const prevEl = document.createElement("div");
          prevEl.className = "editorial-prev";
          prevEl.textContent = prev1;
          card.appendChild(prevEl);
        }

        const activeEl = document.createElement("div");
        activeEl.className = "editorial-active";
        if (activeText === "__INTERLUDE__") {
          activeEl.appendChild(createInterludeDots());
        } else {
          activeEl.appendChild(createWordElements(activeText, "editorial-word"));
        }
        card.appendChild(activeEl);

        if (next1) {
          const nextEl = document.createElement("div");
          nextEl.className = "editorial-next";
          nextEl.textContent = next1;
          card.appendChild(nextEl);
        }

        const track = document.createElement("div");
        track.className = "editorial-progress-track";
        const fill = document.createElement("div");
        fill.className = "editorial-progress-fill";
        track.appendChild(fill);
        card.appendChild(track);

        viewportEl.appendChild(card);
      } else if (style === "beatGlow") {
        const wrap = document.createElement("div");
        wrap.className = "beatglow-wrap";

        const hero = document.createElement("div");
        hero.className = "beatglow-hero";
        if (activeText === "__INTERLUDE__") {
          hero.appendChild(createInterludeDots());
        } else {
          hero.textContent = activeText;
        }
        wrap.appendChild(hero);

        if (next1) {
          const next = document.createElement("div");
          next.className = "beatglow-next";
          next.textContent = next1;
          wrap.appendChild(next);
        }

        viewportEl.appendChild(wrap);
      } else {
        const stack = document.createElement("div");
        stack.className = "kinetic-stack";

        if (prev1) {
          const prevEl = document.createElement("div");
          prevEl.className = "kinetic-context-line";
          prevEl.textContent = prev1;
          stack.appendChild(prevEl);
        }

        const hero = document.createElement("div");
        hero.className = "kinetic-hero";
        if (activeText === "__INTERLUDE__") {
          hero.appendChild(createInterludeDots());
        } else {
          hero.appendChild(createWordElements(activeText, "kinetic-word"));
        }
        stack.appendChild(hero);

        if (next1) {
          const nextEl = document.createElement("div");
          nextEl.className = "kinetic-context-line";
          nextEl.textContent = next1;
          stack.appendChild(nextEl);
        }

        viewportEl.appendChild(stack);
      }
    }

    if (style === "frostedEditorial") {
      const nextProgressStr = (Math.round(lineState.progress * 60) / 60).toFixed(2);
      if (nextProgressStr !== lastProgressStr) {
        lastProgressStr = nextProgressStr;
        stageEl.style.setProperty("--line-progress", nextProgressStr);
      }
    }

    if (!lineState.interlude) {
      const wordProg = typeof lineState.wordProgress === "number" ? lineState.wordProgress : lineState.progress;
      if (style === "posterPunch") {
        updatePosterReveal(wordProg, lineState.synced);
      } else if (style === "kineticPop" || style === "frostedEditorial") {
        updateWordHighlightClasses(wordProg);
      }
    }
  }

  function updateStageAudioVars() {
    const reactiveOn = state.desktopLyrics?.audioReactive !== false && state.media?.status === "playing";
    const bassQ = reactiveOn ? Math.round(smoothBass * 60) / 60 : 0;
    const nextBeatScale = (1 + bassQ * 0.032).toFixed(3);
    const nextAuraScale = (0.94 + bassQ * 0.34).toFixed(2);
    const nextAuraOpacity = Math.min(1, 0.38 + bassQ * 0.52).toFixed(2);

    if (nextBeatScale !== lastBeatScaleStr) {
      lastBeatScaleStr = nextBeatScale;
      stageEl.style.setProperty("--beat-scale", nextBeatScale);
    }
    if (nextAuraScale !== lastAuraScaleStr) {
      lastAuraScaleStr = nextAuraScale;
      stageEl.style.setProperty("--aura-scale", nextAuraScale);
    }
    if (nextAuraOpacity !== lastAuraOpacityStr) {
      lastAuraOpacityStr = nextAuraOpacity;
      stageEl.style.setProperty("--aura-opacity", nextAuraOpacity);
    }
  }

  function renderFrame() {
    const cfg = state.desktopLyrics || {};
    const media = state.media || {};
    const songTimeMs = getCurrentSongTimeMs();
    const activeState = cfg.enabled && media.active && media.status !== "stopped" && media.status !== "closed"
      ? findActiveLineState(songTimeMs)
      : null;

    if (!activeState) {
      rootEl.classList.add("is-hidden");
      return false;
    }

    rootEl.classList.remove("is-hidden");
    renderLinesView(activeState);
    updateStageAudioVars();
    return true;
  }

  function tick(nowPerf) {
    rafId = null;

    if (nowPerf - lastTickPerf < FRAME_INTERVAL_MS) {
      rafId = requestAnimationFrame(tick);
      return;
    }
    lastTickPerf = nowPerf;

    const cfg = state.desktopLyrics || {};
    const media = state.media || {};
    const reactiveEnabled = cfg.audioReactive !== false && media.status === "playing";

    if (!reactiveEnabled) {
      smoothAudio = smoothAudio > 0.005 ? smoothAudio * 0.72 : 0;
      smoothBass = smoothBass > 0.005 ? smoothBass * 0.7 : 0;
    } else {
      smoothAudio *= 0.9;
      smoothBass *= 0.84;
    }

    const visible = renderFrame();
    const stillPlaying = visible && media.status === "playing";
    const stillSettling = visible && (smoothAudio > 0.005 || smoothBass > 0.005);

    if (stillPlaying || stillSettling) {
      rafId = requestAnimationFrame(tick);
    }
  }

  function scheduleTick() {
    if (rafId !== null) {
      return;
    }
    const cfg = state.desktopLyrics || {};
    const media = state.media || {};
    if (!cfg.enabled || !media.active || media.status === "stopped" || media.status === "closed") {
      renderFrame();
      return;
    }
    if (media.status === "playing" || smoothAudio > 0.005 || smoothBass > 0.005) {
      rafId = requestAnimationFrame(tick);
    } else {
      // Paused with settled audio: render the paused line once and stay asleep cleanly.
      renderFrame();
    }
  }

  function applyStatePayload(payload) {
    if (!payload || typeof payload !== "object") {
      return;
    }

    state = {
      ...state,
      ...payload,
      receivedPerfMs: performance.now()
    };
    applyThemeStyles();
    renderFrame();
    scheduleTick();
  }

  function applySyncPayload(payload) {
    if (!payload || typeof payload !== "object") {
      return;
    }

    if (payload.media) {
      state.media = payload.media;
    }
    if (typeof payload.receivedAtMs === "number") {
      state.receivedAtMs = payload.receivedAtMs;
    }
    state.receivedPerfMs = performance.now();
    applyTrackBadge();
    renderFrame();
    scheduleTick();
  }

  if (window.paralineLyrics) {
    window.paralineLyrics.onStateUpdate((payload) => {
      applyStatePayload(payload);
    });

    if (typeof window.paralineLyrics.onSyncUpdate === "function") {
      window.paralineLyrics.onSyncUpdate((payload) => {
        applySyncPayload(payload);
      });
    }

    window.paralineLyrics.onAudioLevel((payload) => {
      if (!state.desktopLyrics?.audioReactive || state.media?.status !== "playing") {
        return;
      }
      const val = Number.isFinite(payload?.value) ? Math.max(0, Math.min(1, payload.value)) : 0;
      const bass = Number.isFinite(payload?.bass) ? Math.max(0, Math.min(1, payload.bass)) : val;

      if (val > smoothAudio) {
        smoothAudio += (val - smoothAudio) * 0.58;
      } else {
        smoothAudio += (val - smoothAudio) * 0.22;
      }

      if (bass > smoothBass) {
        smoothBass += (bass - smoothBass) * 0.68;
      } else {
        smoothBass += (bass - smoothBass) * 0.2;
      }

      scheduleTick();
    });

    window.paralineLyrics.getState().then((initialPayload) => {
      applyStatePayload(initialPayload);
    }).catch(() => {});
  }
})();
