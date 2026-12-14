(() => {
  const { clamp01, hexToRgb } = window.ParalineShared;

  // ============================================================================
  // Liquid Chrome: a meniscus of dark liquid mercury along the screen edge.
  //
  // The surface is the sum of four slow harmonic waves (no noise, no spikes)
  // plus beat-launched swells that roll along it. Sampled every few px and
  // drawn as a quadratic spline through the sample midpoints. Back to front,
  // all vector, zero shadowBlur:
  //   1. reflection aura   a feathered gradient off the bezel, alpha 0.04-0.16
  //   2. mercury body      the meniscus filled with a vertical gradient: dark
  //                        obsidian mirror at the bezel into a brushed silver
  //                        tint below the crest
  //   3. iridescent sheen  a band along the upper shoulder stroked with a
  //                        multi-stop gradient of the palette hues (oil slick /
  //                        anodized titanium) that glides along the edge
  //   4. specular rim      soft bloom(s) and a crisp mirror-white rim on the
  //                        crest, thicker and brighter on the wave crests
  //
  // The crest stays within 35-105 px of the bezel (x resolution scale), and
  // never beyond 11% of the screen per edge, so the centre 78% stays clear.
  //
  // Audio (audioBands, or smoothedLevel for any missing band):
  //   level -> meniscus swell height and reflection presence
  //   bass  -> beat detector launches high-tension swells rolling out from the
  //            centre (or in from the corners, alternating)
  //   mids  -> glides the iridescent spectrum along the curve
  //   highs -> treble transients sharpen and brighten the specular rim
  //
  // Positions along horizontal edges use the global flow coordinate
  // u = (mirrored ? length - s : s) + panoramic.xOffset, so the surface is
  // continuous across a panoramic span and isMirrored is an exact flip.
  // ============================================================================

  const WHITE = [255, 255, 255];
  const OBSIDIAN = [8, 12, 20];

  const HEX_PALETTES = {
    iridescent: ["#f8fafc", "#67e8f9", "#c084fc", "#f9a8d4"],
    mercury: ["#ffffff", "#cbd5e1", "#64748b"],
    obsidianChrome: ["#94a3b8", "#3b82f6", "#e0f2fe"],
    roseTitanium: ["#fff1f2", "#fcd34d", "#fb7185"]
  };

  const EDGE_MODES = new Set(["bottom", "top", "both", "sides"]);
  const LOGICAL_SIDES = ["bottom", "top", "left", "right"];

  // Crest depth in px at 1080p.
  const CREST_QUIET = 30;
  const CREST_LOUD_EXTRA = 22;
  const MIN_REACH = 26;
  const MAX_REACH = 85;
  const MAX_FRACTION = 0.11;           // per edge: the centre 78% stays clear
  const THICKNESS_FACTORS = { thin: 0.75, medium: 1, thick: 1.3 };
  const MOTION_FACTORS = { calm: 0.55, balanced: 1, energetic: 1.6 };
  const GLOW_FACTORS = { soft: 0.75, medium: 1, strong: 1.35 };
  const SENSITIVITY_MULTIPLIERS = { low: 2.2, medium: 3.0, high: 4.2 };
  const REACT_FACTORS = { low: 0.75, medium: 1, high: 1.3 };

  // Harmonic surface waves: wavelength (px at 1080p), relative amplitude,
  // phase speed (rad/s at motion 1). Wavelengths avoid common display widths.
  const WAVES = [
    { length: 1180, amp: 0.12, speed: 0.18, phase: 0.0 },
    { length: 640, amp: 0.09, speed: -0.27, phase: 1.7 },
    { length: 395, amp: 0.06, speed: 0.41, phase: 3.1 },
    { length: 255, amp: 0.035, speed: -0.6, phase: 4.6 }
  ];

  const BUDGETS = {
    quality: {
      step: 7, sheenStops: 24, sheenPasses: [{ width: 1, alpha: 0.3 }, { width: 0.5, alpha: 1 }],
      blooms: [{ width: 7, alpha: 0.1 }, { width: 3.4, alpha: 0.2 }], rimBuckets: 3, bodyStops: 4
    },
    balanced: {
      step: 10, sheenStops: 14, sheenPasses: [{ width: 1, alpha: 0.3 }, { width: 0.5, alpha: 1 }],
      blooms: [{ width: 4.2, alpha: 0.16 }], rimBuckets: 3, bodyStops: 4
    },
    performance: {
      step: 16, sheenStops: 8, sheenPasses: [{ width: 0.75, alpha: 1 }],
      blooms: [{ width: 4, alpha: 0.16 }], rimBuckets: 2, bodyStops: 2
    }
  };

  // The body's strength is the Body Opacity setting (0 = clear .. 1 = solid
  // dark mirror); the ranges below are at Solid and scale linearly with it.
  const AURA_ALPHA = [0.03, 0.1];
  const DARK_ALPHA = [0.55, 0.78];
  const TINT_ALPHA = [0.22, 0.42];
  const BODY_FACTORS = { clear: 0, soft: 0.3, medium: 0.6, solid: 1 };
  const DEFAULT_BODY_OPACITY = 0.3;
  const SHEEN_ALPHA = [0.1, 0.3];
  const RIM_WIDTH = [0.9, 1.8];
  const RIM_ALPHA = [0.45, 0.92];
  const SHEEN_PERIOD = 900;            // px at 1080p per palette cycle
  const SHEEN_BAND = 0.2;             // shoulder band, fraction of the crest depth
  const SOFT_LIMIT = 0.85;             // crest compresses smoothly above this

  // Timing and audio response.
  const DEFAULT_FRAME_DELTA = 1 / 60;
  const MAX_FRAME_DELTA = 0.05;
  const MIN_FRAME_DELTA = 0.001;
  const PRESENCE_RATES = [1.4, 0.5];
  const BAND_RATES = { bass: [3.5, 1.2], mids: [2.5, 1.0], highs: [6, 2.5] };
  const TRACK_AVERAGE_RATE = 0.7;
  const TRACK_SPREAD_RATE = 0.5;
  const ENVELOPE_RATES = { bass: [9, 4.5], mids: [2.2, 1.1], highs: [14, 5], swell: [1.4, 0.7] };
  const BEAT_TRIGGER = 0.5;
  const BEAT_REARM = 0.25;
  const BEAT_COOLDOWN = 0.2;
  const MAX_SWELLS = 4;
  const SWELL_SPEED = 520;             // px/s at 1080p, motion 1
  const SWELL_WIDTH = 150;             // px at 1080p
  const SWELL_AMP = 0.34;              // of the mean crest
  const SWELL_DECAY = 1.1;
  const GLINT_TRIGGER = 0.35;
  const GLINT_REARM = 0.2;
  const GLINT_COOLDOWN = 0.08;
  const GLINT_DECAY = 7;

  // --- State ------------------------------------------------------------------

  let lastTime = null;
  let simTime = 0;
  let presence = 0;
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
  let glint = 0;
  let glintArmed = true;
  let lastGlintAt = -Infinity;
  let glints = 0;
  let waveTime = 0;
  let sheenPhase = 0;
  const swells = [];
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

  // --- Settings -------------------------------------------------------------

  function getLiquidChromeAudioMultiplier(settings = {}) {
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

  // Border Thickness slider (customThickness 1-20): 4 = medium.
  function getThicknessFactor(settings = {}) {
    if (settings.borderThickness === "custom") {
      const value = Number.isFinite(settings.customThickness) ? settings.customThickness : 4;
      return clamp(value / 4, 0.5, 1.6);
    }
    return THICKNESS_FACTORS[settings.borderThickness] || THICKNESS_FACTORS.medium;
  }

  function getMotionFactor(settings = {}) {
    if (settings.motionStyle === "custom") {
      const speed = Number.isFinite(settings.customSpeed) ? settings.customSpeed : 30;
      return clamp(speed / 30, 0.1, 3.4);
    }
    return MOTION_FACTORS[settings.motionStyle] || MOTION_FACTORS.balanced;
  }

  // Body Opacity slider (customBodyOpacity 1-100): 30 = soft.
  function getBodyOpacity(settings = {}) {
    if (settings.bodyOpacity === "custom") {
      const value = Number.isFinite(settings.customBodyOpacity) ? settings.customBodyOpacity : 30;
      return clamp(value / 100, 0.01, 1);
    }
    return Object.prototype.hasOwnProperty.call(BODY_FACTORS, settings.bodyOpacity) ? BODY_FACTORS[settings.bodyOpacity] : DEFAULT_BODY_OPACITY;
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

  function buildPalette(sheen) {
    const average = sheen.reduce((sum, c) => [sum[0] + c[0] / sheen.length, sum[1] + c[1] / sheen.length, sum[2] + c[2] / sheen.length], [0, 0, 0]).map(Math.round);
    return {
      sheen,
      tint: mix(mix(sheen[0], average, 0.35), WHITE, 0.25),
      aura: mix(average, sheen[0], 0.3),
      specular: mix(sheen[0], WHITE, 0.75)
    };
  }

  const PALETTES = Object.fromEntries(Object.entries(HEX_PALETTES).map(([key, colors]) => [key, buildPalette(colors.map(hexToRgb))]));

  // { sheen, tint, aura, specular }. Custom colours become the sheen stops
  // (invalid entries dropped; one colour gets a pearl partner); the dark
  // mirror body and white specular rim are kept. None valid -> iridescent.
  function getLiquidChromePalette(settings = {}) {
    if (settings.colorStyle !== "custom") {
      return PALETTES[settings.colorStyle] || PALETTES.iridescent;
    }
    const key = JSON.stringify(settings.customColors);
    if (key === paletteCacheKey) return paletteCacheValue;
    const valid = Array.isArray(settings.customColors)
      ? settings.customColors.map((value) => (typeof value === "string" ? hexToRgb(value) : null)).filter(Boolean)
      : [];
    let palette = PALETTES.iridescent;
    if (valid.length === 1) palette = buildPalette([mix(valid[0], WHITE, 0.6), valid[0]]);
    else if (valid.length > 1) palette = buildPalette(valid.slice(0, 4));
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
    const spanWidth = Number.isFinite(panoramic.spanWidth) && panoramic.spanWidth > width ? panoramic.spanWidth : width;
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
      edges.push({
        logical,
        screen,
        horizontal,
        width,
        height,
        scale,
        length: horizontal ? width : height,
        mirrored: horizontal && isMirrored,
        offset: horizontal ? xOffset : yOffset,
        span: horizontal ? spanWidth : height,
        extent: Math.min(MAX_REACH * scale, cross * MAX_FRACTION),
        lineScale: clamp(Math.sqrt(Math.min(width, height) / 1080), 0.85, 1.3)
      });
    }
    return edges;
  }

  // Screen point at along-edge position s and inward distance d.
  function edgePoint(edge, s, d) {
    if (edge.screen === "bottom") return [s, edge.height - d];
    if (edge.screen === "top") return [s, d];
    if (edge.screen === "left") return [d, s];
    return [edge.width - d, s];
  }

  function flowAt(edge, s) {
    return (edge.mirrored ? edge.length - s : s) + edge.offset;
  }

  // Mean crest depth for an edge at a breathing level.
  function meanCrest(edge, thickness, lift) {
    return Math.max(MIN_REACH * edge.scale, (CREST_QUIET + CREST_LOUD_EXTRA * lift) * thickness * edge.scale);
  }

  // The crest limit: below the extent minus the widest bloom.
  function crestLimit(edge, budget) {
    const bloom = Math.max(...budget.blooms.map((pass) => pass.width)) * edge.lineScale;
    return edge.extent - bloom / 2 - 1;
  }

  // Sum of all swells (each with its own envelope) at u, in px.
  function accumulate(edge, u, mean) {
    const width = SWELL_WIDTH * edge.scale;
    let total = 0;
    for (const swell of swells) {
      const env = swellEnvelope(swell);
      if (env < 0.005) continue;
      const travel = swell.speed * edge.scale * swell.age;
      const fronts = swell.fromCenter ? [edge.span / 2 - travel, edge.span / 2 + travel] : [travel, edge.span - travel];
      // The larger of the two fronts, so they never stack where they meet.
      let bump = 0;
      for (const front of fronts) {
        const z = (u - front) / width;
        if (Math.abs(z) < 3) bump = Math.max(bump, Math.exp(-z * z));
      }
      total += env * bump;
    }
    return total * SWELL_AMP * mean;
  }

  function swellEnvelope(swell) {
    return swell.strength * Math.exp(-SWELL_DECAY * swell.age) * smoothstep(0, 0.25, swell.age);
  }

  // Crest depth at along-edge position s: harmonics + swells, compressed
  // smoothly so it never passes the limit.
  function crestAt(edge, s, mean, limit) {
    const u = flowAt(edge, s);
    let wave = 1;
    for (const w of WAVES) wave += w.amp * Math.sin((u * Math.PI * 2) / (w.length * edge.scale) + w.phase + w.speed * waveTime);
    const raw = mean * wave + accumulate(edge, u, mean);
    const knee = limit * SOFT_LIMIT;
    if (raw <= knee) return raw;
    const room = limit - knee;
    return knee + room * (1 - Math.exp(-(raw - knee) / room));
  }

  // Symmetric samples along the edge (so mirroring is exact).
  function sampleEdge(edge, budget, mean, limit) {
    const n = Math.max(2, Math.ceil(edge.length / (budget.step * edge.scale)));
    const s = new Float64Array(n + 1);
    const d = new Float64Array(n + 1);
    let max = 0;
    let sum = 0;
    for (let i = 0; i <= n; i++) {
      s[i] = (edge.length * i) / n;
      d[i] = crestAt(edge, s[i], mean, limit);
      max = Math.max(max, d[i]);
      sum += d[i];
    }
    return { n, s, d, max, mean: sum / (n + 1) };
  }

  // Quadratic spline through the sample midpoints, at depth d * k - offset.
  function traceCrest(context, edge, samples, from, to, depthOf, move = true) {
    const point = (i) => edgePoint(edge, samples.s[i], depthOf(i));
    const [x0, y0] = point(from);
    if (move) context.moveTo(x0, y0);
    else context.lineTo(x0, y0);
    // Straight to the first midpoint, curves through the inner samples, and
    // straight from the last midpoint: symmetric, so mirroring is exact.
    const [x1, y1] = point(from + 1);
    context.lineTo((x0 + x1) / 2, (y0 + y1) / 2);
    for (let i = from + 1; i < to; i++) {
      const [x, y] = point(i);
      const [nx, ny] = point(i + 1);
      context.quadraticCurveTo(x, y, (x + nx) / 2, (y + ny) / 2);
    }
    const [xe, ye] = point(to);
    context.lineTo(xe, ye);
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
    return clamp01(0.85 * presence + 0.4 * (envelopes.swell - 0.5) * audible);
  }

  function updateAudio(delta, smoothedLevel, audioBands, motion, react) {
    const level = clamp01(Number.isFinite(smoothedLevel) ? smoothedLevel : 0);
    const bass = resolveBand(audioBands, "bass", level);
    const mids = resolveBand(audioBands, "mids", level);
    const highs = resolveBand(audioBands, "highs", level);
    simTime += delta;

    presence = follow(presence, smoothstep(0.03, 0.6, level), PRESENCE_RATES, delta);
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

    // Kicks send swells rolling along the surface, alternating centre/corners.
    if (relBass < BEAT_REARM) beatArmed = true;
    if (beatArmed && audible > 0.5 && relBass * react > BEAT_TRIGGER && simTime - lastBeatAt >= BEAT_COOLDOWN) {
      beatArmed = false;
      lastBeatAt = simTime;
      beats += 1;
      if (swells.length >= MAX_SWELLS) swells.shift();
      swells.push({
        age: 0,
        fromCenter: beats % 2 === 1,
        speed: SWELL_SPEED * Math.sqrt(clamp(motion, 0.3, 3)),
        strength: clamp01(0.6 + 0.4 * (relBass * react - BEAT_TRIGGER))
      });
    }
    for (const swell of swells) swell.age += delta;
    while (swells.length && swellEnvelope(swells[0]) < 0.004 && swells[0].age > 0.5) swells.shift();

    // Treble transients glint the specular rim.
    glint *= Math.exp(-GLINT_DECAY * delta);
    if (glint < 1e-4) glint = 0;
    if (envelopes.highs < GLINT_REARM) glintArmed = true;
    if (glintArmed && envelopes.highs > GLINT_TRIGGER && simTime - lastGlintAt >= GLINT_COOLDOWN) {
      glintArmed = false;
      lastGlintAt = simTime;
      glints += 1;
      glint = Math.max(glint, 0.55 + 0.45 * envelopes.highs);
    }

    waveTime += delta * motion * (0.55 + 0.5 * presence);
    sheenPhase += delta * motion * (0.03 + 0.22 * envelopes.mids);
  }

  // --- Drawing --------------------------------------------------------------

  // Iridescent sheen colour at a palette position (cyclic, smooth).
  function sheenColor(sheen, t) {
    const n = sheen.length;
    const x = ((t % 1) + 1) % 1 * n;
    const i = Math.floor(x);
    const f = x - i;
    const e = f * f * (3 - 2 * f);
    return mix(sheen[i % n], sheen[(i + 1) % n], e);
  }

  // 1. Reflection aura: a feathered gradient off the bezel.
  function drawAura(context, edge, samples, frame) {
    const reach = Math.min(edge.extent, samples.max * 1.3);
    const [x0, y0] = edgePoint(edge, 0, 0);
    const [x1, y1] = edgePoint(edge, 0, reach);
    const gradient = context.createLinearGradient(x0, y0, x1, y1);
    gradient.addColorStop(0, rgba(frame.palette.aura, 1));
    gradient.addColorStop(0.45, rgba(frame.palette.aura, 0.45));
    gradient.addColorStop(1, rgba(frame.palette.aura, 0));
    context.fillStyle = gradient;
    context.globalAlpha = frame.auraAlpha;
    context.beginPath();
    const [ax, ay] = edgePoint(edge, 0, 0);
    const [bx, by] = edgePoint(edge, edge.length, reach);
    context.rect(Math.min(ax, bx), Math.min(ay, by), Math.abs(bx - ax), Math.abs(by - ay));
    context.fill();
  }

  // 2. The mercury body: dark mirror at the bezel into a silver tint.
  function drawBody(context, edge, samples, frame) {
    if (frame.bodyOpacity <= 0) return;
    const [x0, y0] = edgePoint(edge, 0, 0);
    const [x1, y1] = edgePoint(edge, 0, samples.max);
    const gradient = context.createLinearGradient(x0, y0, x1, y1);
    // Dark mirror at the bezel into a silver tint at the crest, all scaled by
    // the Body Opacity setting.
    const k = frame.bodyOpacity;
    gradient.addColorStop(0, rgba(OBSIDIAN, frame.darkAlpha * k));
    if (frame.budget.bodyStops > 2) {
      gradient.addColorStop(0.5, rgba(mix(OBSIDIAN, frame.palette.tint, 0.18), frame.darkAlpha * 0.92 * k));
      gradient.addColorStop(0.82, rgba(frame.palette.tint, frame.tintAlpha * 0.8 * k));
    }
    gradient.addColorStop(1, rgba(frame.palette.tint, frame.tintAlpha * k));
    context.fillStyle = gradient;
    context.globalAlpha = 1;
    context.beginPath();
    const [sx, sy] = edgePoint(edge, 0, 0);
    context.moveTo(sx, sy);
    traceCrest(context, edge, samples, 0, samples.n, (i) => samples.d[i], false);
    const [ex, ey] = edgePoint(edge, edge.length, 0);
    context.lineTo(ex, ey);
    context.closePath();
    context.fill();
  }

  // 3. Iridescent sheen along the upper shoulder, gliding with the mids.
  function drawSheen(context, edge, samples, frame) {
    const [x0, y0] = edgePoint(edge, 0, 0);
    const [x1, y1] = edgePoint(edge, edge.length, 0);
    const gradient = context.createLinearGradient(x0, y0, x1, y1);
    const stops = frame.budget.sheenStops;
    const period = SHEEN_PERIOD * edge.scale;
    for (let k = 0; k < stops; k++) {
      const t = k / (stops - 1);
      const s = edge.length * t;
      const u = flowAt(edge, s);
      gradient.addColorStop(t, rgba(sheenColor(frame.palette.sheen, u / period + sheenPhase), 1));
    }
    context.strokeStyle = gradient;
    for (const pass of frame.budget.sheenPasses) {
      // A band hugging the crest: centred half its width below it.
      const band = (i) => samples.d[i] * SHEEN_BAND * pass.width;
      context.lineWidth = Math.max(1, samples.mean * SHEEN_BAND * pass.width);
      context.globalAlpha = clamp(frame.sheenAlpha * pass.alpha, pass.alpha < 1 ? 0.05 : SHEEN_ALPHA[0], SHEEN_ALPHA[1]);
      context.beginPath();
      traceCrest(context, edge, samples, 0, samples.n, (i) => samples.d[i] - band(i) / 2 - 0.5);
      context.stroke();
    }
  }

  // 4. Specular rim: bloom(s), then the mirror-white core, thicker and
  //    brighter where the crest rises above the mean.
  function drawSpecular(context, edge, samples, frame) {
    const [x0, y0] = edgePoint(edge, 0, 0);
    const [x1, y1] = edgePoint(edge, edge.length, 0);
    const gradient = context.createLinearGradient(x0, y0, x1, y1);
    const crestness = (i) => smoothstep(0.82, 1.18, samples.d[i] / samples.mean);
    const stopEvery = Math.max(1, Math.ceil(samples.n / 32));
    for (let i = 0; i <= samples.n; i += stopEvery) {
      gradient.addColorStop(i / samples.n, rgba(frame.palette.specular, 0.5 + 0.5 * crestness(i)));
    }
    if (samples.n % stopEvery !== 0) gradient.addColorStop(1, rgba(frame.palette.specular, 0.5 + 0.5 * crestness(samples.n)));
    context.strokeStyle = gradient;
    const crest = (i) => samples.d[i];
    frame.budget.blooms.forEach((pass) => {
      context.lineWidth = pass.width * edge.lineScale * (1 - 0.3 * glint);
      context.globalAlpha = clamp(pass.alpha * frame.glow * (0.8 + 0.4 * frame.lift + 0.5 * glint), 0.04, 0.3);
      context.beginPath();
      traceCrest(context, edge, samples, 0, samples.n, crest);
      context.stroke();
    });
    // Core: one stroke per width bucket over runs of similar crestness.
    const buckets = frame.budget.rimBuckets;
    // Per segment (i, i + 1), from its brighter end: symmetric under mirroring.
    const bucketOf = (i) => Math.min(buckets - 1, Math.floor(Math.max(crestness(i), crestness(i + 1)) * buckets));
    for (let b = 0; b < buckets; b++) {
      const t = buckets === 1 ? 1 : b / (buckets - 1);
      context.lineWidth = clamp((0.9 + 0.6 * t + 0.3 * glint) * edge.lineScale, RIM_WIDTH[0], RIM_WIDTH[1]);
      context.globalAlpha = clamp((0.5 + 0.22 * t + 0.12 * frame.lift + 0.25 * glint) * Math.pow(frame.glow, 0.3), RIM_ALPHA[0], RIM_ALPHA[1]);
      context.beginPath();
      let drawn = false;
      let i = 0;
      while (i < samples.n) {
        if (bucketOf(i) !== b) {
          i++;
          continue;
        }
        let j = i;
        while (j < samples.n && bucketOf(j) === b) j++;
        traceCrest(context, edge, samples, i, j, crest);
        drawn = true;
        i = j;
      }
      if (drawn) context.stroke();
    }
  }

  function drawLiquidChrome(options) {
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
    if (delta > 0) updateAudio(delta, smoothedLevel, audioBands, motion, react);

    const edges = resolveEdges(settings, width, height);
    if (edges.length === 0) return;

    const glow = getGlowFactor(settings);
    const thickness = getThicknessFactor(settings);
    const lift = getLift();
    const frame = {
      budget,
      palette: getLiquidChromePalette(settings),
      glow,
      lift,
      auraAlpha: clamp((0.035 + 0.04 * lift + 0.02 * envelopes.bass) * Math.pow(glow, 0.8), AURA_ALPHA[0], AURA_ALPHA[1]),
      bodyOpacity: getBodyOpacity(settings),
      darkAlpha: clamp(0.6 + 0.12 * lift, DARK_ALPHA[0], DARK_ALPHA[1]),
      tintAlpha: clamp((0.24 + 0.12 * lift + 0.05 * envelopes.bass) * Math.pow(glow, 0.4), TINT_ALPHA[0], TINT_ALPHA[1]),
      sheenAlpha: clamp((0.14 + 0.1 * lift + 0.05 * envelopes.mids) * Math.pow(glow, 0.6), SHEEN_ALPHA[0], SHEEN_ALPHA[1])
    };
    const shapes = edges.map((edge) => {
      const limit = crestLimit(edge, budget);
      return sampleEdge(edge, budget, Math.min(meanCrest(edge, thickness, lift), limit * 0.8), limit);
    });

    context.save();
    context.shadowBlur = 0;
    context.shadowColor = "transparent";
    context.globalCompositeOperation = "source-over";
    context.lineCap = "round";
    context.lineJoin = "round";
    edges.forEach((edge, i) => drawAura(context, edge, shapes[i], frame));
    edges.forEach((edge, i) => drawBody(context, edge, shapes[i], frame));
    edges.forEach((edge, i) => drawSheen(context, edge, shapes[i], frame));
    edges.forEach((edge, i) => drawSpecular(context, edge, shapes[i], frame));
    context.globalAlpha = 1;
    context.shadowBlur = 0;
    context.restore();
  }

  // --- Read-only diagnostics (tests) ----------------------------------------

  function getLiquidChromeSnapshot() {
    return {
      presence,
      bass: bands.bass,
      mids: bands.mids,
      highs: bands.highs,
      envelopes: { ...envelopes },
      lift: getLift(),
      beats,
      glints,
      glint,
      waveTime,
      sheenPhase,
      simTime,
      swells: swells.map((swell) => ({ age: swell.age, fromCenter: swell.fromCenter, strength: swell.strength, envelope: swellEnvelope(swell) }))
    };
  }

  // Edges and their crest profile for a configuration at the current state
  // (or a given breathing level).
  function getLiquidChromeLayout(settings = {}, width = 1920, height = 1080, performanceMode = "balanced", lift = getLift()) {
    const budget = BUDGETS[performanceMode] || BUDGETS.balanced;
    const thickness = getThicknessFactor(settings);
    return resolveEdges(settings, width, height).map((edge) => {
      const limit = crestLimit(edge, budget);
      const mean = Math.min(meanCrest(edge, thickness, lift), limit * 0.8);
      const samples = sampleEdge(edge, budget, mean, limit);
      return {
        screen: edge.screen,
        logical: edge.logical,
        length: edge.length,
        extent: edge.extent,
        limit,
        meanCrest: mean,
        offset: edge.offset,
        span: edge.span,
        samples: samples.n + 1,
        crest: Array.from(samples.d),
        positions: Array.from(samples.s)
      };
    });
  }

  window.ParalineLiquidChrome = {
    getLiquidChromeAudioMultiplier,
    getLiquidChromePalette,
    getLiquidChromeBodyOpacity: getBodyOpacity,
    getLiquidChromeLayout,
    getLiquidChromeSnapshot,
    drawLiquidChrome
  };
})();
