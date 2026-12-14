(() => {
  const { clamp01, hexToRgb } = window.ParalineShared;

  // ============================================================================
  // Polaris: a quiet polar night around the desktop.
  //
  // Composition: a crown of drifting glacial mist hangs from the top edge,
  // wraps into the upper corners and thins down the sides; a faint frozen haze
  // lies along the bottom. The center of the screen is never touched.
  //
  // Rendering: the atmosphere (night base, three mist depths, frozen light,
  // shimmer) is drawn into a small offscreen buffer (1/6 - 1/10 resolution)
  // and scaled up with smoothing, which diffuses every edge like light in
  // frozen air without per-pixel work or shadowBlur. Frost particles are drawn
  // crisp on top. Without an offscreen canvas the atmosphere is drawn directly.
  //
  //   A. polar mist     organic mist banks (2D value noise, not sine waves) in
  //                     three depths drifting at different speeds
  //   B. frozen light   wide diffuse pools of icy light travelling slowly
  //                     along the edges through the mist
  //   C. frost          a few tiny particles that occasionally catch light
  //   D. depth          far / mid / near layers with their own speed, reach,
  //                     color and opacity
  //
  // Audio (audioBands, or smoothedLevel for any missing band). During a song
  // the renderer's level barely moves, so each band is also compared with its
  // own running average: the theme follows what changes in the music (kicks,
  // swells, hi-hats) at any volume, with smooth attack and release.
  //   overall energy -> atmosphere intensity and mist depth, plus slow swells
  //   bass           -> the ambient light and frozen light breathe out on kicks
  //   mids           -> mist deformation, drift and morph speed
  //   highs          -> soft localized shimmer and brighter frost
  // ============================================================================

  const BLACK = [0, 0, 0];
  const WHITE = [255, 255, 255];
  const LAVENDER = [196, 181, 253];

  // Color temperature presets.
  const HEX_PALETTES = {
    polar: { night: "#050b1a", deep: "#1e3a8a", glacier: "#38bdf8", ice: "#a5f3fc", silver: "#e0f2fe", violet: "#c4b5fd" },
    glacial: { night: "#03131b", deep: "#155e75", glacier: "#22d3ee", ice: "#cffafe", silver: "#f0fdff", violet: "#a5b4fc" },
    twilight: { night: "#0a0a1f", deep: "#3730a3", glacier: "#93c5fd", ice: "#c7d2fe", silver: "#f5f3ff", violet: "#c4b5fd" }
  };
  const PALETTES = Object.fromEntries(Object.entries(HEX_PALETTES).map(([key, colors]) => [
    key,
    Object.fromEntries(Object.entries(colors).map(([name, hex]) => [name, hexToRgb(hex)]))
  ]));

  const INTENSITY_FACTORS = { low: 0.72, medium: 1, high: 1.3 };
  const DENSITY_FACTORS = { low: 0.7, medium: 1, high: 1.35 };
  const MOTION_FACTORS = { calm: 0.6, balanced: 1, energetic: 1.5 };
  const PARTICLE_COUNTS = { off: 0, subtle: 26, medium: 44, rich: 70 };

  // Per-edge composition: the crown at the top, thinner sides, a faint floor.
  const EDGE_STYLES = {
    top: { depth: 1, strength: 1, light: 1, weight: 0.5 },
    left: { depth: 0.62, strength: 0.55, light: 0.5, weight: 0.15 },
    right: { depth: 0.62, strength: 0.55, light: 0.5, weight: 0.15 },
    bottom: { depth: 0.48, strength: 0.42, light: 0.35, weight: 0.2 }
  };
  // The buffer stores the atmosphere at this gain and is drawn back at 1/gain,
  // so faint alphas keep their 8-bit precision instead of banding when scaled.
  const BUFFER_GAIN = 2;
  // Each mist bank is feathered by stacking shrinking copies of its silhouette.
  const FEATHER_SCALES = [1, 0.87, 0.74];
  const LOGICAL_EDGES = ["top", "left", "right", "bottom"];
  const EDGE_SEEDS = { top: 0, left: 101, right: 211, bottom: 307 };

  // Depth of the top crown in px at 1080p, before audio.
  const CROWN_DEPTH = 118;
  const NIGHT_ALPHA = 0.07;
  const MAX_DEPTH_FRACTION = 0.13;   // of the screen height (or width for sides)
  const SIDE_TAPER_END = 0.8;        // sides thin out over the top 80% of the height
  const SIDE_TAPER_FLOOR = 0.35;

  // Mist depths: far (large, slow, dim) to near (finer, faster). wavelength in
  // px at 1080p, drift in px/s, morph in noise units/s.
  const MIST_LAYERS = [
    { reach: 1.0, base: 0.64, amp: 0.5, wavelength: 560, drift: 5, morph: 0.035, alpha: 0.28 },
    { reach: 0.82, base: 0.52, amp: 0.56, wavelength: 340, drift: 9, morph: 0.05, alpha: 0.24 },
    { reach: 0.6, base: 0.42, amp: 0.6, wavelength: 210, drift: 14, morph: 0.07, alpha: 0.2 }
  ];

  const BUDGETS = {
    quality: { divisor: 6, layers: [0, 1, 2], feather: 3, step: 16, shimmer: true, particleScale: 1, halos: true },
    balanced: { divisor: 8, layers: [0, 1, 2], feather: 2, step: 20, shimmer: true, particleScale: 0.85, halos: false },
    performance: { divisor: 10, layers: [0, 2], feather: 1, step: 28, shimmer: false, particleScale: 0.6, halos: false }
  };

  const LIGHT_SPACING = 540;         // px at 1080p between frozen-light pools
  const LIGHT_WIDTH = [170, 380];
  const LIGHT_SPEED = 15;            // px/s at 1080p
  const SHIMMER_SPACING = 250;
  const MAX_PARTICLES = 96;
  const RNG_SEED = 0x2f6a91c3;

  // Timing and audio response.
  const DEFAULT_FRAME_DELTA = 1 / 60;
  const MAX_FRAME_DELTA = 0.05;
  const MIN_FRAME_DELTA = 0.001;
  const ENERGY_ATTACK_RATE = 1.1;
  const ENERGY_RELEASE_RATE = 0.3;
  const BAND_RATES = {
    bass: [3.5, 1.2],
    mids: [2.5, 1.0],
    highs: [6, 2.5]
  };

  // Bass beat detection (same approach as the other v3.0 themes), with a slow
  // bloom so beats read as the light breathing, never as flashes.
  const BASS_AVERAGE_RATE = 1.4;
  const BEAT_THRESHOLD_SCALE = 1.22;
  const BEAT_THRESHOLD_OFFSET = 0.035;
  const BEAT_MIN_RISE_RATE = 0.9;
  const BEAT_COOLDOWN = 0.18;
  // Rise in ~0.1 s, fall to ~25% before the next beat at 120 BPM: the light
  // breathes with the kicks instead of staying lit.
  const BLOOM_ATTACK_RATE = 11;
  const BLOOM_RELEASE_RATE = 4.5;
  const BLOOM_TARGET_DECAY = 7;

  // Relative band envelopes: each band is compared with its own running
  // average and spread, so the theme reacts to what changes in the music at
  // any volume instead of to a level that sits still during a song.
  const TRACK_AVERAGE_RATE = 0.7;
  const TRACK_SPREAD_RATE = 0.5;
  // Noise floors: wobbles smaller than these never read as peaks. Highs move
  // far less than bass in mastered music, so their floor is lower.
  const ENVELOPE_RATES = {
    bass: [8, 4.5],
    mids: [2.2, 1.1],
    highs: [14, 5],
    swell: [1.4, 0.7]
  };

  // Treble transients: a soft shimmer impulse.
  const HIGHS_AVERAGE_RATE = 3;
  const SPARKLE_MIN_ONSET = 0.02;
  const SPARKLE_MIN_RISE_RATE = 0.6;
  const SPARKLE_COOLDOWN = 0.07;
  const SPARKLE_DECAY_RATE = 2.2;

  // --- State ------------------------------------------------------------------

  let lastTime = null;
  let simTime = 0;
  let energy = 0;
  const bands = { bass: 0, mids: 0, highs: 0 };
  let bassAverage = null;
  let lastBass = 0;
  let lastBeatAt = -Infinity;
  let bloomTarget = 0;
  let bloom = 0;
  let highsAverage = null;
  let lastHighs = 0;
  let lastSparkleAt = -Infinity;
  let sparkle = 0;
  // Running average / spread per signal, and the smoothed relative envelopes.
  const trackers = {
    level: { avg: null, spread: 0.05, floor: 0.03 },
    bass: { avg: null, spread: 0.05, floor: 0.03 },
    mids: { avg: null, spread: 0.05, floor: 0.02 },
    highs: { avg: null, spread: 0.05, floor: 0.012 }
  };
  const envelopes = { bass: 0, mids: 0, highs: 0, swell: 0.5 };
  const layerDrift = new Float64Array(MIST_LAYERS.length);
  const layerMorph = new Float64Array(MIST_LAYERS.length);
  let lightTravel = 0;
  let lightTime = 0;
  let shimmerTime = 0;
  let violetTime = 0;
  let rngState = RNG_SEED;
  let lastParticleKey = "";

  const particles = Array.from({ length: MAX_PARTICLES }, () => ({
    active: false, edge: "top", p: 0, d: 0, speed: 0, bob: 0, bobRate: 0, bobPhase: 0,
    age: 0, life: 1, fadeOut: Infinity, radius: 1, base: 0.08, glintRate: 0.2, glintPhase: 0
  }));

  const edgePool = LOGICAL_EDGES.map((logical) => ({
    logical, screen: logical, horizontal: true, length: 0, offset: 0, mirrored: false,
    depth: 0, strength: 0, light: 0, seed: EDGE_SEEDS[logical], width: 0, height: 0
  }));
  const activeEdges = [];

  let buffer = null;
  let paletteCacheKey = null;
  let paletteCacheValue = null;

  // --- Helpers ------------------------------------------------------------------

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function smoothstep(edge0, edge1, value) {
    const t = clamp01((value - edge0) / (edge1 - edge0));
    return t * t * (3 - 2 * t);
  }

  function mix(a, b, t) {
    return [
      Math.round(a[0] + (b[0] - a[0]) * t),
      Math.round(a[1] + (b[1] - a[1]) * t),
      Math.round(a[2] + (b[2] - a[2]) * t)
    ];
  }

  function rgba(color, alpha) {
    return `rgba(${color[0]}, ${color[1]}, ${color[2]}, ${alpha})`;
  }

  function rgb(color) {
    return `rgb(${color[0]}, ${color[1]}, ${color[2]})`;
  }

  function random() {
    rngState = (rngState + 0x6d2b79f5) | 0;
    let t = rngState;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  // Stateless integer hash -> [0, 1).
  function hash2(ix, iy) {
    let h = (Math.imul(ix | 0, 374761393) + Math.imul(iy | 0, 668265263)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  }

  // Smooth 2D value noise in [0, 1]; non-periodic, so motion never loops.
  function noise2(x, y) {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = x - ix;
    const fy = y - iy;
    const sx = fx * fx * (3 - 2 * fx);
    const sy = fy * fy * (3 - 2 * fy);
    const a = hash2(ix, iy);
    const b = hash2(ix + 1, iy);
    const c = hash2(ix, iy + 1);
    const d = hash2(ix + 1, iy + 1);
    return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
  }

  // Three octaves of value noise, roughly in [0.15, 0.85].
  function fbm(x, y) {
    return 0.55 * noise2(x, y) + 0.3 * noise2(x * 2.03 + 17.1, y * 1.7 + 3.3) + 0.15 * noise2(x * 4.1 + 41.7, y * 2.9 + 9.1);
  }

  // --- Settings -------------------------------------------------------------

  // Polaris is ambient: audio reach is fixed at the medium level of the other
  // themes; Ambient Intensity scales the look instead.
  function getPolarisAudioMultiplier() {
    return 3.0;
  }

  // Ambient Intensity slider (customSensitivity 1-100): 30 = medium.
  function getIntensityFactor(settings = {}) {
    if (settings.intensity === "custom") {
      const value = Number.isFinite(settings.customSensitivity) ? settings.customSensitivity : 30;
      return clamp(value / 30, 0.3, 2.2);
    }
    return INTENSITY_FACTORS[settings.intensity] || INTENSITY_FACTORS.medium;
  }

  // Density Gap slider (customGap 2-30): higher gap = thinner mist; 7 = medium.
  function getDensityFactor(settings = {}) {
    if (settings.density === "custom") {
      const gap = Number.isFinite(settings.customGap) ? clamp(settings.customGap, 2, 30) : 7;
      return clamp(Math.pow(7 / gap, 0.6), 0.45, 1.8);
    }
    return DENSITY_FACTORS[settings.density] || DENSITY_FACTORS.medium;
  }

  // Movement Speed slider (customSpeed 1-100): 30 = balanced.
  function getMotionFactor(settings = {}) {
    if (settings.motionStyle === "custom") {
      const speed = Number.isFinite(settings.customSpeed) ? settings.customSpeed : 30;
      return clamp(speed / 30, 0.1, 3);
    }
    return MOTION_FACTORS[settings.motionStyle] || MOTION_FACTORS.balanced;
  }

  function getParticleTarget(settings, budget, width, height) {
    const base = PARTICLE_COUNTS[settings.frostParticles] ?? PARTICLE_COUNTS.subtle;
    const sizeScale = clamp(Math.sqrt((width + height) / 3000), 0.6, 1.5);
    return Math.min(MAX_PARTICLES, Math.round(base * budget.particleScale * sizeScale));
  }

  // Palette: { night, deep, glacier, ice, silver, violet }. Custom colors are
  // [deep, glacier, silver]; invalid entries are dropped (one valid color
  // fills the ramp, two get a lifted highlight); none -> polar.
  function getPolarisPalette(settings = {}) {
    if (settings.colorStyle !== "custom") {
      return PALETTES[settings.colorStyle] || PALETTES.polar;
    }
    const key = JSON.stringify(settings.customColors);
    if (key === paletteCacheKey) {
      return paletteCacheValue;
    }
    const valid = Array.isArray(settings.customColors)
      ? settings.customColors.map((value) => (typeof value === "string" ? hexToRgb(value) : null)).filter(Boolean)
      : [];
    let palette = PALETTES.polar;
    if (valid.length > 0) {
      let [deep, glacier, silver] = valid;
      if (valid.length === 1) {
        deep = mix(valid[0], BLACK, 0.35);
        glacier = valid[0];
        silver = mix(valid[0], WHITE, 0.65);
      } else if (valid.length === 2) {
        silver = mix(glacier, WHITE, 0.6);
      }
      palette = {
        night: mix(deep, BLACK, 0.75),
        deep,
        glacier,
        ice: mix(glacier, silver, 0.5),
        silver,
        violet: mix(silver, LAVENDER, 0.5)
      };
    }
    paletteCacheKey = key;
    paletteCacheValue = palette;
    return palette;
  }

  // --- Edges ----------------------------------------------------------------

  function mirrorSide(side, isMirrored) {
    if (!isMirrored) return side;
    if (side === "left") return "right";
    if (side === "right") return "left";
    return side;
  }

  // Corner glows touching a suppressed seam are skipped, unless both opposite
  // seams on that axis are suppressed (center display of three).
  function isCornerVisible(h, v, suppressed) {
    const horizontalSeam = suppressed[h] && !(suppressed.left && suppressed.right);
    const verticalSeam = suppressed[v] && !(suppressed.top && suppressed.bottom);
    return !horizontalSeam && !verticalSeam;
  }

  // Fills activeEdges (no allocation) with the edges to draw this frame.
  function resolveEdges(settings, width, height, crownDepth) {
    const suppressed = settings.suppressedEdges || {};
    const isMirrored = Boolean(settings.isMirrored);
    const panoramic = settings.panoramic || {};
    const xOffset = Number.isFinite(panoramic.xOffset)
      ? panoramic.xOffset
      : (Number.isFinite(settings.xOffset) ? settings.xOffset : 0);
    const yOffset = Number.isFinite(panoramic.yOffset) ? panoramic.yOffset : 0;
    activeEdges.length = 0;
    for (const edge of edgePool) {
      const screen = mirrorSide(edge.logical, isMirrored);
      if (suppressed[screen]) continue;
      const style = EDGE_STYLES[edge.logical];
      edge.screen = screen;
      edge.horizontal = screen === "top" || screen === "bottom";
      edge.length = edge.horizontal ? width : height;
      edge.mirrored = edge.horizontal && isMirrored;
      edge.offset = edge.horizontal ? xOffset : yOffset;
      edge.depth = crownDepth * style.depth;
      edge.strength = style.strength;
      edge.light = style.light;
      edge.width = width;
      edge.height = height;
      activeEdges.push(edge);
    }
    return activeEdges;
  }

  // Along-edge coordinates: s = screen position (x, or y on the sides), u =
  // global flow position (s + offset, mirrored like shared.js sampleX).
  function toGlobal(edge, s) {
    return edge.mirrored ? edge.length - s + edge.offset : s + edge.offset;
  }

  function toLocal(edge, u) {
    return edge.mirrored ? edge.length + edge.offset - u : u - edge.offset;
  }

  // Screen point at along-edge position s and inward distance d, written to
  // PX / PY so the per-frame loops allocate nothing.
  let PX = 0;
  let PY = 0;
  function setPoint(edge, s, d) {
    if (edge.screen === "top") { PX = s; PY = d; }
    else if (edge.screen === "bottom") { PX = s; PY = edge.height - d; }
    else if (edge.screen === "left") { PX = d; PY = s; }
    else { PX = edge.width - d; PY = s; }
  }

  // Sides thin out from the top corner downward, so the crown pours into them.
  function edgeProfile(edge, s) {
    if (edge.horizontal) return 1;
    return SIDE_TAPER_FLOOR + (1 - SIDE_TAPER_FLOOR) * (1 - smoothstep(0, edge.height * SIDE_TAPER_END, s));
  }

  function edgeRect(context, edge, s0, s1, d) {
    setPoint(edge, s0, 0);
    const ax = PX;
    const ay = PY;
    setPoint(edge, s1, d);
    context.rect(Math.min(ax, PX), Math.min(ay, PY), Math.abs(PX - ax), Math.abs(PY - ay));
  }

  // Inward-facing linear gradient from the edge line to depth d.
  function edgeGradient(context, edge, d) {
    setPoint(edge, 0, 0);
    const x0 = PX;
    const y0 = PY;
    setPoint(edge, 0, d);
    return context.createLinearGradient(x0, y0, PX, PY);
  }

  // Soft elliptical glow: `along` is the radius along the edge, `across` the
  // radius toward the center. `half` draws only the inward half. stops is a
  // flat [position, color, position, color, ...] list.
  function fillGlow(context, edge, s, d, along, across, stops, half) {
    setPoint(edge, s, d);
    const rx = edge.horizontal ? along : across;
    const ry = edge.horizontal ? across : along;
    context.save();
    context.translate(PX, PY);
    context.scale(rx, ry);
    const gradient = context.createRadialGradient(0, 0, 0, 0, 0, 1);
    for (let i = 0; i < stops.length; i += 2) gradient.addColorStop(stops[i], stops[i + 1]);
    context.fillStyle = gradient;
    context.beginPath();
    if (!half) context.rect(-1, -1, 2, 2);
    else if (edge.screen === "top") context.rect(-1, 0, 2, 1);
    else if (edge.screen === "bottom") context.rect(-1, -1, 2, 1);
    else if (edge.screen === "left") context.rect(0, -1, 1, 2);
    else context.rect(-1, -1, 1, 2);
    context.fill();
    context.restore();
  }

  // --- Offscreen buffer -------------------------------------------------------

  function createCanvas(width, height) {
    try {
      if (typeof document !== "undefined" && document && typeof document.createElement === "function") {
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        return canvas;
      }
      if (typeof OffscreenCanvas === "function") {
        return new OffscreenCanvas(width, height);
      }
    } catch (error) {
      return null;
    }
    return null;
  }

  // One small canvas reused across frames; resized with the screen.
  function getBuffer(width, height, divisor) {
    if (buffer && buffer.failed) return null;
    const bw = Math.max(1, Math.ceil(width / divisor));
    const bh = Math.max(1, Math.ceil(height / divisor));
    if (buffer && buffer.width === bw && buffer.height === bh && buffer.divisor === divisor) {
      return buffer;
    }
    const canvas = buffer ? buffer.canvas : createCanvas(bw, bh);
    const ctx = canvas && typeof canvas.getContext === "function" ? canvas.getContext("2d") : null;
    if (!ctx) {
      buffer = { failed: true };
      return null;
    }
    canvas.width = bw;
    canvas.height = bh;
    buffer = { canvas, ctx, width: bw, height: bh, divisor };
    return buffer;
  }

  // --- Motion / audio -------------------------------------------------------

  function getFrameDelta(time) {
    if (!Number.isFinite(time)) {
      return 0;
    }
    let delta;
    if (lastTime === null) {
      delta = DEFAULT_FRAME_DELTA;
    } else {
      const raw = time - lastTime;
      if (raw === 0) {
        delta = 0; // paused: freeze everything
      } else if (raw < 0) {
        delta = DEFAULT_FRAME_DELTA; // clock reset: one small step, no jump
      } else {
        delta = Math.min(MAX_FRAME_DELTA, Math.max(MIN_FRAME_DELTA, raw));
      }
    }
    lastTime = time;
    return delta;
  }

  // Each missing or invalid band falls back to the overall level.
  function resolveBand(audioBands, key, level) {
    const value = audioBands ? audioBands[key] : undefined;
    return typeof value === "number" && Number.isFinite(value) ? clamp01(value) : level;
  }

  function follow(current, target, rates, delta) {
    const rate = target > current ? rates[0] : rates[1];
    return current + (target - current) * (1 - Math.exp(-rate * delta));
  }

  // Updates a running average and spread; returns how far value sits above
  // the average in units of the spread (0 = average or below, 1 = a clear peak).
  function track(tracker, value, delta) {
    if (tracker.avg === null) {
      tracker.avg = value;
    }
    const deviation = value - tracker.avg;
    tracker.avg += deviation * (1 - Math.exp(-TRACK_AVERAGE_RATE * delta));
    tracker.spread += (Math.abs(deviation) - tracker.spread) * (1 - Math.exp(-TRACK_SPREAD_RATE * delta));
    tracker.spread = Math.max(tracker.floor, tracker.spread);
    return deviation / (tracker.spread * 2.2);
  }

  function updateAudio(delta, smoothedLevel, audioBands, motion, scale) {
    const level = clamp01(Number.isFinite(smoothedLevel) ? smoothedLevel : 0);
    const bass = resolveBand(audioBands, "bass", level);
    const mids = resolveBand(audioBands, "mids", level);
    const highs = resolveBand(audioBands, "highs", level);
    simTime += delta;

    energy = follow(energy, smoothstep(0.03, 0.6, level), [ENERGY_ATTACK_RATE, ENERGY_RELEASE_RATE], delta);
    bands.bass = follow(bands.bass, bass, BAND_RATES.bass, delta);
    bands.mids = follow(bands.mids, mids, BAND_RATES.mids, delta);
    bands.highs = follow(bands.highs, highs, BAND_RATES.highs, delta);

    // Relative envelopes. Silence has no peaks, so they settle to calm.
    const audible = smoothstep(0.02, 0.08, level);
    const relLevel = track(trackers.level, level, delta);
    const relBass = track(trackers.bass, bass, delta);
    const relMids = track(trackers.mids, mids, delta);
    const relHighs = track(trackers.highs, highs, delta);
    envelopes.bass = follow(envelopes.bass, clamp01(relBass) * audible, ENVELOPE_RATES.bass, delta);
    envelopes.mids = follow(envelopes.mids, clamp01(0.5 + 0.5 * relMids) * audible, ENVELOPE_RATES.mids, delta);
    envelopes.highs = follow(envelopes.highs, clamp01(relHighs) * audible, ENVELOPE_RATES.highs, delta);
    envelopes.swell = follow(envelopes.swell, clamp01(0.5 + 0.5 * relLevel), ENVELOPE_RATES.swell, delta);

    // Mids carry the mist: deformation speed and drift.
    const morphRate = motion * (0.5 + 1.0 * bands.mids + 1.2 * envelopes.mids);
    const driftRate = motion * (0.75 + 0.5 * bands.mids + 0.4 * envelopes.mids);
    MIST_LAYERS.forEach((layer, index) => {
      layerMorph[index] += delta * layer.morph * morphRate;
      layerDrift[index] += delta * layer.drift * scale * driftRate;
    });
    lightTravel += delta * LIGHT_SPEED * scale * motion * (0.75 + 0.5 * bands.mids);
    lightTime += delta * motion;
    shimmerTime += delta * (0.5 + 0.5 * motion);
    violetTime += delta * 0.02 * motion;

    // Bass: the light breathes out on kicks.
    if (bassAverage === null) {
      bassAverage = bass;
      lastBass = bass;
    }
    bloomTarget *= Math.exp(-BLOOM_TARGET_DECAY * delta);
    const bassRise = (bass - lastBass) / delta;
    if (bass > bassAverage * BEAT_THRESHOLD_SCALE + BEAT_THRESHOLD_OFFSET && bassRise > BEAT_MIN_RISE_RATE &&
        simTime - lastBeatAt >= BEAT_COOLDOWN) {
      lastBeatAt = simTime;
      const onset = Math.max(0, bass - bassAverage);
      bloomTarget = Math.max(bloomTarget, clamp01(0.45 + (onset / (0.25 + bassAverage * 0.75)) * 0.35 + bass * 0.2));
    }
    bloom = follow(bloom, bloomTarget, [BLOOM_ATTACK_RATE, BLOOM_RELEASE_RATE], delta);
    if (bloom < 1e-4 && bloomTarget < 1e-4) {
      bloom = 0;
      bloomTarget = 0;
    }
    bassAverage += (bass - bassAverage) * (1 - Math.exp(-BASS_AVERAGE_RATE * delta));
    lastBass = bass;

    // Highs: treble transients add a soft shimmer impulse.
    if (highsAverage === null) {
      highsAverage = highs;
      lastHighs = highs;
    }
    sparkle *= Math.exp(-SPARKLE_DECAY_RATE * delta);
    if (sparkle < 1e-4) sparkle = 0;
    const highsOnset = highs - highsAverage;
    const highsRise = (highs - lastHighs) / delta;
    if (highsOnset > Math.max(SPARKLE_MIN_ONSET, highsAverage * 0.25) && highsRise > SPARKLE_MIN_RISE_RATE &&
        simTime - lastSparkleAt >= SPARKLE_COOLDOWN) {
      lastSparkleAt = simTime;
      sparkle = Math.max(sparkle, clamp01(0.5 + highsOnset * 2.5));
    }
    highsAverage += (highs - highsAverage) * (1 - Math.exp(-HIGHS_AVERAGE_RATE * delta));
    lastHighs = highs;
  }

  // Bass light: a small steady part from the bass level, the rest from kicks.
  function getBassGlow() {
    return clamp01(0.12 * bands.bass + 0.62 * envelopes.bass + 0.62 * bloom);
  }

  function getShimmer() {
    return clamp01(0.15 * bands.highs + 1.05 * envelopes.highs + 0.6 * sparkle);
  }

  // Frozen-light pools on an edge form an infinite, hash-jittered lattice in
  // global coordinates that travels slowly; pool k is written to LC (center),
  // LH (half width) and LS (strength). lightRange sets LK0..LK1 for an edge.
  let LC = 0;
  let LH = 0;
  let LS = 0;
  let LK0 = 0;
  let LK1 = -1;
  function lightRange(edge, frame) {
    const spacing = LIGHT_SPACING * frame.scale;
    const maxWidth = LIGHT_WIDTH[1] * frame.scale * 1.4;
    LK0 = Math.floor((edge.offset - maxWidth - lightTravel) / spacing) - 1;
    LK1 = Math.ceil((edge.offset + edge.length + maxWidth - lightTravel) / spacing) + 1;
  }

  function lightPool(edge, frame, k) {
    const spacing = LIGHT_SPACING * frame.scale;
    const seed = edge.seed;
    LC = k * spacing + lightTravel + (hash2(k, seed) - 0.5) * spacing * 0.5;
    LH = (LIGHT_WIDTH[0] + (LIGHT_WIDTH[1] - LIGHT_WIDTH[0]) * hash2(k, seed + 1)) * frame.scale * (1 + 0.45 * frame.bassGlow);
    // Each pool slowly brightens and fades on its own schedule.
    LS = smoothstep(0.28, 0.82, noise2(k * 0.73 + seed, lightTime * 0.045 + hash2(k, seed + 2) * 9));
  }

  function lightAt(edge, frame, u) {
    let total = 0;
    lightRange(edge, frame);
    for (let k = LK0; k <= LK1; k++) {
      lightPool(edge, frame, k);
      const x = (u - LC) / LH;
      if (LS > 0.01 && x > -1.6 && x < 1.6) total += LS * Math.exp(-x * x * 2);
    }
    return Math.min(1, total);
  }

  // --- Frost particles ------------------------------------------------------

  function pickEdge(edges) {
    let total = 0;
    for (const edge of edges) total += EDGE_STYLES[edge.logical].weight;
    let r = random() * total;
    for (const edge of edges) {
      r -= EDGE_STYLES[edge.logical].weight;
      if (r <= 0) return edge;
    }
    return edges[edges.length - 1];
  }

  function spawnParticle(particle, edges, frame) {
    const edge = pickEdge(edges);
    particle.active = true;
    particle.edge = edge.logical;
    particle.p = random();
    particle.d = 0.08 + 0.72 * random();
    particle.speed = (4 + 9 * random()) * frame.scale;
    particle.bob = (1.5 + 3.5 * random()) * frame.scale;
    particle.bobRate = 0.15 + 0.3 * random();
    particle.bobPhase = random() * Math.PI * 2;
    particle.age = 0;
    particle.life = 9 + 13 * random();
    particle.fadeOut = Infinity;
    particle.radius = (0.6 + 0.9 * random()) * frame.lineScale;
    particle.base = 0.05 + 0.07 * random();
    particle.glintRate = 0.1 + 0.15 * random();
    particle.glintPhase = random();
  }

  function updateParticles(delta, frame) {
    const byLogical = {};
    for (const edge of frame.edges) byLogical[edge.logical] = edge;
    const target = frame.edges.length ? frame.particleTarget : 0;
    let active = 0;
    for (const particle of particles) {
      if (!particle.active) continue;
      const edge = byLogical[particle.edge];
      if (!edge) {
        particle.active = false;
        continue;
      }
      particle.age += delta;
      particle.p += (particle.speed * frame.motion * (0.75 + 0.5 * bands.mids) * delta) / edge.length;
      if (particle.age >= particle.life || particle.age >= particle.fadeOut + 1.5 || particle.p > 1.02 || particle.p < -0.02) {
        particle.active = false;
        continue;
      }
      active += 1;
    }
    // Too many (setting lowered): fade the extras out gently.
    let excess = active - target;
    for (const particle of particles) {
      if (excess <= 0) break;
      if (particle.active && particle.fadeOut === Infinity) {
        particle.fadeOut = particle.age;
        excess -= 1;
      }
    }
    // Too few: fade new ones in, a couple per frame.
    let spawn = Math.min(2, target - active);
    for (const particle of particles) {
      if (spawn <= 0) break;
      if (!particle.active) {
        spawnParticle(particle, frame.edges, frame);
        spawn -= 1;
      }
    }
  }

  // Particle alpha for this frame; its position goes to PX / PY.
  function particleAlpha(particle, edge, frame) {
    const s = edge.mirrored ? edge.length * (1 - particle.p) : edge.length * particle.p;
    const depth = edge.depth * edgeProfile(edge, s);
    const d = particle.d * depth + particle.bob * Math.sin(simTime * particle.bobRate * Math.PI * 2 + particle.bobPhase);
    const envelope = smoothstep(0, 1.5, particle.age) * (1 - smoothstep(particle.life - 2, particle.life, particle.age)) *
      (particle.fadeOut === Infinity ? 1 : 1 - smoothstep(particle.fadeOut, particle.fadeOut + 1.5, particle.age));
    // Occasionally catches the light: a brief glint every few seconds, and a
    // gentle lift while a frozen-light pool passes over it.
    const glint = Math.pow(Math.max(0, Math.sin((simTime * particle.glintRate + particle.glintPhase) * Math.PI * 2)), 28);
    const lit = lightAt(edge, frame, toGlobal(edge, s));
    const visibility = particle.base * (0.8 + 0.4 * energy) * (1 + 0.8 * bands.highs + 1.6 * envelopes.highs) +
      0.42 * glint + 0.16 * lit + 0.2 * frame.shimmer * (particle.glintPhase > 0.5 ? 1 : 0.3);
    setPoint(edge, s, clamp(d, 1, depth));
    return clamp(visibility * frame.intensity, 0, PARTICLE_MAX_ALPHA) * envelope;
  }

  // Particles are batched into fixed alpha buckets reused every frame.
  const PARTICLE_MAX_ALPHA = 0.6;
  const BUCKETS = 24;
  const coreBuckets = Array.from({ length: BUCKETS + 1 }, () => []);
  const haloBuckets = Array.from({ length: BUCKETS + 1 }, () => []);
  const particleEdges = { top: null, left: null, right: null, bottom: null };

  function fillBuckets(context, buckets, color, maxAlpha) {
    context.fillStyle = color;
    for (let b = 1; b < buckets.length; b++) {
      const items = buckets[b];
      if (items.length === 0) continue;
      context.globalAlpha = (b / BUCKETS) * maxAlpha;
      context.beginPath();
      for (let i = 0; i < items.length; i += 3) {
        context.moveTo(items[i] + items[i + 2], items[i + 1]);
        context.arc(items[i], items[i + 1], items[i + 2], 0, Math.PI * 2);
      }
      context.fill();
    }
  }

  function drawParticles(context, frame) {
    for (const key of LOGICAL_EDGES) particleEdges[key] = null;
    for (const edge of frame.edges) particleEdges[edge.logical] = edge;
    for (let b = 0; b <= BUCKETS; b++) {
      coreBuckets[b].length = 0;
      haloBuckets[b].length = 0;
    }
    let drawn = 0;
    for (const particle of particles) {
      if (!particle.active) continue;
      const edge = particleEdges[particle.edge];
      if (!edge) continue;
      const alpha = particleAlpha(particle, edge, frame);
      const bucket = Math.round((alpha / PARTICLE_MAX_ALPHA) * BUCKETS);
      if (bucket < 1) continue;
      coreBuckets[bucket].push(PX, PY, particle.radius);
      drawn += 1;
      if (frame.budget.halos && alpha > 0.22) {
        haloBuckets[bucket].push(PX, PY, particle.radius * 2.6);
      }
    }
    if (drawn === 0) return;
    fillBuckets(context, haloBuckets, rgb(frame.colors.frostHalo), PARTICLE_MAX_ALPHA * 0.22);
    fillBuckets(context, coreBuckets, rgb(frame.colors.frost), PARTICLE_MAX_ALPHA);
  }

  // --- Atmosphere -------------------------------------------------------------

  // 1. Night foundation: a faint midnight shade that gives the light depth.
  function drawNight(context, frame) {
    for (const edge of frame.edges) {
      const depth = edge.depth * 1.05;
      const gradient = edgeGradient(context, edge, depth);
      gradient.addColorStop(0, rgba(frame.palette.night, 1));
      gradient.addColorStop(0.5, rgba(frame.palette.night, 0.45));
      gradient.addColorStop(1, rgba(frame.palette.night, 0));
      context.globalAlpha = frame.alpha(NIGHT_ALPHA * edge.strength * Math.min(1.2, frame.intensity));
      context.fillStyle = gradient;
      context.beginPath();
      edgeRect(context, edge, 0, edge.length, depth);
      context.fill();
    }
  }

  // 2. Mist banks: one organic silhouette per depth and edge. The silhouette
  //    is sampled once, then filled as a few shrinking copies so its outline
  //    feathers out instead of ending in a visible line.
  let mistS = new Float64Array(0);
  let mistD = new Float64Array(0);

  function drawMistLayer(context, frame, layerIndex) {
    const layer = MIST_LAYERS[layerIndex];
    const color = frame.colors.mist[layerIndex];
    const step = frame.budget.step * frame.scale;
    const wavelength = layer.wavelength * frame.scale;
    const amp = layer.amp * (0.72 + 0.3 * bands.mids + 0.45 * envelopes.mids) * clamp(0.85 + 0.15 * frame.density, 0.8, 1.1);
    const morph = layerMorph[layerIndex] + layerIndex * 13.7;
    const drift = layerDrift[layerIndex];
    const copies = frame.budget.feather;
    // A full mist body that only thins near its outer reach.
    const stopNear = rgba(color, 1);
    const stopMid = rgba(color, 0.72);
    const stopFar = rgba(color, 0.12);
    for (const edge of frame.edges) {
      const reach = edge.depth * layer.reach;
      const seed = edge.seed + layerIndex * 29;
      // The silhouette starts and ends just past the canvas so no seam shows.
      const pad = step;
      const count = Math.ceil((edge.length + pad * 2) / step) + 1;
      if (mistS.length < count) {
        mistS = new Float64Array(count * 2);
        mistD = new Float64Array(count * 2);
      }
      for (let k = 0; k < count; k++) {
        const s = Math.min(edge.length + pad, -pad + k * step);
        const shape = layer.base + amp * (2 * fbm((toGlobal(edge, s) - drift) / wavelength + seed, morph) - 1);
        mistS[k] = s;
        mistD[k] = reach * edgeProfile(edge, clamp(s, 0, edge.length)) * clamp(shape, 0.1, 1);
      }

      const gradient = edgeGradient(context, edge, reach);
      gradient.addColorStop(0, stopNear);
      gradient.addColorStop(0.5, stopMid);
      gradient.addColorStop(1, stopFar);
      context.fillStyle = gradient;
      context.globalAlpha = frame.alpha(layer.alpha * edge.strength * frame.atmosphere * frame.densityAlpha / copies);
      for (let c = 0; c < copies; c++) {
        const shrink = FEATHER_SCALES[c];
        context.beginPath();
        setPoint(edge, -pad, -2);
        context.moveTo(PX, PY);
        for (let k = 0; k < count; k++) {
          setPoint(edge, mistS[k], mistD[k] * shrink);
          context.lineTo(PX, PY);
        }
        setPoint(edge, edge.length + pad, -2);
        context.lineTo(PX, PY);
        context.closePath();
        context.fill();
      }
    }
  }

  // 3. Ambient light: the glacial veil and the upper-corner glows, which
  //    expand gradually with bass.
  function drawAmbientLight(context, frame) {
    const { glacier, ice } = frame.palette;
    for (const edge of frame.edges) {
      const depth = edge.depth * (0.65 + 0.4 * frame.bassGlow);
      const gradient = edgeGradient(context, edge, depth);
      gradient.addColorStop(0, rgba(glacier, 1));
      gradient.addColorStop(0.45, rgba(glacier, 0.4));
      gradient.addColorStop(1, rgba(glacier, 0));
      context.globalAlpha = frame.alpha((0.025 + 0.22 * frame.bassGlow) * edge.strength * frame.atmosphere);
      context.fillStyle = gradient;
      context.beginPath();
      edgeRect(context, edge, 0, edge.length, depth);
      context.fill();
    }

    const top = frame.edges.find((edge) => edge.screen === "top");
    if (!top) return;
    // Capped so the swell never reaches toward the center on narrow screens.
    const radius = Math.min(top.depth * (0.95 + 0.5 * frame.bassGlow), Math.min(frame.width, frame.height) * 0.18);
    // Logical order (mirrored with the edges), so mirrored frames match op for op.
    for (const logicalH of ["left", "right"]) {
      const h = mirrorSide(logicalH, frame.mirrored);
      if (!isCornerVisible(h, "top", frame.suppressed)) continue;
      const cx = h === "left" ? 0 : frame.width;
      // Icy, not cyan: additive cyan saturates blue first and drifts green.
      const cornerColor = mix(ice, frame.palette.silver, 0.3);
      const gradient = context.createRadialGradient(cx, 0, 0, cx, 0, radius);
      gradient.addColorStop(0, rgba(cornerColor, 1));
      gradient.addColorStop(0.5, rgba(mix(glacier, ice, 0.5), 0.3));
      gradient.addColorStop(1, rgba(glacier, 0));
      context.globalAlpha = frame.alpha((0.035 + 0.2 * frame.bassGlow) * frame.atmosphere);
      context.fillStyle = gradient;
      context.beginPath();
      context.rect(h === "left" ? 0 : cx - radius, 0, radius, radius);
      context.fill();
    }
  }

  // 4. Frozen light: wide diffuse pools travelling through the mist.
  function drawFrozenLight(context, frame) {
    const stops = frame.colors.lightStops;
    for (const edge of frame.edges) {
      const across = edge.depth * (0.72 + 0.35 * frame.bassGlow);
      lightRange(edge, frame);
      for (let k = LK0; k <= LK1; k++) {
        lightPool(edge, frame, k);
        if (LS <= 0.01) continue;
        const s = toLocal(edge, LC);
        if (s + LH < 0 || s - LH > edge.length) continue;
        const profile = edgeProfile(edge, clamp(s, 0, edge.length));
        context.globalAlpha = frame.alpha(LS * 0.2 * edge.light * frame.atmosphere * (0.55 + 1.5 * frame.bassGlow));
        fillGlow(context, edge, s, 0, LH, across * profile, stops, true);
      }
    }
  }

  // 5. Shimmer: soft local brightenings inside the near mist on treble.
  function drawShimmer(context, frame) {
    if (!frame.budget.shimmer || frame.shimmer < 0.03) return;
    const stops = frame.colors.shimmerStops;
    const spacing = SHIMMER_SPACING * frame.scale;
    const drift = layerDrift[2];
    for (const edge of frame.edges) {
      if (edge.screen === "bottom") continue;
      const u0 = edge.offset - spacing;
      const u1 = edge.offset + edge.length + spacing;
      const kMin = Math.floor((u0 - drift) / spacing);
      const kMax = Math.ceil((u1 - drift) / spacing);
      for (let k = kMin; k <= kMax; k++) {
        const twinkle = smoothstep(0.5, 0.92, noise2(k * 1.31 + edge.seed, shimmerTime * 0.55 + hash2(k, edge.seed + 5) * 7));
        const alpha = twinkle * frame.shimmer * 0.26 * edge.light * frame.intensity;
        if (alpha < 0.004) continue;
        const u = k * spacing + drift + (hash2(k, edge.seed + 6) - 0.5) * spacing * 0.7;
        const s = toLocal(edge, u);
        if (s < -60 || s > edge.length + 60) continue;
        const depth = edge.depth * edgeProfile(edge, clamp(s, 0, edge.length));
        const d = depth * (0.22 + 0.3 * hash2(k, edge.seed + 7));
        const along = (45 + 45 * hash2(k, edge.seed + 8)) * frame.scale;
        // Stays inside the mist band on both sides of its center.
        const across = Math.min(d, depth - d, (16 + 14 * hash2(k, edge.seed + 9)) * frame.scale);
        context.globalAlpha = frame.alpha(alpha);
        fillGlow(context, edge, s, d, along, across, stops, false);
      }
    }
  }

  // All passes blend normally. Additive light over cyan mist clips the blue
  // channel first and drifts toward mint; blending toward silver stays icy.
  function drawAtmosphere(context, frame) {
    context.globalCompositeOperation = "source-over";
    drawNight(context, frame);
    for (const index of frame.budget.layers) drawMistLayer(context, frame, index);
    drawAmbientLight(context, frame);
    drawFrozenLight(context, frame);
    drawShimmer(context, frame);
  }

  // Derived colors, rebuilt only when the palette or the (quantized) lavender
  // hint changes.
  let layerColorKey = "";
  let layerColorValue = null;
  function getLayerColors(palette) {
    // Far mist carries a slowly wandering hint of lavender.
    const violetMix = Math.round((0.06 + 0.12 * noise2(violetTime, 3.7)) * 200) / 200;
    const key = `${palette.deep}|${palette.glacier}|${palette.silver}|${palette.violet}|${violetMix}`;
    if (key === layerColorKey) return layerColorValue;
    const { ice, silver } = palette;
    layerColorValue = {
      mist: [
        mix(mix(palette.deep, palette.glacier, 0.4), palette.violet, violetMix),
        mix(palette.glacier, ice, 0.35),
        mix(ice, silver, 0.45)
      ],
      frost: mix(silver, WHITE, 0.35),
      frostHalo: mix(ice, silver, 0.5),
      lightStops: [0, rgba(mix(silver, ice, 0.25), 1), 0.4, rgba(mix(silver, ice, 0.5), 0.4), 1, rgba(ice, 0)],
      shimmerStops: [0, rgba(silver, 1), 0.5, rgba(silver, 0.3), 1, rgba(silver, 0)]
    };
    layerColorKey = key;
    return layerColorValue;
  }

  function drawPolaris(options) {
    const {
      context,
      width,
      height,
      time,
      smoothedLevel,
      audioBands,
      settings = {},
      performanceMode = "balanced"
    } = options;

    if (!context || !(width > 0) || !(height > 0)) {
      return;
    }

    const mode = BUDGETS[performanceMode] ? performanceMode : "balanced";
    const budget = BUDGETS[mode];
    const minDim = Math.min(width, height);
    const scale = clamp(minDim / 1080, 0.6, 1.6);
    const motion = getMotionFactor(settings);
    const delta = getFrameDelta(time);
    if (delta > 0) {
      updateAudio(delta, smoothedLevel, audioBands, motion, scale);
    }

    const bassGlow = getBassGlow();
    const intensity = getIntensityFactor(settings);
    const density = getDensityFactor(settings);
    const crownDepth = Math.min(
      CROWN_DEPTH * scale * (0.8 + 0.18 * energy + 0.16 * envelopes.swell + 0.14 * bassGlow) * clamp(0.9 + 0.1 * density, 0.9, 1.05),
      height * MAX_DEPTH_FRACTION,
      width * MAX_DEPTH_FRACTION / EDGE_STYLES.left.depth
    );
    const palette = getPolarisPalette(settings);
    const frame = {
      width,
      height,
      scale,
      lineScale: clamp(Math.sqrt(minDim / 1080), 0.85, 1.3),
      budget,
      motion,
      intensity,
      density,
      densityAlpha: clamp(Math.pow(density, 0.8), 0.5, 1.6),
      atmosphere: intensity * (0.6 + 0.3 * energy + 0.25 * envelopes.swell + 0.12 * bloom),
      bassGlow,
      shimmer: getShimmer(),
      palette,
      colors: getLayerColors(palette),
      suppressed: settings.suppressedEdges || {},
      mirrored: Boolean(settings.isMirrored),
      edges: resolveEdges(settings, width, height, crownDepth),
      particleTarget: getParticleTarget(settings, budget, width, height),
      gain: 1,
      // Absolute alpha for an atmosphere draw (scaled into the buffer's range).
      alpha(value) {
        return clamp01(value * this.gain);
      }
    };

    const particleKey = `${width}x${height}:${frame.edges.map((edge) => edge.logical).join(",")}`;
    if (particleKey !== lastParticleKey) {
      // Size or edges changed: let the frost settle in again where it belongs.
      for (const particle of particles) particle.active = false;
      lastParticleKey = particleKey;
    }
    if (delta > 0) {
      updateParticles(delta, frame);
    }
    if (frame.edges.length === 0) {
      return;
    }

    context.save();
    context.shadowBlur = 0;
    context.shadowColor = "transparent";

    const target = getBuffer(width, height, budget.divisor);
    if (target) {
      // Atmosphere goes into the small buffer at BUFFER_GAIN, then is scaled
      // up (diffusing every edge) and drawn back at 1 / BUFFER_GAIN.
      const { ctx, divisor } = target;
      frame.gain = BUFFER_GAIN;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = 1;
      ctx.clearRect(0, 0, target.width, target.height);
      ctx.setTransform(1 / divisor, 0, 0, 1 / divisor, 0, 0);
      drawAtmosphere(ctx, frame);
      ctx.globalAlpha = 1;
      context.imageSmoothingEnabled = true;
      context.imageSmoothingQuality = "high";
      context.globalAlpha = 1 / BUFFER_GAIN;
      context.drawImage(target.canvas, 0, 0, target.width, target.height, 0, 0, target.width * divisor, target.height * divisor);
    } else {
      frame.gain = 1;
      drawAtmosphere(context, frame);
    }

    drawParticles(context, frame);

    context.globalCompositeOperation = "source-over";
    context.globalAlpha = 1;
    context.shadowBlur = 0;
    context.restore();
  }

  // Read-only diagnostics (used by tests).
  function getPolarisSnapshot() {
    return {
      energy,
      bass: bands.bass,
      mids: bands.mids,
      highs: bands.highs,
      bloom,
      bloomTarget,
      bassGlow: getBassGlow(),
      envelopes: { ...envelopes },
      sparkle,
      shimmer: getShimmer(),
      simTime,
      drift: Array.from(layerDrift),
      morph: Array.from(layerMorph),
      lightTravel,
      particles: particles.filter((particle) => particle.active).length,
      buffered: Boolean(buffer && !buffer.failed)
    };
  }

  window.ParalinePolaris = {
    getPolarisAudioMultiplier,
    getPolarisPalette,
    getPolarisSnapshot,
    drawPolaris
  };
})();
