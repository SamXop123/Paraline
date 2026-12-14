(() => {
  const { clamp01, hexToRgb } = window.ParalineShared;

  // ============================================================================
  // Bioluminescence: living light in deep water along the screen edges.
  //
  // Back to front, all vector, zero shadowBlur:
  //   1. abyssal wash       a deep indigo gradient off the bezel, alpha 0.04-0.14
  //   2. living veils       3-5 translucent light bells per 1920 px drifting along
  //                         the edge: soft radial blooms plus layered membrane
  //                         ribbons that contract and bloom in slow breaths
  //   3. trailing filaments whisper-thin tendrils swaying behind each bell on
  //                         damped harmonic waves, fading to nothing at the tips
  //   4. plankton motes     soft specks drifting inward on the current,
  //                         blinking in slow phase waves along the edge
  //
  // Everything stays within `extent` of its edge: 135 px at 1080p, never more
  // than 12.5% of the screen per edge, so with two opposite edges on the
  // central 75% is untouched.
  //
  // Audio (audioBands, or smoothedLevel for any missing band):
  //   level -> veil reach and filament length
  //   bass  -> beat detector sends a liquid surge out along the edge: each
  //            bell contracts, then blooms brighter as it passes
  //   mids  -> tendril sway and current drift speed
  //   highs -> treble transients ripple a sparkle wave through the plankton
  //            and seed fresh motes at the bell rims
  //
  // Bells live on a lattice in the global flow coordinate
  // u = (mirrored ? length - s : s) + panoramic offset, so they continue
  // across a panoramic span and isMirrored is an exact horizontal flip.
  // ============================================================================

  const WHITE = [255, 255, 255];

  // [planktonCore, bioMid, abyssalDeep].
  const HEX_PALETTES = {
    abyssal: ["#ecfeff", "#2dd4bf", "#4f46e5"],
    seafoam: ["#f0fdfa", "#06b6d4", "#1d4ed8"],
    coralViolet: ["#fdf2f8", "#e879f9", "#4338ca"],
    moonJelly: ["#f8fafc", "#7dd3fc", "#8b5cf6"]
  };
  const PALETTES = Object.fromEntries(Object.entries(HEX_PALETTES).map(([key, colors]) => [key, colors.map(hexToRgb)]));

  const EDGE_MODES = new Set(["bottom", "top", "both", "sides"]);
  const LOGICAL_SIDES = ["bottom", "top", "left", "right"];
  const EDGE_SEEDS = { bottom: 11, top: 23, left: 37, right: 53 };

  const MAX_REACH = 135;               // px at 1080p
  const MAX_FRACTION = 0.125;          // per edge: the central 75% stays clear
  const BASE_SPACING = 480;            // px at 1080p between bells (medium density)
  const RIM_DEPTH = 0.22;              // bell rim, fraction of the extent
  const BELL_HEIGHT = [0.26, 0.3];     // quiet + loud extra, fraction of the extent
  const BELL_HALF_WIDTH = 0.18;        // fraction of the spacing

  const DENSITY_FACTORS = { low: 0.7, medium: 1, high: 1.35 };
  const MOTION_FACTORS = { calm: 0.55, balanced: 1, energetic: 1.6 };
  const GLOW_FACTORS = { soft: 0.75, medium: 1, strong: 1.35 };
  const SENSITIVITY_MULTIPLIERS = { low: 2.2, medium: 3.0, high: 4.2 };
  const REACT_FACTORS = { low: 0.75, medium: 1, high: 1.3 };

  const BUDGETS = {
    quality: {
      spacing: 1, blooms: [{ radius: 1.15, alpha: 0.07 }, { radius: 0.65, alpha: 0.12 }],
      ribbons: [{ width: 9, alpha: 0.06 }, { width: 4, alpha: 0.09 }, { width: 1.2, alpha: 0.14 }],
      innerBell: true, bellSamples: 22, tendrils: 3, tendrilSamples: 18, motes: 70, moteHalos: "all"
    },
    balanced: {
      spacing: 1.1, blooms: [{ radius: 1.15, alpha: 0.07 }, { radius: 0.65, alpha: 0.12 }],
      ribbons: [{ width: 7, alpha: 0.07 }, { width: 1.4, alpha: 0.14 }],
      innerBell: true, bellSamples: 16, tendrils: 2, tendrilSamples: 14, motes: 44, moteHalos: "lit"
    },
    performance: {
      spacing: 1.35, blooms: [{ radius: 1, alpha: 0.1 }],
      ribbons: [{ width: 2, alpha: 0.15 }],
      innerBell: false, bellSamples: 12, tendrils: 1, tendrilSamples: 10, motes: 24, moteHalos: "none"
    }
  };

  const WASH_ALPHA = [0.04, 0.14];
  const VEIL_ALPHA = [0.04, 0.18];
  const FILAMENT_WIDTH = [0.6, 1.4];
  const FILAMENT_ALPHA = [0.12, 0.38];
  const MOTE_RADIUS = [0.7, 2.1];

  // Timing and audio response.
  const DEFAULT_FRAME_DELTA = 1 / 60;
  const MAX_FRAME_DELTA = 0.05;
  const MIN_FRAME_DELTA = 0.001;
  const BREATH_RATES = [1.2, 0.45];
  const BAND_RATES = { bass: [3.5, 1.2], mids: [2.5, 1.0], highs: [6, 2.5] };
  const TRACK_AVERAGE_RATE = 0.7;
  const TRACK_SPREAD_RATE = 0.5;
  const ENVELOPE_RATES = { bass: [9, 4.5], mids: [2.2, 1.1], highs: [14, 5], swell: [1.4, 0.7] };
  const BEAT_TRIGGER = 0.5;
  const BEAT_REARM = 0.25;
  const BEAT_COOLDOWN = 0.2;
  const MAX_SURGES = 4;
  const SURGE_SPEED = 620;             // px/s at 1080p along the edge
  const SURGE_TIME = 0.85;             // s each bell takes to contract and bloom
  const SURGE_REACH = 2600;            // px over which a surge fades out
  const SPARKLE_TRIGGER = 0.35;
  const SPARKLE_REARM = 0.2;
  const SPARKLE_COOLDOWN = 0.08;
  const MAX_SPARKLE_WAVES = 4;
  const SPARKLE_SPEED = 420;           // px/s at 1080p
  const SPARKLE_LIFE = 1.4;
  const SPARKLE_SEEDS = 4;             // fresh motes per edge per transient
  const DRIFT_SPEED = 9;               // px/s at 1080p, motion 1
  const BASE_SEED = 0x2545f491;

  // --- State ------------------------------------------------------------------

  let lastTime = null;
  let simTime = 0;
  let breath = 0;
  let audible = 0;
  const bands = { bass: 0, mids: 0, highs: 0 };
  const trackers = {
    level: { avg: null, spread: 0.05, floor: 0.03 },
    bass: { avg: null, spread: 0.05, floor: 0.03 },
    mids: { avg: null, spread: 0.05, floor: 0.02 },
    highs: { avg: null, spread: 0.05, floor: 0.012 }
  };
  const envelopes = { bass: 0, mids: 0, highs: 0, swell: 0.5 };
  let beatArmed = true;
  let lastBeatAt = -Infinity;
  let beats = 0;
  let sparkleArmed = true;
  let lastSparkleAt = -Infinity;
  let sparkles = 0;
  let drift = 0;                       // current drift distance (px at 1080p)
  let swayPhase = 0;
  let breathTime = 0;
  let rngState = BASE_SEED;
  const surges = [];
  const sparkleWaves = [];
  const motePools = new Map();
  let paletteCacheKey = null;
  let paletteCacheValue = null;

  // --- Helpers ------------------------------------------------------------------

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function lerp(range, t) {
    return range[0] + (range[1] - range[0]) * t;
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
    return `rgba(${color[0]}, ${color[1]}, ${color[2]}, ${Math.round(alpha * 1000) / 1000})`;
  }

  function random() {
    rngState = (rngState + 0x6d2b79f5) | 0;
    let t = rngState;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  // Stateless integer hash -> [0, 1).
  function hash01(n) {
    let h = Math.imul((n | 0) ^ 0x27d4eb2d, 0x165667b1);
    h ^= h >>> 15;
    h = Math.imul(h, 0x85ebca6b);
    h ^= h >>> 13;
    h = Math.imul(h, 0xc2b2ae35);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  }

  // --- Settings -------------------------------------------------------------

  function getBioluminescenceAudioMultiplier(settings = {}) {
    if (settings.sensitivity === "custom" && Number.isFinite(settings.customSensitivity)) {
      return 3.0 * clamp(settings.customSensitivity / 30, 0.05, 3.4);
    }
    return SENSITIVITY_MULTIPLIERS[settings.sensitivity] || SENSITIVITY_MULTIPLIERS.medium;
  }

  function getReactFactor(settings = {}) {
    if (settings.sensitivity === "custom") {
      const value = Number.isFinite(settings.customSensitivity) ? settings.customSensitivity : 30;
      return clamp(value / 30, 0.3, 2);
    }
    return REACT_FACTORS[settings.sensitivity] || REACT_FACTORS.medium;
  }

  // Density Gap slider (customGap 2-30): higher gap = sparser; 7 = medium.
  function getDensityFactor(settings = {}) {
    if (settings.density === "custom") {
      const gap = Number.isFinite(settings.customGap) ? clamp(settings.customGap, 2, 30) : 7;
      return clamp(Math.pow(7 / gap, 0.6), 0.45, 1.8);
    }
    return DENSITY_FACTORS[settings.density] || DENSITY_FACTORS.medium;
  }

  function getMotionFactor(settings = {}) {
    if (settings.motionStyle === "custom") {
      const speed = Number.isFinite(settings.customSpeed) ? settings.customSpeed : 30;
      return clamp(speed / 30, 0.1, 3.4);
    }
    return MOTION_FACTORS[settings.motionStyle] || MOTION_FACTORS.balanced;
  }

  function getGlowFactor(settings = {}) {
    if (settings.glowStrength === "custom") {
      const raw = Number.isFinite(settings.customGlowStrength)
        ? settings.customGlowStrength
        : (Number.isFinite(settings.customGlow) ? settings.customGlow : 30);
      return clamp(raw / 30, 0.2, 3.4);
    }
    return GLOW_FACTORS[settings.glowStrength] || GLOW_FACTORS.medium;
  }

  // [planktonCore, bioMid, abyssalDeep]. Custom: invalid entries dropped; one
  // colour gets a pale core and a deepened abyss, two get a deepened abyss;
  // none valid -> abyssal.
  function getBioluminescencePalette(settings = {}) {
    if (settings.colorStyle !== "custom") {
      return PALETTES[settings.colorStyle] || PALETTES.abyssal;
    }
    const key = JSON.stringify(settings.customColors);
    if (key === paletteCacheKey) return paletteCacheValue;
    const valid = Array.isArray(settings.customColors)
      ? settings.customColors.map((value) => (typeof value === "string" ? hexToRgb(value) : null)).filter(Boolean)
      : [];
    let palette = PALETTES.abyssal;
    if (valid.length === 1) palette = [mix(valid[0], WHITE, 0.8), valid[0], mix(valid[0], [10, 12, 40], 0.55)];
    else if (valid.length === 2) palette = [valid[0], valid[1], mix(valid[1], [10, 12, 40], 0.55)];
    else if (valid.length >= 3) palette = valid.slice(0, 3);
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

  // Active edges. Top/bottom: a suppressed seam is skipped. Sides: a single
  // suppressed side seam is skipped, but a centre display of three (both
  // sides suppressed) keeps both, like Side Bars / Patronus Mist.
  function resolveEdges(settings, width, height) {
    const mode = EDGE_MODES.has(settings.edgeMode) ? settings.edgeMode : "bottom";
    const suppressed = settings.suppressedEdges || {};
    const isMirrored = Boolean(settings.isMirrored);
    const panoramic = settings.panoramic || {};
    const xOffset = Number.isFinite(panoramic.xOffset) ? panoramic.xOffset : (Number.isFinite(settings.xOffset) ? settings.xOffset : 0);
    const yOffset = Number.isFinite(panoramic.yOffset) ? panoramic.yOffset : 0;
    const spanWidth = Number.isFinite(panoramic.spanWidth) && panoramic.spanWidth > width ? panoramic.spanWidth : 0;
    const bothSidesSuppressed = Boolean(suppressed.left && suppressed.right);
    const scale = clamp(Math.min(width, height) / 1080, 0.75, 1.3);

    const edges = [];
    for (const logical of LOGICAL_SIDES) {
      const screen = mirrorSide(logical, isMirrored);
      let wanted;
      if (screen === "bottom") wanted = mode === "bottom" || mode === "both";
      else if (screen === "top") wanted = mode === "top" || mode === "both";
      else wanted = mode === "sides";
      if (!wanted) continue;
      const horizontal = screen === "top" || screen === "bottom";
      if (horizontal ? suppressed[screen] : (suppressed[screen] && !bothSidesSuppressed)) continue;
      const cross = horizontal ? height : width;
      const length = horizontal ? width : height;
      const offset = horizontal ? xOffset : yOffset;
      const spanning = horizontal && spanWidth > 0;
      edges.push({
        logical,
        screen,
        horizontal,
        width,
        height,
        scale,
        length,
        seed: EDGE_SEEDS[logical],
        mirrored: horizontal && isMirrored,
        offset,
        spanStart: spanning ? 0 : offset,
        span: spanning ? spanWidth : length,
        extent: Math.min(MAX_REACH * scale, cross * MAX_FRACTION),
        lineScale: clamp(Math.sqrt(Math.min(width, height) / 1080), 0.85, 1.3)
      });
    }
    return edges;
  }

  // Screen point at flow position p (0..length on this display) and inward d.
  function pointAt(edge, p, d) {
    const s = edge.mirrored ? edge.length - p : p;
    if (edge.screen === "bottom") return [s, edge.height - d];
    if (edge.screen === "top") return [s, d];
    if (edge.screen === "left") return [d, s];
    return [edge.width - d, s];
  }

  // --- Veils ----------------------------------------------------------------

  function surgeEnvelopes(edge, u) {
    let contract = 0;
    let bloom = 0;
    const origin = edge.spanStart + edge.span / 2;
    for (const surge of surges) {
      const dist = Math.abs(u - origin);
      const t = (surge.age - dist / (SURGE_SPEED * edge.scale)) / SURGE_TIME;
      if (t <= 0 || t >= 1) continue;
      const amp = surge.strength * Math.exp(-dist / (SURGE_REACH * edge.scale));
      // A quick contraction, then a bloom that rises fast and fades slowly.
      if (t < 0.18) contract = Math.max(contract, amp * Math.pow(Math.sin((Math.PI * t) / 0.18), 2));
      bloom = Math.max(bloom, amp * smoothstep(0.08, 0.3, t) * (1 - smoothstep(0.3, 1, t)));
    }
    return { contract, bloom };
  }

  function sparkleAt(edge, u) {
    let lit = 0;
    const width = 70 * edge.scale;
    for (const wave of sparkleWaves) {
      const origin = edge.spanStart + wave.at * edge.span;
      const radius = wave.age * SPARKLE_SPEED * edge.scale;
      const z = (Math.abs(u - origin) - radius) / width;
      if (Math.abs(z) > 3) continue;
      lit = Math.max(lit, wave.strength * (1 - wave.age / SPARKLE_LIFE) * Math.exp(-z * z));
    }
    return lit;
  }

  // Bells visible on this display, from the lattice in global flow space.
  function pocketsFor(edge, budget, density, lift) {
    const spacing = (BASE_SPACING * edge.scale * budget.spacing) / density;
    const driftU = drift * edge.scale;
    const margin = spacing;
    const k0 = Math.floor((edge.offset - margin - driftU) / spacing) - 1;
    const k1 = Math.ceil((edge.offset + edge.length + margin - driftU) / spacing) + 1;
    const ribbonHalf = Math.max(...budget.ribbons.map((pass) => pass.width)) * edge.lineScale / 2;
    const maxTop = edge.extent - ribbonHalf - 1;
    const pockets = [];
    for (let k = k0; k <= k1; k++) {
      const h1 = hash01(k * 7919 + edge.seed);
      const h2 = hash01(k * 104729 + edge.seed * 3);
      const h3 = hash01(k * 1299709 + edge.seed * 7);
      const u = driftU + (k + 0.25 + 0.5 * h1) * spacing;
      const p = u - edge.offset;
      const size = 0.78 + 0.42 * h2;
      const rate = 0.11 + 0.07 * h3;                   // breaths per second
      const breathe = 0.5 + 0.5 * Math.sin(Math.PI * 2 * rate * breathTime + h1 * 40);
      const surge = surgeEnvelopes(edge, u);
      const halfWidth = spacing * BELL_HALF_WIDTH * size * (0.86 + 0.22 * breathe) * (1 - 0.14 * surge.contract + 0.18 * surge.bloom);
      if (p + halfWidth * 3 < 0 || p - halfWidth * 3 > edge.length) continue;
      const rim = edge.extent * RIM_DEPTH;
      const raw = edge.extent * (BELL_HEIGHT[0] + BELL_HEIGHT[1] * lift) * size * (0.92 + 0.12 * (1 - breathe) + 0.1 * surge.contract + 0.08 * surge.bloom);
      const room = maxTop - rim;
      const height = room * (1 - Math.exp(-raw / room));  // soft cap below the extent
      pockets.push({
        k, u, p, size, rim, height, halfWidth,
        top: rim + height,
        breathe,
        surge: surge.bloom,
        contract: surge.contract,
        seed: h3,
        sparkle: sparkleAt(edge, u)
      });
    }
    return pockets;
  }

  // --- Motion / audio -------------------------------------------------------

  function getFrameDelta(time) {
    if (!Number.isFinite(time)) return 0;
    let delta;
    if (lastTime === null) {
      delta = DEFAULT_FRAME_DELTA;
    } else {
      const raw = time - lastTime;
      if (raw === 0) delta = 0;                          // paused: freeze
      else if (raw < 0) delta = DEFAULT_FRAME_DELTA;     // clock reset: one small step
      else delta = Math.min(MAX_FRAME_DELTA, Math.max(MIN_FRAME_DELTA, raw));
    }
    lastTime = time;
    return delta;
  }

  function resolveBand(audioBands, key, level) {
    const value = audioBands ? audioBands[key] : undefined;
    return typeof value === "number" && Number.isFinite(value) ? clamp01(value) : level;
  }

  function follow(current, target, rates, delta) {
    const rate = target > current ? rates[0] : rates[1];
    return current + (target - current) * (1 - Math.exp(-rate * delta));
  }

  function track(tracker, value, delta) {
    if (tracker.avg === null) tracker.avg = value;
    const deviation = value - tracker.avg;
    tracker.avg += deviation * (1 - Math.exp(-TRACK_AVERAGE_RATE * delta));
    tracker.spread += (Math.abs(deviation) - tracker.spread) * (1 - Math.exp(-TRACK_SPREAD_RATE * delta));
    tracker.spread = Math.max(tracker.floor, tracker.spread);
    return deviation / (tracker.spread * 2.2);
  }

  function getLift() {
    return clamp01(0.85 * breath + 0.4 * (envelopes.swell - 0.5) * audible);
  }

  function updateAudio(delta, smoothedLevel, audioBands, motion, react) {
    const level = clamp01(Number.isFinite(smoothedLevel) ? smoothedLevel : 0);
    const bass = resolveBand(audioBands, "bass", level);
    const mids = resolveBand(audioBands, "mids", level);
    const highs = resolveBand(audioBands, "highs", level);
    simTime += delta;

    breath = follow(breath, smoothstep(0.03, 0.6, level), BREATH_RATES, delta);
    bands.bass = follow(bands.bass, bass, BAND_RATES.bass, delta);
    bands.mids = follow(bands.mids, mids, BAND_RATES.mids, delta);
    bands.highs = follow(bands.highs, highs, BAND_RATES.highs, delta);

    audible = smoothstep(0.02, 0.08, level);
    const relLevel = track(trackers.level, level, delta);
    const relBass = track(trackers.bass, bass, delta) * audible;
    const relMids = track(trackers.mids, mids, delta);
    const relHighs = track(trackers.highs, highs, delta);
    envelopes.bass = follow(envelopes.bass, clamp01(relBass * react), ENVELOPE_RATES.bass, delta);
    envelopes.mids = follow(envelopes.mids, clamp01(0.5 + 0.5 * relMids) * audible, ENVELOPE_RATES.mids, delta);
    envelopes.highs = follow(envelopes.highs, clamp01(relHighs * react) * audible, ENVELOPE_RATES.highs, delta);
    envelopes.swell = follow(envelopes.swell, clamp01(0.5 + 0.5 * relLevel), ENVELOPE_RATES.swell, delta);

    // Kicks: a liquid surge out along the veils.
    if (relBass < BEAT_REARM) beatArmed = true;
    if (beatArmed && audible > 0.5 && relBass * react > BEAT_TRIGGER && simTime - lastBeatAt >= BEAT_COOLDOWN) {
      beatArmed = false;
      lastBeatAt = simTime;
      beats += 1;
      if (surges.length >= MAX_SURGES) surges.shift();
      surges.push({ age: 0, strength: clamp01(0.6 + 0.4 * (relBass * react - BEAT_TRIGGER)) });
    }
    for (const surge of surges) surge.age += delta;
    while (surges.length && surges[0].age > 8) surges.shift();

    // Treble transients: a sparkle wave through the plankton.
    if (envelopes.highs < SPARKLE_REARM) sparkleArmed = true;
    if (sparkleArmed && envelopes.highs > SPARKLE_TRIGGER && simTime - lastSparkleAt >= SPARKLE_COOLDOWN) {
      sparkleArmed = false;
      lastSparkleAt = simTime;
      sparkles += 1;
      if (sparkleWaves.length >= MAX_SPARKLE_WAVES) sparkleWaves.shift();
      sparkleWaves.push({ age: 0, at: 0.15 + 0.7 * random(), strength: 0.6 + 0.4 * envelopes.highs, seeded: new Set() });
    }
    for (const wave of sparkleWaves) wave.age += delta;
    while (sparkleWaves.length && sparkleWaves[0].age >= SPARKLE_LIFE) sparkleWaves.shift();

    // Mids drive the current and the sway of the tendrils.
    drift += delta * motion * DRIFT_SPEED * (0.5 + 0.9 * envelopes.mids);
    swayPhase += delta * motion * (0.7 + 1.6 * envelopes.mids);
    breathTime += delta * motion * (0.85 + 0.3 * breath);
  }

  // --- Plankton ---------------------------------------------------------------

  function spawnMote(mote, edge, pockets, nearPocket) {
    const source = nearPocket && pockets.length ? pockets[Math.floor(random() * pockets.length)] : null;
    if (source) {
      mote.p = source.p + (random() - 0.5) * source.halfWidth * 2;
      mote.d = source.rim + random() * source.height * 0.6;
    } else {
      mote.p = random() * edge.length;
      mote.d = edge.extent * (0.05 + 0.55 * Math.pow(random(), 1.5));
    }
    mote.vp = (random() - 0.5) * 6 * edge.scale;
    mote.vd = (2.5 + 5 * random()) * edge.scale;
    mote.size = lerp(MOTE_RADIUS, random());
    mote.phase = random() * Math.PI * 2;
    mote.life = 6 + 8 * random();
    mote.age = source ? 0 : random() * mote.life * 0.6;
    mote.seeded = Boolean(source);
  }

  function getMotes(edge, budget, density, pockets) {
    const count = Math.max(4, Math.round(budget.motes * Math.sqrt(density) * (edge.length / 1920)));
    const key = `${edge.screen}:${Math.round(edge.length)}:${Math.round(edge.extent)}:${count}`;
    let pool = motePools.get(edge.screen);
    if (!pool || pool.key !== key) {
      pool = { key, motes: [] };
      for (let i = 0; i < count; i++) {
        const mote = {};
        spawnMote(mote, edge, pockets, false);
        pool.motes.push(mote);
      }
      motePools.set(edge.screen, pool);
    }
    return pool.motes;
  }

  function updateMotes(motes, edge, pockets, delta, motion) {
    const current = motion * (0.6 + 0.9 * envelopes.mids);
    for (const mote of motes) {
      mote.age += delta;
      mote.p += mote.vp * delta * current + DRIFT_SPEED * edge.scale * delta * current * 0.5;
      mote.d += mote.vd * delta * (0.7 + 0.5 * current);
      if (mote.age >= mote.life || mote.d >= edge.extent - MOTE_RADIUS[1] * 2 || mote.p < -20 || mote.p > edge.length + 20) {
        spawnMote(mote, edge, pockets, false);
        mote.age = 0;
      }
    }
    // Fresh motes at the bell rims nearest each new sparkle wave.
    for (const wave of sparkleWaves) {
      if (wave.seeded.has(edge.screen)) continue;
      wave.seeded.add(edge.screen);
      const origin = edge.spanStart + wave.at * edge.span;
      const near = pockets.slice().sort((a, b) => Math.abs(a.u - origin) - Math.abs(b.u - origin)).slice(0, 2);
      const oldest = motes.slice().sort((a, b) => b.age / b.life - a.age / a.life).slice(0, SPARKLE_SEEDS);
      for (const mote of oldest) spawnMote(mote, edge, near, true);
    }
  }

  // --- Drawing --------------------------------------------------------------

  // 1. Abyssal wash: deep indigo off the bezel, fading to clear.
  function drawWash(context, edge, frame) {
    const reach = edge.extent * 0.95;
    const [x0, y0] = pointAt(edge, 0, 0);
    const [x1, y1] = pointAt(edge, 0, reach);
    const gradient = context.createLinearGradient(x0, y0, x1, y1);
    const deep = frame.palette[2];
    gradient.addColorStop(0, rgba(deep, 1));
    gradient.addColorStop(0.4, rgba(deep, 0.5));
    gradient.addColorStop(1, rgba(deep, 0));
    context.fillStyle = gradient;
    context.globalAlpha = frame.washAlpha;
    context.beginPath();
    const [ax, ay] = pointAt(edge, 0, 0);
    const [bx, by] = pointAt(edge, edge.length, reach);
    context.rect(Math.min(ax, bx), Math.min(ay, by), Math.abs(bx - ax), Math.abs(by - ay));
    context.fill();
  }

  // 2a. Soft radial blooms inside each bell.
  function drawBlooms(context, edge, pockets, frame) {
    const [, mid, deep] = frame.palette;
    for (const pocket of pockets) {
      const center = pocket.rim + pocket.height * 0.35;
      for (const pass of frame.budget.blooms) {
        const radius = clamp(pocket.halfWidth * pass.radius, 4, edge.extent - center - 1);
        const [x, y] = pointAt(edge, pocket.p, center);
        const gradient = context.createRadialGradient(x, y, 0, x, y, radius);
        gradient.addColorStop(0, rgba(mix(mid, frame.palette[0], 0.25), 1));
        gradient.addColorStop(0.45, rgba(mix(mid, deep, 0.4), 0.5));
        gradient.addColorStop(1, rgba(deep, 0));
        context.fillStyle = gradient;
        context.globalAlpha = clamp(pass.alpha * frame.glow * (0.75 + 0.35 * pocket.breathe + 0.25 * frame.lift + 0.9 * pocket.surge), VEIL_ALPHA[0], VEIL_ALPHA[1]);
        context.beginPath();
        const [ax, ay] = pointAt(edge, pocket.p - radius, Math.max(0, center - radius));
        const [bx, by] = pointAt(edge, pocket.p + radius, center + radius);
        context.rect(Math.min(ax, bx), Math.min(ay, by), Math.abs(bx - ax), Math.abs(by - ay));
        context.fill();
      }
    }
  }

  function traceBell(context, edge, pocket, widthScale, heightScale, samples) {
    for (let i = 0; i <= samples; i++) {
      const z = -1 + (2 * i) / samples;
      const shape = Math.pow(Math.max(0, 1 - z * z), 0.85);
      const ripple = pocket.height * 0.08 * Math.sin(z * 4.5 + swayPhase * 0.8 + pocket.seed * 6) * (1 - z * z);
      const tilt = pocket.height * 0.12 * z * Math.sin(swayPhase * 0.4 + pocket.seed * 9) * shape;
      const d = pocket.rim + (pocket.height * shape + ripple + tilt) * heightScale;
      const [x, y] = pointAt(edge, pocket.p + z * pocket.halfWidth * widthScale, d);
      if (i === 0) context.moveTo(x, y);
      else context.lineTo(x, y);
    }
  }

  // 2b. Membrane ribbons: the bell and (in richer modes) an inner bell.
  function drawMembranes(context, edge, pockets, frame) {
    const [core, mid, deep] = frame.palette;
    const bells = frame.budget.innerBell ? [[1, 1, 1], [0.62, 0.6, 0.6]] : [[1, 1, 1]];
    for (const pocket of pockets) {
      for (const [widthScale, heightScale, strength] of bells) {
        const [x0, y0] = pointAt(edge, pocket.p - pocket.halfWidth * widthScale, pocket.rim);
        const [x1, y1] = pointAt(edge, pocket.p + pocket.halfWidth * widthScale, pocket.rim);
        frame.budget.ribbons.forEach((pass, index) => {
          const last = index === frame.budget.ribbons.length - 1;
          // The membrane dissolves toward its open skirt: no hard arch ends.
          const color = last ? mix(mid, core, 0.45) : mix(mid, deep, 0.3);
          const gradient = context.createLinearGradient(x0, y0, x1, y1);
          gradient.addColorStop(0, rgba(color, 0));
          gradient.addColorStop(0.22, rgba(color, 0.55));
          gradient.addColorStop(0.5, rgba(color, 1));
          gradient.addColorStop(0.78, rgba(color, 0.55));
          gradient.addColorStop(1, rgba(color, 0));
          context.strokeStyle = gradient;
          context.lineWidth = pass.width * edge.lineScale;
          context.globalAlpha = clamp(pass.alpha * strength * frame.glow * (0.7 + 0.3 * pocket.breathe + 0.2 * frame.lift + 0.8 * pocket.surge), VEIL_ALPHA[0], VEIL_ALPHA[1]);
          context.beginPath();
          traceBell(context, edge, pocket, widthScale, heightScale, frame.budget.bellSamples);
          context.stroke();
        });
      }
    }
  }

  // 3. Trailing filaments: damped harmonic sway, fading to nothing at the tip.
  function drawFilaments(context, edge, pockets, frame) {
    const [core, mid] = frame.palette;
    const color = mix(mid, core, 0.3);
    const samples = frame.budget.tendrilSamples;
    const n = frame.budget.tendrils;
    for (const pocket of pockets) {
      for (let i = 0; i < n; i++) {
        const z = n === 1 ? 0 : -0.6 + (1.2 * i) / (n - 1);
        const h = hash01(pocket.k * 31 + i * 977 + edge.seed);
        const length = edge.extent * (0.5 + 0.45 * frame.lift) * pocket.size * (0.85 + 0.3 * h);
        const rootP = pocket.p + z * pocket.halfWidth * 0.8;
        const rootD = pocket.rim * (1 - 0.25 * z * z);
        const points = [];
        for (let j = 0; j <= samples; j++) {
          const t = j / samples;
          const envelope = 2.2 * t * Math.exp(-1.1 * t);
          const wave = Math.sin(Math.PI * 2 * 1.25 * t - swayPhase + h * 6 + i);
          const along = rootP - length * 0.85 * t + length * 0.12 * envelope * wave;
          const d = clamp(rootD * (1 - 0.78 * t) + length * 0.05 * envelope * Math.cos(Math.PI * 2 * 0.9 * t - swayPhase * 0.7 + h * 3), 1, edge.extent - 1);
          points.push(pointAt(edge, along, d));
        }
        const [x0, y0] = points[0];
        const [x1, y1] = points[points.length - 1];
        const gradient = context.createLinearGradient(x0, y0, x1, y1);
        gradient.addColorStop(0, rgba(color, 1));
        gradient.addColorStop(0.55, rgba(color, 0.45));
        gradient.addColorStop(1, rgba(color, 0));
        context.strokeStyle = gradient;
        context.lineWidth = clamp((1.15 - 0.2 * Math.abs(z)) * edge.lineScale, FILAMENT_WIDTH[0], FILAMENT_WIDTH[1]);
        context.globalAlpha = clamp((0.2 + 0.08 * frame.lift + 0.06 * pocket.breathe + 0.14 * pocket.surge) * Math.pow(frame.glow, 0.5), FILAMENT_ALPHA[0], FILAMENT_ALPHA[1]);
        context.beginPath();
        points.forEach(([x, y], j) => (j === 0 ? context.moveTo(x, y) : context.lineTo(x, y)));
        context.stroke();
      }
    }
  }

  // 4. Plankton motes, blinking in slow phase waves along the edge.
  function drawMotes(context, edge, motes, frame) {
    const core = frame.palette[0];
    const buckets = [[], [], [], []];
    const halos = [];
    for (const mote of motes) {
      const u = mote.p + edge.offset;
      const fade = smoothstep(0, 1.2, mote.age) * (1 - smoothstep(mote.life - 1.5, mote.life, mote.age)) *
        (1 - smoothstep(edge.extent * 0.7, edge.extent - MOTE_RADIUS[1] * 2, mote.d));
      const blink = 0.55 + 0.45 * Math.sin(simTime * 1.3 + u * 0.011 + mote.phase);
      const lit = sparkleAt(edge, u);
      const alpha = clamp01(fade * (0.12 + 0.24 * blink + 0.1 * frame.lift + 0.7 * lit + (mote.seeded ? 0.15 : 0)) * Math.pow(frame.glow, 0.4));
      if (alpha < 0.03) continue;
      const radius = clamp(mote.size * (1 + 0.3 * lit), MOTE_RADIUS[0], MOTE_RADIUS[1]);
      const [x, y] = pointAt(edge, mote.p, mote.d);
      buckets[Math.min(3, Math.floor(alpha * 4))].push(x, y, radius);
      if (frame.budget.moteHalos === "all" || (frame.budget.moteHalos === "lit" && lit > 0.25)) halos.push(x, y, radius * 2, alpha);
    }
    context.fillStyle = rgba(mix(core, WHITE, 0.2), 1);
    if (halos.length) {
      context.globalAlpha = 0.22 * Math.max(...halos.filter((_, i) => i % 4 === 3)) ;
      context.beginPath();
      for (let i = 0; i < halos.length; i += 4) {
        context.moveTo(halos[i] + halos[i + 2], halos[i + 1]);
        context.arc(halos[i], halos[i + 1], halos[i + 2], 0, Math.PI * 2);
      }
      context.fill();
    }
    buckets.forEach((items, index) => {
      if (items.length === 0) return;
      context.globalAlpha = (index + 1) / 4 * 0.85;
      context.beginPath();
      for (let i = 0; i < items.length; i += 3) {
        context.moveTo(items[i] + items[i + 2], items[i + 1]);
        context.arc(items[i], items[i + 1], items[i + 2], 0, Math.PI * 2);
      }
      context.fill();
    });
  }

  function drawBioluminescence(options) {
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
    if (!context || !(width > 0) || !(height > 0)) return;

    const mode = BUDGETS[performanceMode] ? performanceMode : "balanced";
    const budget = BUDGETS[mode];
    const motion = getMotionFactor(settings);
    const react = getReactFactor(settings);
    const density = getDensityFactor(settings);
    const delta = getFrameDelta(time);
    if (delta > 0) updateAudio(delta, smoothedLevel, audioBands, motion, react);

    const edges = resolveEdges(settings, width, height);
    if (edges.length === 0) return;

    const glow = getGlowFactor(settings);
    const lift = getLift();
    const frame = {
      budget,
      palette: getBioluminescencePalette(settings),
      glow,
      lift,
      washAlpha: clamp((0.06 + 0.04 * lift + 0.03 * envelopes.bass) * Math.pow(glow, 0.7), WASH_ALPHA[0], WASH_ALPHA[1])
    };
    const pockets = edges.map((edge) => pocketsFor(edge, budget, density, lift));
    const motes = edges.map((edge, i) => {
      const pool = getMotes(edge, budget, density, pockets[i]);
      if (delta > 0) updateMotes(pool, edge, pockets[i], delta, motion);
      return pool;
    });

    context.save();
    context.shadowBlur = 0;
    context.shadowColor = "transparent";
    context.globalCompositeOperation = "source-over";
    context.lineCap = "round";
    context.lineJoin = "round";
    edges.forEach((edge) => drawWash(context, edge, frame));
    edges.forEach((edge, i) => drawBlooms(context, edge, pockets[i], frame));
    edges.forEach((edge, i) => drawMembranes(context, edge, pockets[i], frame));
    edges.forEach((edge, i) => drawFilaments(context, edge, pockets[i], frame));
    edges.forEach((edge, i) => drawMotes(context, edge, motes[i], frame));
    context.globalAlpha = 1;
    context.shadowBlur = 0;
    context.restore();
  }

  // --- Read-only diagnostics (tests) ----------------------------------------

  function getBioluminescenceSnapshot() {
    return {
      breath,
      bass: bands.bass,
      mids: bands.mids,
      highs: bands.highs,
      envelopes: { ...envelopes },
      lift: getLift(),
      beats,
      sparkles,
      drift,
      swayPhase,
      breathTime,
      simTime,
      surges: surges.map((surge) => ({ age: surge.age, strength: surge.strength })),
      sparkleWaves: sparkleWaves.map((wave) => ({ age: wave.age, at: wave.at, strength: wave.strength })),
      motes: [...motePools.values()].reduce((n, pool) => n + pool.motes.length, 0)
    };
  }

  // Edges and their bells for a configuration, at the current state (or a
  // given breathing level).
  function getBioluminescenceLayout(settings = {}, width = 1920, height = 1080, performanceMode = "balanced", lift = getLift()) {
    const budget = BUDGETS[performanceMode] || BUDGETS.balanced;
    const density = getDensityFactor(settings);
    return resolveEdges(settings, width, height).map((edge) => ({
      screen: edge.screen,
      logical: edge.logical,
      length: edge.length,
      extent: edge.extent,
      offset: edge.offset,
      spacing: (BASE_SPACING * edge.scale * budget.spacing) / density,
      pockets: pocketsFor(edge, budget, density, lift).map((pocket) => ({
        k: pocket.k, u: pocket.u, p: pocket.p, rim: pocket.rim, top: pocket.top,
        height: pocket.height, halfWidth: pocket.halfWidth, breathe: pocket.breathe,
        surge: pocket.surge, contract: pocket.contract
      }))
    }));
  }

  window.ParalineBioluminescence = {
    getBioluminescenceAudioMultiplier,
    getBioluminescencePalette,
    getBioluminescenceLayout,
    getBioluminescenceSnapshot,
    drawBioluminescence
  };
})();
