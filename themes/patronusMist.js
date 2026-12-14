(() => {
  const { clamp01, hexToRgb } = window.ParalineShared;

  // ============================================================================
  // Patronus Mist: luminous silver-blue vapor drifting along the screen edges.
  //
  // Pure ambient light, vapor and stardust. No shapes, no hard lines, and the
  // center of the screen always stays clear: mist rises 60-145 px from the
  // active edge(s) (capped at 15% of the screen per edge, 12% when opposite
  // edges are both active, so the central 76% is always untouched) and
  // feathers to zero opacity.
  //
  // Passes (all vector, zero shadowBlur), back to front:
  //   1. edge vapor wash      soft linear gradient hugging the edge
  //   2. mist clouds          drifting radial puffs, silver core to transparent
  //   3. pearlescent currents 2-3 undulating ribbons (wide low-alpha strokes)
  //                           topped by whisper-soft inner wisps
  //   4. silver stardust      tiny soft motes drifting inward with the current
  //
  // Audio (audioBands, or smoothedLevel for any missing band):
  //   overall level -> mist depth, veil fullness and dust density breathe in
  //   bass beats    -> a slow pearlescent shield bloom through glow and wisps
  //   mids          -> curl / billow drift speed
  //   highs         -> treble transients ignite stardust inside the currents
  // ============================================================================

  const SILVER_WHITE = [248, 251, 255];
  const WHITE = [255, 255, 255];

  // Each palette is [core, mist, deep].
  const HEX_PALETTES = {
    silver: ["#f8fbff", "#bae6fd", "#60a5fa"],
    iceBlue: ["#ecfeff", "#67e8f9", "#3b82f6"],
    moonlight: ["#fefce8", "#e2e8f0", "#93c5fd"],
    twilight: ["#f5f3ff", "#c4b5fd", "#6366f1"]
  };
  const PALETTES = Object.fromEntries(
    Object.entries(HEX_PALETTES).map(([key, colors]) => [key, colors.map(hexToRgb)])
  );
  // Custom colors are lifted toward silver-white (core most, deep least) so
  // even saturated picks stay ethereal.
  const CUSTOM_LIFT = [0.45, 0.25, 0.1];

  const EDGE_MODES = new Set(["bottom", "top", "both", "sides"]);
  const LOGICAL_SIDES = ["bottom", "top", "left", "right"];
  const EDGE_INDEX = { bottom: 0, top: 1, left: 2, right: 3 };
  const EDGE_SEEDS = { bottom: 0.0, top: 2.1, left: 4.3, right: 5.7 };

  // Mist depth in px at 1080p (scaled gently with resolution).
  const DEPTH_QUIET = 60;
  const DEPTH_LOUD_EXTRA = 75;
  const DEPTH_BLOOM_EXTRA = 10;      // 60 + 75 + 10 = 145 px max
  // Depth cap as a fraction of the screen's cross dimension: one edge on an
  // axis, or both opposite edges (which still leaves the central 76% clear).
  const MAX_DEPTH_FRACTION_SINGLE = 0.15;
  const MAX_DEPTH_FRACTION_PAIRED = 0.12;

  // Opacity ranges (absolute globalAlpha per pass).
  const WASH_ALPHA = [0.03, 0.09];
  const PUFF_ALPHA = [0.025, 0.09];
  const WISP_ALPHA = [0.12, 0.28];
  const WISP_WIDTH = [1.5, 3];
  const MOTE_ALPHA = [0.15, 0.55];
  const MOTE_RADIUS = [0.8, 2.2];
  const MOTE_HALO_ALPHA = 0.3;       // halo alpha relative to its mote

  // Ribbon passes per mode: widest first. Widths in px at 1080p.
  const BUDGETS = {
    quality: {
      ribbons: 3,
      passes: [
        { width: [26, 36], alpha: [0.04, 0.09] },
        { width: [18, 24], alpha: [0.05, 0.12] },
        { width: [14, 17], alpha: [0.06, 0.16] }
      ],
      puffSpacing: 1,
      step: 12,
      motes: 72,
      halos: "bright"
    },
    balanced: {
      ribbons: 3,
      passes: [
        { width: [24, 34], alpha: [0.045, 0.11] },
        { width: [14, 18], alpha: [0.06, 0.16] }
      ],
      puffSpacing: 1.3,
      step: 16,
      motes: 48,
      halos: "ignited"
    },
    performance: {
      ribbons: 2,
      passes: [
        { width: [18, 28], alpha: [0.06, 0.16] }
      ],
      puffSpacing: 1.9,
      step: 24,
      motes: 28,
      halos: "none"
    }
  };

  const TAU = Math.PI * 2;
  // Ribbon centerlines as a fraction of the mist depth: base + amp * wave.
  const RIBBONS = [
    // Wavelengths (px at 1080p) avoid near-multiples of common display widths,
    // so neighbouring displays on a panoramic span never look like copies.
    { base: 0.36, amp: 0.17, k1: TAU / 1030, k2: TAU / 455, w1: 0.55, w2: 0.32, p1: 0.0, p2: 1.3, tone: 0.3, strength: 1 },
    { base: 0.27, amp: 0.15, k1: TAU / 1260, k2: TAU / 560, w1: 0.42, w2: 0.27, p1: 2.4, p2: 4.1, tone: 0.6, strength: 0.85 },
    { base: 0.45, amp: 0.13, k1: TAU / 790, k2: TAU / 410, w1: 0.7, w2: 0.38, p1: 4.7, p2: 0.6, tone: 0.45, strength: 0.72 }
  ];

  const PUFF_SPACING = 170;          // px at 1080p, medium density
  const DENSITY_FACTORS = { low: 0.7, medium: 1, high: 1.35 };
  const MOTION_FACTORS = { calm: 0.55, balanced: 1, energetic: 1.6 };
  const GLOW_FACTORS = { soft: 0.7, medium: 1, strong: 1.35 };

  // Timing and audio response.
  const DEFAULT_FRAME_DELTA = 1 / 60;
  const MAX_FRAME_DELTA = 0.05;
  const MIN_FRAME_DELTA = 0.001;
  const BREATH_ATTACK_RATE = 1.6;
  const BREATH_RELEASE_RATE = 0.5;
  const BAND_ATTACK_RATE = 18;
  const BAND_RELEASE_RATE = 6;
  const PHASE_RATE = 0.45;           // ribbon wave phase (rad/s at flow 1)
  const DRIFT_SPEED = 16;            // cloud drift along the edge (px/s at flow 1)

  // Bass beat detection (same approach as the other v3.0 themes).
  const BASS_AVERAGE_RATE = 1.4;
  const BEAT_THRESHOLD_SCALE = 1.22;
  const BEAT_THRESHOLD_OFFSET = 0.035;
  const BEAT_MIN_RISE_RATE = 0.9;
  const BEAT_COOLDOWN = 0.18;
  const BLOOM_ATTACK_RATE = 9;       // calm swell...
  const BLOOM_RELEASE_RATE = 2.4;    // ...and a long luminous exhale
  const BLOOM_TARGET_DECAY = 1.6;

  // Treble transient sparkle.
  const HIGHS_AVERAGE_RATE = 3;
  const SPARKLE_MIN_ONSET = 0.02;
  const SPARKLE_MIN_RISE_RATE = 0.6;
  const SPARKLE_COOLDOWN = 0.07;
  const SPARKLE_DECAY_RATE = 9;

  const MAX_MOTES = 160;
  const MOTE_SEED = 0x9a7c3e15;

  let lastTime = null;
  let simTime = 0;
  let breath = 0;
  const bandLevels = { bass: 0, mids: 0, highs: 0 };
  let flow = 1;
  let phase = 0;
  let drift = 0;
  let bassAverage = null;
  let lastBass = 0;
  let lastBeatAt = -Infinity;
  let bloomTarget = 0;
  let bloom = 0;
  let highsAverage = null;
  let lastHighs = 0;
  let lastSparkleAt = -Infinity;
  let sparkle = 0;
  let pendingIgnite = 0;
  let spawnAccumulator = 0;
  let rngState = MOTE_SEED;
  const motes = Array.from({ length: MAX_MOTES }, () => ({
    active: false, side: "bottom", p: 0, d: 0, vd: 0, vp: 0, age: 0, life: 1, radius: 1, ignite: 0, fadeIn: 0.18
  }));

  let paletteCacheKey = null;
  let paletteCacheValue = null;
  let ribbonBuffer = new Float64Array(0);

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

  function rgb(color) {
    return `rgb(${color[0]}, ${color[1]}, ${color[2]})`;
  }

  function rgba(color, alpha) {
    return `rgba(${color[0]}, ${color[1]}, ${color[2]}, ${alpha})`;
  }

  // Deterministic PRNG (mulberry32) for the stardust.
  function random() {
    rngState = (rngState + 0x6d2b79f5) | 0;
    let t = rngState;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  // Stateless integer hash -> [0, 1) for cloud puff identities.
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

  function getPatronusMistAudioMultiplier(settings = {}) {
    if (settings.sensitivity === "custom" && Number.isFinite(settings.customSensitivity)) {
      return 3.0 * clamp(settings.customSensitivity / 30, 0.05, 3.4);
    }
    if (settings.sensitivity === "low") return 2.2;
    if (settings.sensitivity === "high") return 4.2;
    return 3.0;
  }

  // Density Gap slider (customGap 2-30): higher gap = sparser mist; 7 = medium.
  function getDensityFactor(settings = {}) {
    if (settings.density === "custom") {
      const gap = Number.isFinite(settings.customGap) ? clamp(settings.customGap, 2, 30) : 7;
      return clamp(Math.pow(7 / gap, 0.6), 0.4, 2.2);
    }
    return DENSITY_FACTORS[settings.density] || DENSITY_FACTORS.medium;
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

  // [core, mist, deep]. Custom: invalid entries are dropped; one valid color
  // fills all stops, two get a blended middle; none -> silver. Custom colors are
  // then lifted toward silver-white.
  function getPatronusPalette(settings = {}) {
    if (settings.colorStyle !== "custom") {
      return PALETTES[settings.colorStyle] || PALETTES.silver;
    }
    const key = JSON.stringify(settings.customColors);
    if (key === paletteCacheKey) {
      return paletteCacheValue;
    }
    const valid = Array.isArray(settings.customColors)
      ? settings.customColors.map((value) => (typeof value === "string" ? hexToRgb(value) : null)).filter(Boolean)
      : [];
    let palette = PALETTES.silver;
    if (valid.length > 0) {
      let stops = valid.slice(0, 3);
      if (valid.length === 1) stops = [valid[0], valid[0], valid[0]];
      if (valid.length === 2) stops = [valid[0], mix(valid[0], valid[1], 0.5), valid[1]];
      palette = stops.map((color, index) => mix(color, SILVER_WHITE, CUSTOM_LIFT[index]));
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

  // Active edges in logical order. Top/bottom: a suppressed seam is skipped.
  // Sides: a single suppressed side seam is skipped, but a center display of
  // three (both sides suppressed) keeps both, like Side Bars / Side Braids.
  function resolveEdges(settings, width, height, scale) {
    const mode = EDGE_MODES.has(settings.edgeMode) ? settings.edgeMode : "bottom";
    const suppressed = settings.suppressedEdges || {};
    const isMirrored = Boolean(settings.isMirrored);
    const panoramic = settings.panoramic || {};
    const xOffset = Number.isFinite(panoramic.xOffset)
      ? panoramic.xOffset
      : (Number.isFinite(settings.xOffset) ? settings.xOffset : 0);
    const yOffset = Number.isFinite(panoramic.yOffset) ? panoramic.yOffset : 0;
    const bothSidesSuppressed = Boolean(suppressed.left && suppressed.right);

    const active = [];
    for (const logical of LOGICAL_SIDES) {
      const screen = mirrorSide(logical, isMirrored);
      let wanted;
      if (screen === "bottom") wanted = mode === "bottom" || mode === "both";
      else if (screen === "top") wanted = mode === "top" || mode === "both";
      else wanted = mode === "sides";
      if (!wanted) continue;
      if (screen === "top" || screen === "bottom") {
        if (suppressed[screen]) continue;
      } else if (suppressed[screen] && !bothSidesSuppressed) {
        continue;
      }
      active.push({ logical, screen });
    }

    const edges = [];
    for (const { logical, screen } of active) {
      const horizontal = screen === "top" || screen === "bottom";
      const cross = horizontal ? height : width;
      const opposite = active.some((other) => other.screen !== screen &&
        ((other.screen === "top" || other.screen === "bottom") === horizontal));
      const depth = Math.min(
        (DEPTH_QUIET + DEPTH_LOUD_EXTRA * breath + DEPTH_BLOOM_EXTRA * bloom) * scale,
        cross * (opposite ? MAX_DEPTH_FRACTION_PAIRED : MAX_DEPTH_FRACTION_SINGLE)
      );
      edges.push({
        logical,
        screen,
        index: EDGE_INDEX[logical],
        seed: EDGE_SEEDS[logical],
        horizontal,
        length: horizontal ? width : height,
        mirrored: horizontal && isMirrored,
        offset: horizontal ? xOffset : yOffset,
        depth,
        width,
        height
      });
    }
    return edges;
  }

  // Coordinates along an edge:
  //   s = screen position (x for top/bottom, y for sides)
  //   p = flow position on this display (s, or length - s when mirrored)
  //   u = global flow position across a panoramic span (p + offset)
  // Matches shared.js: sampleX = isMirrored ? width - x + xOffset : x + xOffset.
  function flowToLocal(edge, p) {
    return edge.mirrored ? edge.length - p : p;
  }

  function toLocal(edge, u) {
    return flowToLocal(edge, u - edge.offset);
  }

  // Screen point at along-edge position s and inward distance d.
  function edgePoint(edge, s, d) {
    if (edge.screen === "bottom") return [s, edge.height - d];
    if (edge.screen === "top") return [s, d];
    if (edge.screen === "left") return [d, s];
    return [edge.width - d, s];
  }

  // Screen rect covering along-edge [s0, s1] and inward [0, dMax].
  function edgeRect(context, edge, s0, s1, dMax) {
    const [ax, ay] = edgePoint(edge, s0, 0);
    const [bx, by] = edgePoint(edge, s1, dMax);
    context.rect(Math.min(ax, bx), Math.min(ay, by), Math.abs(bx - ax), Math.abs(by - ay));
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
  function resolveBands(audioBands, level) {
    const pickBand = (key) => {
      const value = audioBands ? audioBands[key] : undefined;
      return typeof value === "number" && Number.isFinite(value) ? clamp01(value) : level;
    };
    return { bass: pickBand("bass"), mids: pickBand("mids"), highs: pickBand("highs") };
  }

  function updateAudio(delta, smoothedLevel, audioBands, motion) {
    const level = clamp01(Number.isFinite(smoothedLevel) ? smoothedLevel : 0);
    const bands = resolveBands(audioBands, level);
    simTime += delta;

    // The mist breathes inward with the music and settles back calmly.
    const target = smoothstep(0.03, 0.55, level);
    const breathRate = target > breath ? BREATH_ATTACK_RATE : BREATH_RELEASE_RATE;
    breath += (target - breath) * (1 - Math.exp(-breathRate * delta));

    for (const key of ["bass", "mids", "highs"]) {
      const rate = bands[key] > bandLevels[key] ? BAND_ATTACK_RATE : BAND_RELEASE_RATE;
      bandLevels[key] += (bands[key] - bandLevels[key]) * (1 - Math.exp(-rate * delta));
    }

    // Mids drive the curl and drift of the vapor.
    flow = motion * (0.55 + 1.1 * bandLevels.mids);
    phase += delta * flow * PHASE_RATE;
    drift += delta * flow * DRIFT_SPEED;

    // Bass: a soft shield bloom that swells and exhales, never a strobe.
    if (bassAverage === null) {
      bassAverage = bands.bass;
      lastBass = bands.bass;
    }
    bloomTarget *= Math.exp(-BLOOM_TARGET_DECAY * delta);
    const bassRise = (bands.bass - lastBass) / delta;
    const bassThreshold = bassAverage * BEAT_THRESHOLD_SCALE + BEAT_THRESHOLD_OFFSET;
    if (bands.bass > bassThreshold && bassRise > BEAT_MIN_RISE_RATE && simTime - lastBeatAt >= BEAT_COOLDOWN) {
      lastBeatAt = simTime;
      const onset = Math.max(0, bands.bass - bassAverage);
      bloomTarget = Math.max(bloomTarget, clamp01(0.5 + (onset / (0.25 + bassAverage * 0.75)) * 0.35 + bands.bass * 0.2));
    }
    const bloomRate = bloomTarget > bloom ? BLOOM_ATTACK_RATE : BLOOM_RELEASE_RATE;
    bloom += (bloomTarget - bloom) * (1 - Math.exp(-bloomRate * delta));
    if (bloom < 1e-4 && bloomTarget < 1e-4) {
      bloom = 0;
      bloomTarget = 0;
    }
    bassAverage += (bands.bass - bassAverage) * (1 - Math.exp(-BASS_AVERAGE_RATE * delta));
    lastBass = bands.bass;

    // Highs: treble transients ignite stardust.
    if (highsAverage === null) {
      highsAverage = bands.highs;
      lastHighs = bands.highs;
    }
    sparkle *= Math.exp(-SPARKLE_DECAY_RATE * delta);
    if (sparkle < 1e-4) sparkle = 0;
    const highsOnset = bands.highs - highsAverage;
    const highsRise = (bands.highs - lastHighs) / delta;
    if (
      highsOnset > Math.max(SPARKLE_MIN_ONSET, highsAverage * 0.25) &&
      highsRise > SPARKLE_MIN_RISE_RATE &&
      simTime - lastSparkleAt >= SPARKLE_COOLDOWN
    ) {
      lastSparkleAt = simTime;
      const strength = clamp01(0.55 + highsOnset * 3);
      sparkle = Math.max(sparkle, strength);
      pendingIgnite += 5 + 9 * strength;
    }
    highsAverage += (bands.highs - highsAverage) * (1 - Math.exp(-HIGHS_AVERAGE_RATE * delta));
    lastHighs = bands.highs;
  }

  function ribbonCenter(edge, index, u, frame) {
    const ribbon = RIBBONS[index];
    const k1 = ribbon.k1 / frame.scale;
    const k2 = ribbon.k2 / frame.scale;
    const wave =
      0.62 * Math.sin(u * k1 - phase * ribbon.w1 + ribbon.p1 + edge.seed) +
      0.38 * Math.sin(u * k2 + phase * ribbon.w2 + ribbon.p2 + edge.seed * 1.7);
    const amp = ribbon.amp * (0.85 + 0.35 * bandLevels.mids);
    const d = edge.depth * (ribbon.base + amp * wave);
    return clamp(d, frame.halfWidth * 0.35, edge.depth - frame.halfWidth);
  }

  function spawnMote(edges, frame, ignited) {
    const mote = motes.find((item) => !item.active);
    if (!mote || edges.length === 0) return;
    const edge = edges[Math.min(edges.length - 1, Math.floor(random() * edges.length))];
    mote.active = true;
    mote.side = edge.logical;
    mote.p = random() * edge.length;
    mote.radius = lerp(MOTE_RADIUS, random()) * frame.scale;
    mote.vd = (5 + 9 * random()) * frame.scale;
    mote.vp = (random() - 0.5) * 12 * frame.scale;
    mote.age = 0;
    mote.life = ignited ? 2.4 + 2.2 * random() : 3.5 + 3.5 * random();
    mote.ignite = ignited ? 0.75 + 0.25 * random() : 0;
    mote.fadeIn = ignited ? 0.05 : 0.18; // ignited dust flares in quickly
    if (ignited) {
      // Ignite inside a mist current.
      const ribbon = Math.min(frame.budget.ribbons - 1, Math.floor(random() * frame.budget.ribbons));
      const u = mote.p + edge.offset;
      mote.d = ribbonCenter(edge, ribbon, u, frame);
    } else {
      mote.d = edge.depth * (0.06 + 0.4 * random());
    }
  }

  function updateMotes(delta, edges, frame) {
    const byLogical = {};
    for (const edge of edges) byLogical[edge.logical] = edge;
    const limit = Math.min(MAX_MOTES, Math.round(frame.budget.motes * clamp(frame.density, 0.5, 2)));

    let activeCount = 0;
    for (const mote of motes) {
      if (!mote.active) continue;
      const edge = byLogical[mote.side];
      mote.age += delta;
      if (!edge || mote.age >= mote.life) {
        mote.active = false;
        continue;
      }
      const lift = 0.7 + 0.6 * bandLevels.mids;
      mote.d += mote.vd * delta * lift;
      mote.p += (DRIFT_SPEED * flow * 0.9 * frame.scale + mote.vp) * delta;
      mote.ignite *= Math.exp(-0.6 * delta);
      if (mote.d + mote.radius * 2 >= edge.depth * 0.97 || mote.p < -12 || mote.p > edge.length + 12) {
        mote.active = false;
        continue;
      }
      activeCount += 1;
    }

    // Ambient dust follows the music's fullness and treble.
    const rate = (frame.budget.motes * frame.density / 5.5) * (0.35 + 0.65 * breath) * (0.6 + 1.2 * bandLevels.highs);
    spawnAccumulator = Math.min(spawnAccumulator + rate * delta, 8);
    while (spawnAccumulator >= 1) {
      spawnAccumulator -= 1;
      if (activeCount < limit) {
        spawnMote(edges, frame, false);
        activeCount += 1;
      }
    }

    // Treble transients: a gentle burst of bright motes.
    let burst = Math.round(pendingIgnite * clamp(frame.density, 0.5, 1.6));
    pendingIgnite = 0;
    const burstLimit = Math.min(MAX_MOTES, limit * 2);
    while (burst > 0) {
      burst -= 1;
      if (activeCount >= burstLimit) break;
      spawnMote(edges, frame, true);
      activeCount += 1;
    }
  }

  // --- Drawing --------------------------------------------------------------

  function drawWash(context, frame) {
    const [core, mist, deep] = frame.palette;
    const nearColor = mix(mist, deep, 0.45);
    for (const edge of frame.edges) {
      const [x0, y0] = edgePoint(edge, 0, 0);
      const [x1, y1] = edgePoint(edge, 0, edge.depth);
      const gradient = context.createLinearGradient(x0, y0, x1, y1);
      gradient.addColorStop(0, rgba(nearColor, 1));
      gradient.addColorStop(0.4, rgba(mix(mist, core, 0.2), 0.5));
      gradient.addColorStop(1, rgba(mist, 0));
      context.globalAlpha = frame.washAlpha;
      context.fillStyle = gradient;
      context.beginPath();
      edgeRect(context, edge, 0, edge.length, edge.depth);
      context.fill();
    }
  }

  function drawPuffs(context, frame) {
    const [core, mist] = frame.palette;
    const spacing = (PUFF_SPACING * frame.scale * frame.budget.puffSpacing) / frame.density;
    const shift = drift * frame.scale;
    for (const edge of frame.edges) {
      const reach = edge.depth * 1.2;
      const uStart = edge.offset - reach;
      const uEnd = uStart + edge.length + reach * 2;
      const first = Math.ceil((uStart - shift) / spacing);
      const last = Math.floor((uEnd - shift) / spacing);
      for (let j = first; j <= last; j++) {
        const id = (j * 4 + edge.index) * 4;
        const h0 = hash01(id);
        const h1 = hash01(id + 1);
        const h2 = hash01(id + 2);
        const h3 = hash01(id + 3);
        const billow = Math.sin(phase * (0.6 + 0.5 * h0) + h1 * TAU);
        const curl = Math.sin(phase * (0.35 + 0.3 * h2) + h3 * TAU);
        const u = j * spacing + shift + (h0 - 0.5) * spacing * 0.6 + curl * spacing * 0.18;
        const s = toLocal(edge, u);
        const dc = edge.depth * (0.1 + 0.22 * h1 + 0.05 * billow);
        const radius = Math.min(edge.depth * (0.5 + 0.35 * h2) * (1 + 0.1 * billow), edge.depth - dc);
        if (radius < 2) continue;
        const s0 = Math.max(0, s - radius);
        const s1 = Math.min(edge.length, s + radius);
        if (s1 <= s0) continue;

        const [cx, cy] = edgePoint(edge, s, dc);
        const gradient = context.createRadialGradient(cx, cy, 0, cx, cy, radius);
        gradient.addColorStop(0, rgba(core, 1));
        gradient.addColorStop(0.45, rgba(mist, 0.55));
        gradient.addColorStop(1, rgba(mist, 0));
        context.globalAlpha = lerp(PUFF_ALPHA, frame.t * (0.55 + 0.45 * h3));
        context.fillStyle = gradient;
        context.beginPath();
        edgeRect(context, edge, s0, s1, dc + radius);
        context.fill();
      }
    }
  }

  // Samples every ribbon centerline once per frame into ribbonBuffer as
  // [x, y] pairs: edge-major, ribbon-minor.
  function sampleRibbons(frame) {
    let total = 0;
    for (const edge of frame.edges) {
      total += (Math.ceil(edge.length / frame.budget.step) + 1) * frame.budget.ribbons * 2;
    }
    if (ribbonBuffer.length < total) {
      ribbonBuffer = new Float64Array(Math.ceil(total * 1.25));
    }
    const layout = [];
    let offset = 0;
    for (const edge of frame.edges) {
      const count = Math.ceil(edge.length / frame.budget.step) + 1;
      for (let i = 0; i < frame.budget.ribbons; i++) {
        layout.push({ edge, ribbon: i, offset, count });
        for (let k = 0; k < count; k++) {
          const p = Math.min(edge.length, k * frame.budget.step);
          const d = ribbonCenter(edge, i, p + edge.offset, frame);
          const [x, y] = edgePoint(edge, flowToLocal(edge, p), d);
          ribbonBuffer[offset + k * 2] = x;
          ribbonBuffer[offset + k * 2 + 1] = y;
        }
        offset += count * 2;
      }
    }
    return layout;
  }

  function traceRibbon(context, entry) {
    const base = entry.offset;
    context.beginPath();
    context.moveTo(ribbonBuffer[base], ribbonBuffer[base + 1]);
    for (let k = 1; k < entry.count; k++) {
      context.lineTo(ribbonBuffer[base + k * 2], ribbonBuffer[base + k * 2 + 1]);
    }
  }

  function getRibbonColor(frame, index) {
    const [core, mist, deep] = frame.palette;
    const tone = clamp01(RIBBONS[index].tone + 0.12 * Math.sin(phase * 0.21 + index * 2.1));
    return mix(mix(mist, deep, tone), core, 0.4 * bloom);
  }

  function drawCurrents(context, frame, layout) {
    const colors = RIBBONS.map((_, index) => rgb(getRibbonColor(frame, index)));
    for (const pass of frame.budget.passes) {
      context.lineWidth = lerp(pass.width, frame.t) * frame.scale;
      for (const entry of layout) {
        const strength = RIBBONS[entry.ribbon].strength;
        context.globalAlpha = lerp(pass.alpha, frame.t * strength);
        context.strokeStyle = colors[entry.ribbon];
        traceRibbon(context, entry);
        context.stroke();
      }
    }

    // Whisper-soft inner wisps, gently weaving off each current's centerline.
    const [core, mist] = frame.palette;
    context.strokeStyle = rgb(mix(mix(core, mist, 0.2), WHITE, 0.25 * bloom));
    context.lineWidth = lerp(WISP_WIDTH, frame.tWisp) * frame.scale;
    for (const entry of layout) {
      const { edge, ribbon } = entry;
      context.globalAlpha = lerp(WISP_ALPHA, frame.tWisp * RIBBONS[ribbon].strength);
      context.beginPath();
      for (let k = 0; k < entry.count; k++) {
        const p = Math.min(edge.length, k * frame.budget.step);
        const s = flowToLocal(edge, p);
        const u = p + edge.offset;
        const weave = frame.halfWidth * 0.3 * Math.sin((u * RIBBONS[ribbon].k2 * 1.6) / frame.scale - phase * 0.9 + ribbon * 1.9 + edge.seed);
        const d = clamp(ribbonCenter(edge, ribbon, u, frame) + weave, 0, edge.depth - frame.halfWidth * 0.5);
        const [x, y] = edgePoint(edge, s, d);
        if (k === 0) context.moveTo(x, y);
        else context.lineTo(x, y);
      }
      context.stroke();
    }
  }

  function getMoteAlpha(mote, edge, glow) {
    const lifeT = mote.age / mote.life;
    const envelope = smoothstep(0, mote.fadeIn, lifeT) * (1 - smoothstep(0.62, 1, lifeT));
    const boundary = 1 - smoothstep(0.55, 0.97, (mote.d + mote.radius * 2) / edge.depth);
    const brightness = clamp01(clamp(glow, 0.5, 1.6) * (0.15 + 0.35 * bandLevels.highs + 0.6 * mote.ignite));
    return lerp(MOTE_ALPHA, brightness) * envelope * boundary;
  }

  // Stardust motes, batched by quantized alpha (one fill per bucket).
  function drawMotes(context, frame) {
    const byLogical = {};
    for (const edge of frame.edges) byLogical[edge.logical] = edge;
    const cores = new Map();
    const halos = new Map();
    for (const mote of motes) {
      if (!mote.active) continue;
      const edge = byLogical[mote.side];
      if (!edge) continue;
      const alpha = getMoteAlpha(mote, edge, frame.glow);
      if (alpha < 0.012) continue;
      const [x, y] = edgePoint(edge, flowToLocal(edge, mote.p), mote.d);
      const key = Math.round(alpha * 40) / 40;
      if (!cores.has(key)) cores.set(key, []);
      cores.get(key).push(x, y, mote.radius);
      const wantsHalo = frame.budget.halos === "bright" ? (alpha > 0.3 || mote.ignite > 0.3)
        : frame.budget.halos === "ignited" ? mote.ignite > 0.3 : false;
      if (wantsHalo) {
        const haloKey = Math.max(1, Math.round(alpha * MOTE_HALO_ALPHA * 200)) / 200;
        if (!halos.has(haloKey)) halos.set(haloKey, []);
        halos.get(haloKey).push(x, y, mote.radius * 2);
      }
    }

    const fillBuckets = (buckets, color) => {
      context.fillStyle = color;
      for (const [alpha, items] of buckets) {
        if (alpha <= 0) continue;
        context.globalAlpha = Math.min(MOTE_ALPHA[1], alpha);
        context.beginPath();
        for (let i = 0; i < items.length; i += 3) {
          context.moveTo(items[i] + items[i + 2], items[i + 1]);
          context.arc(items[i], items[i + 1], items[i + 2], 0, TAU);
        }
        context.fill();
      }
    };
    const [core, mist] = frame.palette;
    fillBuckets(halos, rgb(mix(mist, core, 0.5)));
    fillBuckets(cores, rgb(mix(core, WHITE, 0.4)));
  }

  function drawPatronusMist(options) {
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
    const delta = getFrameDelta(time);
    if (delta > 0) {
      updateAudio(delta, smoothedLevel, audioBands, getMotionFactor(settings));
    }

    const scale = clamp(Math.sqrt(Math.min(width, height) / 1080), 0.8, 1.4);
    const glow = getGlowFactor(settings);
    const t = clamp01(glow * (0.28 + 0.3 * breath + 0.5 * bloom));
    const frame = {
      scale,
      glow,
      budget,
      density: getDensityFactor(settings),
      palette: getPatronusPalette(settings),
      t,
      tWisp: clamp01(glow * (0.25 + 0.25 * breath + 0.6 * bloom)),
      washAlpha: lerp(WASH_ALPHA, t),
      halfWidth: (lerp(budget.passes[0].width, t) * scale) / 2,
      edges: resolveEdges(settings, width, height, scale)
    };

    if (delta > 0) {
      updateMotes(delta, frame.edges, frame);
    }
    if (frame.edges.length === 0) {
      return;
    }

    context.save();
    context.shadowBlur = 0;
    context.shadowColor = "transparent";
    context.lineCap = "round";
    context.lineJoin = "round";

    drawWash(context, frame);
    drawPuffs(context, frame);
    drawCurrents(context, frame, sampleRibbons(frame));
    drawMotes(context, frame);

    context.globalAlpha = 1;
    context.shadowBlur = 0;
    context.restore();
  }

  // Read-only diagnostics (used by tests).
  function getMistSnapshot() {
    return {
      breath,
      ...bandLevels,
      flow,
      phase,
      drift,
      bloom,
      bloomTarget,
      sparkle,
      simTime,
      motes: motes.filter((mote) => mote.active).length,
      ignited: motes.filter((mote) => mote.active && mote.ignite > 0.3).length
    };
  }

  window.ParalinePatronusMist = {
    getPatronusMistAudioMultiplier,
    getPatronusPalette,
    getMistSnapshot,
    drawPatronusMist
  };
})();
