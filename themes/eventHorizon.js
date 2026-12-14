(() => {
  const { clamp01, hexToRgb } = window.ParalineShared;

  // ============================================================================
  // Event Horizon: a black hole peeking up from the edge of the screen.
  //
  // A wide, very shallow dome (the top of a huge ellipse centred below the
  // bezel) is the event horizon. Around it, back to front (all vector, zero
  // shadowBlur):
  //   1. gravitational halo  an elliptical radial gradient fading out well
  //                          before the extent cap
  //   2. lensing / accretion 1-3 concentric, wider and taller elliptical arcs
  //                          (soft halo strokes, then crisp filaments) with
  //                          relativistic Doppler asymmetry: the side the
  //                          plasma orbits toward is brighter and warmer
  //   3. shadow core         an obsidian dome fading to clear at the bezel
  //   4. photon ring         a razor rim hugging the dome, with a soft bloom
  //   5. orbital dust        motes gliding along the accretion arcs, plus
  //                          pinpoint photon glints on treble transients
  //
  // Everything stays within `extent` of its edge (6.5 / 9.5 / 13% of the screen
  // height for subtle / medium / grand, 9% per edge when both edges are on),
  // so the middle of the screen is always clear. The look is ambient: a soft
  // halo, a whisper of dusk tint where the hole sits, threadlike plasma and an
  // understated photon rim that only flares on beats.
  //
  // Audio (audioBands, or smoothedLevel for any missing band):
  //   level -> disk luminosity, lensing height and halo reach breathe
  //   bass  -> beat detector launches a gravitational shockwave: light runs
  //            out along the rings from the apex and an arc expands outward,
  //            while the photon ring flares
  //   mids  -> plasma flow speed and a shimmer drifting along the arcs
  //   highs -> treble transients ignite photon glints and dust sparkles
  //
  // Geometry is computed in logical x (unmirrored, panoramic-aware) and mapped
  // to the screen at the end, so isMirrored is an exact horizontal flip
  // (Doppler side and orbit direction included).
  // ============================================================================

  const WHITE = [255, 255, 255];
  const OBSIDIAN = [2, 4, 10];

  // [photonCore, accretionMid, outerHalo].
  const HEX_PALETTES = {
    gargantua: ["#fff7ed", "#f59e0b", "#ea580c"],
    singularity: ["#ecfeff", "#22d3ee", "#6366f1"],
    crimsonNova: ["#fff1f2", "#e11d48", "#9f1239"],
    monolith: ["#f8fafc", "#94a3b8", "#3b82f6"]
  };
  const PALETTES = Object.fromEntries(Object.entries(HEX_PALETTES).map(([key, colors]) => [key, colors.map(hexToRgb)]));
  const CUSTOM_CORE_LIFT = 0.25;

  const EDGE_MODES = new Set(["bottom", "top", "both"]);
  // Maximum extent from the edge as a fraction of the screen height.
  const HEIGHT_FRACTIONS = { subtle: 0.065, medium: 0.095, grand: 0.13 };
  const PAIRED_FRACTION = 0.09;        // both edges: the central 82% stays clear
  const RADIUS_FRACTION = 0.4;         // dome semi-major axis / span width
  const DOME_FLATNESS = 0.32;          // dome semi-minor / semi-major
  const DOME_PEAK = [0.4, 0.05];       // fraction of the extent (+ breathing)
  const HALO_REACH = [0.84, 0.14];

  // Arcs: peak as a fraction of the extent (+ breathing), width relative to
  // the dome, colour tone (0 core .. 1 outer), Doppler strength, filament px.
  const ARCS = [
    { peak: 0.58, lift: 0.06, kx: 1.05, tone: 0.2, strength: 1, filament: 1.3 },
    { peak: 0.7, lift: 0.08, kx: 1.32, tone: 0.5, strength: 0.9, filament: 1.1 },
    { peak: 0.82, lift: 0.07, kx: 1.6, tone: 0.8, strength: 0.8, filament: 0.9 }
  ];

  const BUDGETS = {
    quality: {
      arcs: 3, samples: 84, motes: 54, glints: 16, rippleArcs: true, shimmer: true,
      halos: [{ width: 38, alpha: [0.03, 0.075] }, { width: 26, alpha: [0.04, 0.095] }]
    },
    balanced: {
      arcs: 2, samples: 64, motes: 30, glints: 10, rippleArcs: true, shimmer: true,
      halos: [{ width: 34, alpha: [0.03, 0.075] }, { width: 26, alpha: [0.04, 0.095] }]
    },
    performance: {
      arcs: 1, samples: 44, motes: 0, glints: 4, rippleArcs: false, shimmer: false,
      halos: [{ width: 28, alpha: [0.04, 0.1] }]
    }
  };

  const HALO_STROKE_ALPHA = [0.025, 0.11];
  const RIPPLE_ALPHA_MAX = 0.16;       // the shockwave arc stays a little brighter
  const HALO_STROKE_CAP = 0.34;        // widest halo stroke, fraction of the extent
  const FILAMENT_ALPHA = [0.1, 0.32];
  const FILAMENT_WIDTH = [0.7, 1.35];
  const HALO_ALPHA = [0.07, 0.22];
  const SHADOW_ALPHA = [0.08, 0.22];
  const PHOTON_WIDTH = [0.9, 1.5];
  const PHOTON_ALPHA = [0.22, 0.68];
  const PHOTON_BLOOM = [8, 12];
  const PHOTON_BLOOM_ALPHA = [0.06, 0.16];
  const MOTE_RADIUS = [0.6, 1.4];
  const MOTE_PEAK_ALPHA = 0.45;
  const GLINT_RADIUS = [1.1, 2.1];
  const GLINT_PEAK_ALPHA = 0.55;
  const DOPPLER_DIM = 0.58;            // relative brightness of the receding side
  const BASE_U = [0, 0.05, 0.13, 0.24, 0.37, 0.5, 0.63, 0.76, 0.87, 0.95, 1];

  const SENSITIVITY_MULTIPLIERS = { low: 2.2, medium: 3.0, high: 4.2 };
  const REACT_FACTORS = { low: 0.75, medium: 1, high: 1.3 };
  const MOTION_FACTORS = { calm: 0.55, balanced: 1, energetic: 1.6 };
  const GLOW_FACTORS = { soft: 0.75, medium: 1, strong: 1.35 };

  // Timing and audio response.
  const DEFAULT_FRAME_DELTA = 1 / 60;
  const MAX_FRAME_DELTA = 0.05;
  const MIN_FRAME_DELTA = 0.001;
  const BREATH_RATES = [1.4, 0.5];
  const BAND_RATES = { bass: [3.5, 1.2], mids: [2.5, 1.0], highs: [6, 2.5] };
  const TRACK_AVERAGE_RATE = 0.7;
  const TRACK_SPREAD_RATE = 0.5;
  const ENVELOPE_RATES = { bass: [9, 4.5], mids: [2.2, 1.1], highs: [14, 5], swell: [1.4, 0.7] };
  const BEAT_TRIGGER = 0.5;
  const BEAT_REARM = 0.25;
  const BEAT_COOLDOWN = 0.2;
  const MAX_RIPPLES = 3;
  const RIPPLE_TIME = 1.35;            // s at balanced motion
  const SPARKLE_TRIGGER = 0.35;
  const SPARKLE_REARM = 0.2;
  const SPARKLE_COOLDOWN = 0.08;
  const SPARKLE_DECAY = 6;
  const GLINT_LIFE = [0.25, 0.5];
  const MOTE_SPEED = [22, 60];         // px/s along the arc at flow 1
  const BASE_SEED = 0x9e3779b9;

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
  let sparkle = 0;
  let sparkleArmed = true;
  let lastSparkleAt = -Infinity;
  let sparkles = 0;
  let flow = 0;                        // plasma flow distance (px at flow 1)
  let shimmerPhase = 0;
  let rngState = BASE_SEED;
  const ripples = [];
  const motePools = new Map();         // edge -> motes
  const glints = [];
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

  // --- Settings -------------------------------------------------------------

  function getEventHorizonAudioMultiplier(settings = {}) {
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

  // Movement Speed slider (customSpeed 1-100): 30 = balanced.
  function getMotionFactor(settings = {}) {
    if (settings.motionStyle === "custom") {
      const speed = Number.isFinite(settings.customSpeed) ? settings.customSpeed : 30;
      return clamp(speed / 30, 0.1, 3.4);
    }
    return MOTION_FACTORS[settings.motionStyle] || MOTION_FACTORS.balanced;
  }

  // Glow Strength slider (customGlowStrength 1-100): 30 = medium.
  function getGlowFactor(settings = {}) {
    if (settings.glowStrength === "custom") {
      const raw = Number.isFinite(settings.customGlowStrength)
        ? settings.customGlowStrength
        : (Number.isFinite(settings.customGlow) ? settings.customGlow : 30);
      return clamp(raw / 30, 0.2, 3.4);
    }
    return GLOW_FACTORS[settings.glowStrength] || GLOW_FACTORS.medium;
  }

  // [photonCore, accretionMid, outerHalo]. Custom: invalid entries dropped;
  // one colour fills the ramp, two get a blended middle; the core is lifted
  // toward white; none valid -> gargantua.
  function getEventHorizonPalette(settings = {}) {
    if (settings.colorStyle !== "custom") {
      return PALETTES[settings.colorStyle] || PALETTES.gargantua;
    }
    const key = JSON.stringify(settings.customColors);
    if (key === paletteCacheKey) return paletteCacheValue;
    const valid = Array.isArray(settings.customColors)
      ? settings.customColors.map((value) => (typeof value === "string" ? hexToRgb(value) : null)).filter(Boolean)
      : [];
    let palette = PALETTES.gargantua;
    if (valid.length > 0) {
      let stops = valid.slice(0, 3);
      if (valid.length === 1) stops = [valid[0], valid[0], valid[0]];
      if (valid.length === 2) stops = [valid[0], mix(valid[0], valid[1], 0.5), valid[1]];
      palette = [mix(stops[0], WHITE, CUSTOM_CORE_LIFT), stops[1], stops[2]];
    }
    paletteCacheKey = key;
    paletteCacheValue = palette;
    return palette;
  }

  // --- Geometry -------------------------------------------------------------

  // Active edges with their extent and horizontal frame. cx is the logical
  // centre: the middle of the monitor, or of a horizontal panoramic span.
  function resolveEdges(settings, width, height) {
    const mode = EDGE_MODES.has(settings.edgeMode) ? settings.edgeMode : "bottom";
    const suppressed = settings.suppressedEdges || {};
    const wanted = mode === "both" ? ["bottom", "top"] : [mode];
    const active = wanted.filter((screen) => !suppressed[screen]);
    if (active.length === 0) return [];
    const fraction = HEIGHT_FRACTIONS[settings.horizonScale] || HEIGHT_FRACTIONS.medium;
    const cap = active.length === 2 ? Math.min(fraction, PAIRED_FRACTION) : fraction;
    const scale = clamp(Math.min(width, height) / 1080, 0.6, 1.6);
    const extent = Math.min(height * cap, cap * 1080 * scale);

    const panoramic = settings.panoramic || {};
    const spanning = panoramic && panoramic.enabled !== false && panoramic.orientation !== "vertical" &&
      Number.isFinite(panoramic.xOffset) && Number.isFinite(panoramic.spanWidth) && panoramic.spanWidth > width;
    const spanWidth = spanning ? panoramic.spanWidth : width;
    const cx = spanning ? spanWidth / 2 - panoramic.xOffset : width / 2;

    return active.map((screen) => ({
      screen,
      width,
      height,
      extent,
      cx,
      radius: spanWidth * RADIUS_FRACTION,
      mirrored: Boolean(settings.isMirrored),
      lineScale: clamp(Math.sqrt(Math.min(width, height) / 1080), 0.85, 1.3)
    }));
  }

  // Dome, arcs and halo for an edge at a breathing level.
  function shapeEdge(edge, budget, lift) {
    const E = edge.extent;
    const peak = E * (DOME_PEAK[0] + DOME_PEAK[1] * lift);
    const ry = Math.max(edge.radius * DOME_FLATNESS, peak * 1.8);
    const centerDepth = peak - ry;     // below the bezel
    const haloHalf = (width) => Math.min(width * edge.lineScale * 1.1, E * HALO_STROKE_CAP) / 2;
    const widest = Math.max(...budget.halos.map((pass) => pass.width));
    const arcs = ARCS.slice(0, budget.arcs).map((arc, index) => {
      const arcPeak = Math.min(E * (arc.peak + arc.lift * lift), E - haloHalf(widest) - 1);
      return { index, ...arc, peak: arcPeak, rx: edge.radius * arc.kx, ry: arcPeak - centerDepth };
    });
    return {
      peak,
      rx: edge.radius,
      ry,
      centerDepth,
      arcs,
      haloReach: E * (HALO_REACH[0] + HALO_REACH[1] * lift),
      haloHalf
    };
  }

  function toX(edge, xl) {
    return edge.mirrored ? edge.width - xl : xl;
  }

  function toY(edge, d) {
    return edge.screen === "bottom" ? edge.height - d : d;
  }

  // Visible angle range of an ellipse (centre below the bezel): theta in
  // [t0, PI - t0] is above the edge. Angles run from the logical right.
  function visibleFrom(ry, centerDepth) {
    return Math.asin(clamp(-centerDepth / ry, -1, 1));
  }

  function traceEllipse(context, edge, rx, ry, centerDepth, samples, overshoot = 0.02) {
    const t0 = visibleFrom(ry, centerDepth) - overshoot;
    const t1 = Math.PI - t0;
    for (let i = 0; i <= samples; i++) {
      const theta = t0 + ((t1 - t0) * i) / samples;
      const x = toX(edge, edge.cx + rx * Math.cos(theta));
      const y = toY(edge, centerDepth + ry * Math.sin(theta));
      if (i === 0) context.moveTo(x, y);
      else context.lineTo(x, y);
    }
  }

  // Horizontal gradient across the visible part of an arc (logical left ->
  // right): fades at the flanks, Doppler-dim on the left, brighter and warmer
  // on the right, with a drifting shimmer and the shockwave light bands.
  function arcGradient(context, edge, frame, rx, ry, centerDepth, color, options = {}) {
    const halfWidth = rx * Math.cos(visibleFrom(ry, centerDepth));
    const x0 = toX(edge, edge.cx - halfWidth);
    const x1 = toX(edge, edge.cx + halfWidth);
    const y = toY(edge, 0);
    const gradient = context.createLinearGradient(x0, y, x1, y);
    const doppler = options.doppler === undefined ? 1 : options.doppler;
    const warm = mix(color, frame.palette[0], 0.45);
    const bandsAt = [];
    if (options.shimmer > 0.01) bandsAt.push({ u: frame.shimmerU, width: 0.07, gain: options.shimmer });
    if (options.ripples) {
      for (const ripple of frame.rippleBands) {
        bandsAt.push({ u: 0.5 - ripple.spread, width: 0.045, gain: ripple.gain * options.ripples });
        bandsAt.push({ u: 0.5 + ripple.spread, width: 0.045, gain: ripple.gain * options.ripples });
      }
    }
    const positions = new Set(BASE_U);
    for (const band of bandsAt) {
      for (const k of [-2, -1, 0, 1, 2]) {
        const u = band.u + k * band.width;
        if (u > 0 && u < 1) positions.add(Math.round(u * 1000) / 1000);
      }
    }
    const sorted = [...positions].sort((a, b) => a - b);
    for (const u of sorted) {
      const flank = smoothstep(0, 0.14, u) * (1 - smoothstep(0.86, 1, u));
      const side = smoothstep(0.08, 0.92, u);
      const dop = 1 - doppler * (1 - DOPPLER_DIM) * (1 - side);
      let boost = 0;
      for (const band of bandsAt) {
        const z = (u - band.u) / band.width;
        boost += band.gain * Math.exp(-z * z);
      }
      const alpha = clamp01(0.8 * flank * dop * (1 + boost));
      gradient.addColorStop(u, rgba(mix(color, warm, doppler * side * 0.8), alpha));
    }
    return gradient;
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

  // How far a value sits above its running average, in units of its spread.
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

  function getFlare() {
    let wave = 0;
    for (const ripple of ripples) wave = Math.max(wave, rippleEnvelope(ripple));
    return clamp01(0.55 * envelopes.bass + 0.75 * wave);
  }

  function rippleEnvelope(ripple) {
    const p = ripple.age / ripple.duration;
    return ripple.strength * Math.pow(Math.max(0, 1 - p), 1.6) * smoothstep(0, 0.06, p);
  }

  function updateAudio(delta, smoothedLevel, audioBands, motion, react, budget) {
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

    // Kicks launch a gravitational shockwave.
    if (relBass < BEAT_REARM) beatArmed = true;
    if (beatArmed && audible > 0.5 && relBass * react > BEAT_TRIGGER && simTime - lastBeatAt >= BEAT_COOLDOWN) {
      beatArmed = false;
      lastBeatAt = simTime;
      beats += 1;
      if (ripples.length >= MAX_RIPPLES) ripples.shift();
      ripples.push({
        age: 0,
        duration: RIPPLE_TIME / Math.sqrt(clamp(motion, 0.4, 2.5)),
        strength: clamp01(0.55 + 0.45 * (relBass * react - BEAT_TRIGGER))
      });
    }
    for (const ripple of ripples) ripple.age += delta;
    while (ripples.length && ripples[0].age >= ripples[0].duration) ripples.shift();

    // Treble transients ignite photon glints.
    sparkle *= Math.exp(-SPARKLE_DECAY * delta);
    if (sparkle < 1e-4) sparkle = 0;
    if (envelopes.highs < SPARKLE_REARM) sparkleArmed = true;
    if (sparkleArmed && envelopes.highs > SPARKLE_TRIGGER && simTime - lastSparkleAt >= SPARKLE_COOLDOWN) {
      sparkleArmed = false;
      lastSparkleAt = simTime;
      sparkles += 1;
      sparkle = Math.max(sparkle, 0.5 + 0.5 * envelopes.highs);
      const count = Math.max(1, Math.round(budget.glints * (0.35 + 0.4 * envelopes.highs)));
      for (let i = 0; i < count; i++) {
        if (glints.length >= budget.glints) glints.shift();
        glints.push({
          arc: random() < 0.6 ? -1 : 0,
          theta: Math.PI * (0.2 + 0.6 * random()),
          age: 0,
          life: lerp(GLINT_LIFE, random()),
          size: 1.2 + 0.9 * random(),
          edge: random()
        });
      }
    }
    for (const glint of glints) glint.age += delta;
    for (let i = glints.length - 1; i >= 0; i--) if (glints[i].age >= glints[i].life) glints.splice(i, 1);

    // Plasma flow (mids speed it up; it never stops).
    flow += delta * motion * (0.45 + 0.9 * envelopes.mids + 0.25 * breath);
    shimmerPhase += delta * motion * (0.05 + 0.12 * envelopes.mids);
  }

  function getMotes(key, count) {
    let pool = motePools.get(key);
    if (!pool || pool.length !== count) {
      pool = [];
      for (let i = 0; i < count; i++) {
        pool.push({
          arc: i,
          theta: Math.PI * random(),
          speed: lerp(MOTE_SPEED, random()),
          size: lerp(MOTE_RADIUS, random()),
          offset: (random() - 0.5) * 6,
          seed: random(),
          base: 0
        });
      }
      motePools.set(key, pool);
    }
    return pool;
  }

  // --- Drawing --------------------------------------------------------------

  // 1. Deep gravitational halo: an elliptical radial gradient (circle scaled
  //    vertically) filling only the band within the halo reach.
  function drawHalo(context, edge, shape, frame) {
    const reachFromCenter = shape.haloReach - shape.centerDepth;
    const radius = shape.rx * 1.7;
    const sy = reachFromCenter / radius;
    const cy = toY(edge, shape.centerDepth);
    const yA = toY(edge, 0);
    const yB = toY(edge, shape.haloReach);
    const tEdge = -shape.centerDepth / reachFromCenter;
    const tPeak = (shape.peak - shape.centerDepth) / reachFromCenter;
    const [, mid, outer] = frame.palette;
    context.save();
    context.translate(toX(edge, edge.cx), cy);
    context.scale(1, sy);
    const gradient = context.createRadialGradient(0, 0, 0, 0, 0, radius);
    const peakAt = Math.min(0.97, tPeak);
    gradient.addColorStop(0, rgba(outer, 0.6));
    gradient.addColorStop(Math.min(tEdge, peakAt - 0.01), rgba(mid, 0.85));
    gradient.addColorStop(peakAt, rgba(mid, 1));
    // An eased falloff: no visible edge where the glow ends.
    for (const [f, mixAmount, alpha] of [[0.18, 0.3, 0.74], [0.4, 0.65, 0.46], [0.62, 1, 0.24], [0.8, 1, 0.1], [0.92, 1, 0.03]]) {
      gradient.addColorStop(peakAt + (1 - peakAt) * f, rgba(mix(mid, outer, mixAmount), alpha));
    }
    gradient.addColorStop(1, rgba(outer, 0));
    context.fillStyle = gradient;
    context.globalAlpha = frame.haloAlpha;
    context.beginPath();
    const top = (Math.min(yA, yB) - cy) / sy;
    const bottom = (Math.max(yA, yB) - cy) / sy;
    context.rect(-edge.width * 2, top, edge.width * 4, bottom - top);
    context.fill();
    context.restore();
  }

  // 2. Lensing and accretion arcs: soft halo strokes, then crisp filaments.
  function drawArcs(context, edge, shape, frame, filaments) {
    const [core, mid, outer] = frame.palette;
    const samples = frame.budget.samples;
    for (const arc of shape.arcs) {
      if (!filaments) {
        frame.budget.halos.forEach((pass, index) => {
          context.strokeStyle = arcGradient(context, edge, frame, arc.rx, arc.ry, shape.centerDepth,
            mix(mid, outer, 0.3 + 0.5 * arc.tone), { shimmer: 0, ripples: 0.5 });
          context.lineWidth = Math.min(pass.width * edge.lineScale * (0.9 + 0.2 * frame.lift), edge.extent * HALO_STROKE_CAP);
          context.globalAlpha = clamp(lerp(pass.alpha, frame.glowLevel) * arc.strength * frame.glow * (1 + 0.35 * frame.flare),
            HALO_STROKE_ALPHA[0], HALO_STROKE_ALPHA[1]);
          context.beginPath();
          traceEllipse(context, edge, arc.rx, arc.ry, shape.centerDepth, samples);
          context.stroke();
          void index;
        });
        continue;
      }
      context.strokeStyle = arcGradient(context, edge, frame, arc.rx, arc.ry, shape.centerDepth,
        mix(core, mid, arc.tone), { shimmer: frame.shimmer, ripples: 1 });
      context.lineWidth = clamp(arc.filament * edge.lineScale * (1 + 0.25 * frame.flare), FILAMENT_WIDTH[0], FILAMENT_WIDTH[1]);
      context.globalAlpha = clamp((0.17 + 0.07 * frame.lift + 0.07 * frame.flare) * arc.strength * Math.pow(frame.glow, 0.5),
        FILAMENT_ALPHA[0], FILAMENT_ALPHA[1]);
      context.beginPath();
      traceEllipse(context, edge, arc.rx, arc.ry, shape.centerDepth, samples);
      context.stroke();
    }
  }

  // Shockwave arcs expanding from the photon ring out past the accretion arcs.
  function drawRippleArcs(context, edge, shape, frame) {
    if (!frame.budget.rippleArcs || ripples.length === 0) return;
    const outerArc = shape.arcs[shape.arcs.length - 1];
    const maxPeak = Math.min(edge.extent - shape.haloHalf(22) - 1, outerArc ? outerArc.peak + edge.extent * 0.06 : shape.peak * 1.8);
    const maxKx = outerArc ? outerArc.kx * 1.08 : 1.4;
    const [, mid, outer] = frame.palette;
    for (const ripple of ripples) {
      const env = rippleEnvelope(ripple);
      if (env < 0.02) continue;
      const p = ripple.age / ripple.duration;
      const q = 1 - (1 - p) * (1 - p);
      const peak = shape.peak + (maxPeak - shape.peak) * q;
      const rx = shape.rx * (1 + (maxKx - 1) * q);
      const ry = peak - shape.centerDepth;
      context.strokeStyle = arcGradient(context, edge, frame, rx, ry, shape.centerDepth, mix(mid, outer, 0.35), {});
      context.lineWidth = Math.min(22 * edge.lineScale, edge.extent * HALO_STROKE_CAP * 0.65);
      context.globalAlpha = clamp(0.24 * env * frame.glow, 0, RIPPLE_ALPHA_MAX);
      context.beginPath();
      traceEllipse(context, edge, rx, ry, shape.centerDepth, frame.budget.samples);
      context.stroke();
    }
  }

  // 3. The negative space of the hole: a whisper of dusk tint, clear at the
  //    top curve, strongest in the middle and easing off toward the bezel so
  //    the taskbar and anything under the dome stay legible.
  function drawShadow(context, edge, shape, frame) {
    const gradient = context.createLinearGradient(0, toY(edge, shape.peak), 0, toY(edge, 0));
    const dusk = mix(OBSIDIAN, frame.palette[2], 0.22);
    gradient.addColorStop(0, rgba(OBSIDIAN, 0));
    gradient.addColorStop(0.3, rgba(dusk, 0.55));
    gradient.addColorStop(0.58, rgba(dusk, 1));
    gradient.addColorStop(0.82, rgba(dusk, 0.62));
    gradient.addColorStop(1, rgba(dusk, 0.3));
    context.fillStyle = gradient;
    context.globalAlpha = frame.shadowAlpha;
    context.beginPath();
    traceEllipse(context, edge, shape.rx, shape.ry, shape.centerDepth, frame.budget.samples, 0);
    context.closePath();
    context.fill();
  }

  // 4. Photon ring: an understated rim and a soft bloom at rest; both flare
  //    only on beat peaks.
  function drawPhotonRing(context, edge, shape, frame) {
    const [core] = frame.palette;
    const ringColor = mix(core, WHITE, 0.35);
    const ry = shape.ry + 0.6;
    context.strokeStyle = arcGradient(context, edge, frame, shape.rx, ry, shape.centerDepth, core, { doppler: 0.7, ripples: 1.2 });
    context.lineWidth = clamp((8.5 + 3 * frame.flare) * edge.lineScale, PHOTON_BLOOM[0], PHOTON_BLOOM[1]);
    context.globalAlpha = clamp((0.075 + 0.1 * frame.flare) * Math.pow(frame.glow, 0.7), PHOTON_BLOOM_ALPHA[0], PHOTON_BLOOM_ALPHA[1]);
    context.beginPath();
    traceEllipse(context, edge, shape.rx, ry, shape.centerDepth, frame.budget.samples);
    context.stroke();
    context.strokeStyle = arcGradient(context, edge, frame, shape.rx, ry, shape.centerDepth, ringColor, { doppler: 0.7, ripples: 1.2 });
    context.lineWidth = clamp((0.95 + 0.55 * frame.flare) * edge.lineScale, PHOTON_WIDTH[0], PHOTON_WIDTH[1]);
    context.globalAlpha = clamp(0.22 + 0.1 * frame.lift + 0.4 * frame.flare, PHOTON_ALPHA[0], PHOTON_ALPHA[1]);
    context.beginPath();
    traceEllipse(context, edge, shape.rx, ry, shape.centerDepth, frame.budget.samples);
    context.stroke();
  }

  function addSparkle(context, x, y, radius) {
    const w = radius * 0.2;
    context.moveTo(x, y - radius);
    context.lineTo(x + w, y - w);
    context.lineTo(x + radius, y);
    context.lineTo(x + w, y + w);
    context.lineTo(x, y + radius);
    context.lineTo(x - w, y + w);
    context.lineTo(x - radius, y);
    context.lineTo(x - w, y - w);
    context.closePath();
  }

  // 5. Orbital dust gliding along the accretion arcs (toward the bright
  //    side), fading at the flanks; photon glints on treble transients.
  function drawDust(context, edge, shape, frame, edgeIndex) {
    const [core] = frame.palette;
    const buckets = [[], [], [], []];
    const motes = frame.budget.motes > 0 && shape.arcs.length ? getMotes(edge.screen, frame.budget.motes) : [];
    for (const mote of motes) {
      const arc = shape.arcs[shape.arcs.length > 1 ? 1 + (mote.arc % (shape.arcs.length - 1)) : 0];
      const travel = (flow * mote.speed) / arc.rx;
      let theta = (mote.theta - travel) % Math.PI;
      if (theta < 0) theta += Math.PI;
      const d = shape.centerDepth + (arc.ry + mote.offset) * Math.sin(theta);
      if (d < 1) continue;
      const height = d / arc.peak;
      const flank = smoothstep(0.15, 0.6, height);
      const doppler = DOPPLER_DIM + (1 - DOPPLER_DIM) * (0.5 + 0.5 * Math.cos(theta));
      const twinkle = 0.5 + 0.5 * Math.sin(simTime * (1.1 + mote.seed * 2.3) + mote.seed * 40);
      const lit = mote.seed > 0.55 ? sparkle : 0;
      const alpha = clamp01(flank * doppler * (0.22 + 0.25 * frame.lift + 0.2 * twinkle + 0.5 * lit));
      if (alpha < 0.03) continue;
      const radius = clamp(mote.size * (1 + 0.35 * lit), MOTE_RADIUS[0], MOTE_RADIUS[1]);
      buckets[Math.min(3, Math.floor(alpha * 4))].push(toX(edge, edge.cx + arc.rx * Math.cos(theta)), toY(edge, Math.min(d, edge.extent - radius)), radius);
    }
    context.fillStyle = rgba(mix(core, WHITE, 0.2), 1);
    buckets.forEach((items, index) => {
      if (items.length === 0) return;
      context.globalAlpha = ((index + 1) / 4) * MOTE_PEAK_ALPHA * Math.pow(frame.glow, 0.3);
      context.beginPath();
      for (let i = 0; i < items.length; i += 3) {
        context.moveTo(items[i] + items[i + 2], items[i + 1]);
        context.arc(items[i], items[i + 1], items[i + 2], 0, Math.PI * 2);
      }
      context.fill();
    });

    // Glints belong to one edge each when both edges are on.
    const mine = glints.filter((glint) => frame.edgeCount === 1 || (glint.edge < 0.5) === (edgeIndex === 0));
    if (mine.length === 0) return;
    context.fillStyle = rgba(mix(core, WHITE, 0.6), 1);
    for (const glint of mine) {
      const p = glint.age / glint.life;
      const life = Math.sin(Math.PI * clamp01(p));
      if (life < 0.05) continue;
      const rx = glint.arc < 0 ? shape.rx : shape.arcs[0].rx;
      const ry = glint.arc < 0 ? shape.ry + 0.6 : shape.arcs[0].ry;
      const d = shape.centerDepth + ry * Math.sin(glint.theta);
      if (d < 2) continue;
      const radius = clamp(glint.size * edge.lineScale * (0.75 + 0.25 * life), GLINT_RADIUS[0], GLINT_RADIUS[1]);
      context.globalAlpha = clamp(GLINT_PEAK_ALPHA * life, 0, GLINT_PEAK_ALPHA);
      context.beginPath();
      addSparkle(context, toX(edge, edge.cx + rx * Math.cos(glint.theta)), toY(edge, Math.min(d, edge.extent - radius)), radius);
      context.fill();
    }
  }

  function drawEventHorizon(options) {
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
    const delta = getFrameDelta(time);
    if (delta > 0) updateAudio(delta, smoothedLevel, audioBands, motion, react, budget);

    const edges = resolveEdges(settings, width, height);
    if (edges.length === 0) return;

    const glow = getGlowFactor(settings);
    const lift = getLift();
    const flare = getFlare();
    const frame = {
      budget,
      palette: getEventHorizonPalette(settings),
      glow,
      lift,
      flare,
      glowLevel: clamp01(0.35 + 0.45 * lift + 0.2 * flare),
      haloAlpha: clamp((0.09 + 0.08 * lift + 0.07 * flare) * Math.pow(glow, 0.8), HALO_ALPHA[0], HALO_ALPHA[1]),
      shadowAlpha: clamp(0.14 + 0.05 * lift + 0.03 * flare, SHADOW_ALPHA[0], SHADOW_ALPHA[1]),
      shimmer: budget.shimmer ? clamp01(0.18 + 0.5 * envelopes.mids * audible) : 0,
      shimmerU: ((shimmerPhase % 1.3) + 1.3) % 1.3 - 0.15,
      rippleBands: ripples.map((ripple) => {
        const p = ripple.age / ripple.duration;
        return { spread: 0.48 * (1 - (1 - p) * (1 - p)), gain: 1.4 * rippleEnvelope(ripple) };
      }).filter((band) => band.gain > 0.02),
      edgeCount: edges.length
    };
    const shapes = edges.map((edge) => shapeEdge(edge, budget, lift));

    context.save();
    context.shadowBlur = 0;
    context.shadowColor = "transparent";
    context.globalCompositeOperation = "source-over";
    context.lineCap = "round";
    context.lineJoin = "round";

    edges.forEach((edge, i) => drawHalo(context, edge, shapes[i], frame));
    edges.forEach((edge, i) => drawArcs(context, edge, shapes[i], frame, false));
    edges.forEach((edge, i) => drawRippleArcs(context, edge, shapes[i], frame));
    edges.forEach((edge, i) => drawArcs(context, edge, shapes[i], frame, true));
    edges.forEach((edge, i) => drawShadow(context, edge, shapes[i], frame));
    edges.forEach((edge, i) => drawPhotonRing(context, edge, shapes[i], frame));
    edges.forEach((edge, i) => drawDust(context, edge, shapes[i], frame, i));

    context.globalAlpha = 1;
    context.shadowBlur = 0;
    context.restore();
  }

  // --- Read-only diagnostics (tests) ----------------------------------------

  function getEventHorizonSnapshot() {
    return {
      breath,
      bass: bands.bass,
      mids: bands.mids,
      highs: bands.highs,
      envelopes: { ...envelopes },
      lift: getLift(),
      flare: getFlare(),
      beats,
      sparkles,
      sparkle,
      flow,
      simTime,
      ripples: ripples.map((ripple) => ({ age: ripple.age, duration: ripple.duration, strength: ripple.strength })),
      glints: glints.length
    };
  }

  // Geometry for a configuration at a breathing level (1 = fully open).
  function getEventHorizonLayout(settings = {}, width = 1920, height = 1080, performanceMode = "balanced", lift = 1) {
    const budget = BUDGETS[performanceMode] || BUDGETS.balanced;
    return resolveEdges(settings, width, height).map((edge) => {
      const shape = shapeEdge(edge, budget, lift);
      return {
        screen: edge.screen,
        extent: edge.extent,
        centerX: toX(edge, edge.cx),
        radius: edge.radius,
        domePeak: shape.peak,
        centerDepth: shape.centerDepth,
        haloReach: shape.haloReach,
        arcs: shape.arcs.map((arc) => ({ peak: arc.peak, rx: arc.rx, ry: arc.ry }))
      };
    });
  }

  window.ParalineEventHorizon = {
    getEventHorizonAudioMultiplier,
    getEventHorizonPalette,
    getEventHorizonLayout,
    getEventHorizonSnapshot,
    drawEventHorizon
  };
})();
