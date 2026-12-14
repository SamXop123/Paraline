(() => {
  const { clamp01, hexToRgb } = window.ParalineShared;

  // ============================================================================
  // Frostbite: ice ferns freezing in from the edges of a window pane.
  //
  // Real window frost is not a uniform band. It nucleates unevenly along the
  // frame, heaviest in the corners and in cold patches, and grows as feathery
  // fern fronds: a gently curving rib with dense side branches at about 60
  // degrees (the hexagonal angle of ice) that lean toward the tip, longest
  // low on the frond and shortening toward its end, with tiny barbs on the
  // longer ones. Fronds fan out from each nucleation point, sometimes fork,
  // and stop where they run into neighbouring crystals, so the fronds
  // interlock. A fine hoar fringe lines the frame itself.
  //
  // Growth order: every crystal point has an arrival time (its site's start,
  // earlier where it is colder, plus the distance along its path divided by
  // its frond's speed). Arrival times are mapped to a reveal value T in
  // [0, 1] by the share of frost length that has arrived, and the music drives
  // one value g: everything with T <= g is visible. Corners and cold spots
  // freeze first, then the frost spreads along and into the frame.
  //
  // Performance: the network is built once per layout. Frost that is fully
  // grown is baked into a cached bitmap in bands of T (with a checkpoint a few
  // bands behind, so thawing only re-bakes a few bands), and each frame blits
  // the edge strips of that bitmap. Only the growing front, the beat flare,
  // the light pulses and the sparkles are stroked live. Zero shadowBlur.
  //
  // Beats: a bloom flash of the whole frost, a flare of growth ahead of the
  // front that fades back, and a band of light running out along the
  // crystals from the frame. Treble makes tips and junctions sparkle.
  //
  // Audio (audioBands, or smoothedLevel for any missing band). During a song
  // the renderer's level barely moves, so bands are also compared with their
  // own running average to find beats, swells and treble transients.
  // ============================================================================

  const BLACK = [0, 0, 0];
  const WHITE = [255, 255, 255];

  // Ice tints: haze (translucent frozen body), vein (ice), light (highlights).
  const HEX_PALETTES = {
    glacier: { haze: "#4f8fc6", vein: "#8fd0f5", light: "#eef9ff" },
    silver: { haze: "#8796ab", vein: "#c5d2e0", light: "#f8fafc" },
    midnight: { haze: "#4560c4", vein: "#86a6f0", light: "#dde8ff" }
  };
  const PALETTES = Object.fromEntries(Object.entries(HEX_PALETTES).map(([key, colors]) => [
    key,
    { haze: hexToRgb(colors.haze), vein: hexToRgb(colors.vein), light: hexToRgb(colors.light) }
  ]));

  // Maximum inward reach (px at 1080p), capped at 14% of the shorter side.
  const REACH_PROFILES = { subtle: 70, medium: 100, deep: 135 };
  const MAX_REACH_FRACTION = 0.14;
  const EXPANSION_FACTORS = { subtle: 0.7, balanced: 1, bold: 1.3 };
  const DENSITY_FACTORS = { low: 0.7, medium: 1, high: 1.35 };
  const GLOW_FACTORS = { soft: 0.75, medium: 1, strong: 1.35 };
  const REACT_FACTORS = { low: 0.75, medium: 1, high: 1.3 };

  const BUDGETS = {
    quality: {
      siteSpacing: 44, pinnaSpacing: 3, barbs: 1, fringeStep: 1.7, maxSegments: 56000,
      halos: [{ width: 4.2, alpha: 0.07 }, { width: 2.1, alpha: 0.15 }],
      maxPulses: 2, pulseHalo: false, glintEvery: 1, softGlints: true
    },
    balanced: {
      siteSpacing: 50, pinnaSpacing: 3.5, barbs: 0.5, fringeStep: 2.1, maxSegments: 42000,
      halos: [{ width: 3.8, alpha: 0.07 }, { width: 2, alpha: 0.15 }],
      maxPulses: 1, pulseHalo: false, glintEvery: 1, softGlints: false
    },
    performance: {
      siteSpacing: 60, pinnaSpacing: 4.8, barbs: 0, fringeStep: 2.9, maxSegments: 26000,
      halos: [{ width: 2.6, alpha: 0.14 }],
      maxPulses: 1, pulseHalo: false, glintEvery: 2, softGlints: false
    }
  };

  // Crystal classes: rib (frond stem), pinna (side branch), barb, hoar fringe.
  const STEM = 0;
  const PINNA = 1;
  const BARB = 2;
  const FRINGE = 3;
  const CLASS_WIDTH = [1.15, 0.62, 0.45, 0.5];
  const CLASS_ALPHA = [0.85, 0.62, 0.46, 0.5];
  // Two tones per class: some fronds catch more light than others.
  const TONE_ALPHA = [1, 0.7];
  const CORE_LIGHT = [[0.55, 0.3], [0.28, 0.08], [0.12, 0], [0.22, 0.22]];
  const GROUPS = [
    [STEM, 0], [STEM, 1], [PINNA, 0], [PINNA, 1], [BARB, 0], [BARB, 1]
  ];

  // Growth geometry (px at 1080p; angles in radians).
  const deg = (value) => (value * Math.PI) / 180;
  const STEM_STEP = 3.2;
  const PINNA_STEP = 3;
  const CURVE_START = 0.012;           // rad/px
  const CURVE_JITTER = 0.006;
  const CURVE_DAMP = 0.97;
  const CURVE_MAX = 0.022;
  const MAX_LEAN = deg(76);            // from the local inward direction
  const LEAN_RANGE = deg(58);          // neighbouring fronds lean alike
  const SECONDARY_CHANCE = 0.07;       // a long side branch becomes a frond of its own
  const FAN_SPREAD = [deg(22), deg(38)];
  const PINNA_ANGLE = deg(58);
  const PINNA_JITTER = deg(7);
  const PINNA_BEND = 0.035;            // per step, toward the rib's direction
  const BARB_ANGLE = deg(60);
  const BARB_SPACING = 2.4;
  const FORK_ANGLE = [deg(26), deg(38)];
  const FORK_CHANCE = 0.035;           // per rib step
  const PINNA_SPEED = 0.85;            // side branches grow just behind the rib tip
  const BARB_SPEED = 0.8;
  const HIT_RADIUS = 1.4;
  const CELL_SIZE = 8;
  const CORNER_FALLOFF = 150;
  const COLD_STEP = 4;
  const MAX_GLINTS = 2500;
  const GLINT_STRIDE = 6;              // x, y, t, kind (0 fork, 1 tip, 2 merge), seed, seed2
  const PATCH_STRIDE = 5;              // x, y, radius, weight, t
  const BASE_SEED = 0x5f3a91d7;

  // Reveal bands for the bitmap cache.
  const BANDS = 128;
  const CHECKPOINT_BANDS = 16;
  const BAKES_PER_FRAME = 2;
  const BUILD_SLICE_MS = 5;            // layout build budget per frame

  // Timing and audio response.
  const DEFAULT_FRAME_DELTA = 1 / 60;
  const MAX_FRAME_DELTA = 0.05;
  const MIN_FRAME_DELTA = 0.001;
  const ENERGY_RATES = [1.1, 0.6];
  const BAND_RATES = { bass: [3.5, 1.2], mids: [2.5, 1.0], highs: [6, 2.5] };
  const TRACK_AVERAGE_RATE = 0.7;
  const TRACK_SPREAD_RATE = 0.5;
  const ENVELOPE_RATES = { bass: [9, 5], mids: [2.2, 1.1], highs: [14, 5], swell: [1.4, 0.7] };
  const IDLE_GROWTH = 0.08;            // corners and the fringe stay frozen in silence
  const GROWTH_RATES = [0.55, 0.16];   // freezing in over ~2 s, thawing over ~10 s
  const GROWTH_SHARE = 0.78;
  const SWELL_SHARE = 0.3;
  const BEAT_GROWTH = 0.006;           // each beat freezes a little more in
  const SURGE_SPAN = 0.1;              // flare of growth ahead of the front (in T)
  const SURGE_RATES = [18, 9];
  const SURGE_HOLD = 0.08;
  const SURGE_TARGET_DECAY = 10;
  const FLASH_DECAY = 4.5;
  const BEAT_TRIGGER = 0.5;            // relative bass crossing up = a beat
  const BEAT_REARM = 0.25;
  const BEAT_COOLDOWN = 0.2;
  const PULSE_TIME = 0.6;              // s for light to run out through the frost
  const PULSE_TAIL = 0.05;
  const MIN_PULSE_SPAN = 0.3;
  const AMBIENT_PULSE_GAP = [5, 9];
  const FRONT_SPAN = 0.012;
  const SPARKLE_TRIGGER = 0.45;
  const SPARKLE_REARM = 0.25;
  const SPARKLE_COOLDOWN = 0.08;
  const SPARKLE_DECAY_RATE = 7;
  const GLINT_BUCKETS = 8;
  const MAX_GLINTS_DRAWN = { quality: 220, balanced: 160, performance: 90 };

  // --- State ------------------------------------------------------------------

  let layout = null;
  let layoutKey = "";
  let pending = null;       // a layout being built over several frames
  let cache = null;
  let cacheFailed = false;
  let bakes = 0;
  let rebuilds = 0;
  let stroked = 0;          // segments stroked on screen in the last frame
  let lastTime = null;
  let simTime = 0;
  let energy = 0;
  let audible = 0;
  const bands = { bass: 0, mids: 0, highs: 0 };
  const trackers = {
    level: { avg: null, spread: 0.05, floor: 0.03 },
    bass: { avg: null, spread: 0.05, floor: 0.03 },
    mids: { avg: null, spread: 0.05, floor: 0.02 },
    highs: { avg: null, spread: 0.05, floor: 0.012 }
  };
  const envelopes = { bass: 0, mids: 0, highs: 0, swell: 0.5 };
  let relBassNow = 0;
  let growth = IDLE_GROWTH;
  let growthVelocity = 0;
  let surge = 0;
  let surgeTarget = 0;
  let surgeHold = 0;
  let flash = 0;
  let sparkle = 0;
  let beatArmed = true;
  let sparkleArmed = true;
  let lastBeatAt = -Infinity;
  let lastSparkleAt = -Infinity;
  let nextAmbientPulse = 2;
  let beats = 0;
  let pulsesLaunched = 0;
  let rngState = BASE_SEED;
  const pulses = Array.from({ length: 3 }, () => ({ active: false, front: 0, speed: 0, strength: 0 }));

  let paletteCacheKey = null;
  let paletteCacheValue = null;
  let styleCacheKey = "";
  let styleCacheValue = null;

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

  function rgb(color) {
    return `rgb(${color[0]}, ${color[1]}, ${color[2]})`;
  }

  function rgba(color, alpha) {
    return `rgba(${color[0]}, ${color[1]}, ${color[2]}, ${alpha})`;
  }

  function createRng(seed) {
    let state = seed >>> 0;
    return () => {
      state = (state + 0x6d2b79f5) | 0;
      let t = state;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function random() {
    rngState = (rngState + 0x6d2b79f5) | 0;
    let t = rngState;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  function hash2(ix, iy) {
    let h = (Math.imul(ix | 0, 374761393) + Math.imul(iy | 0, 668265263)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  }

  // Smooth 1D value noise in [0, 1].
  function noise1(x, seed) {
    const i = Math.floor(x);
    const f = x - i;
    const s = f * f * (3 - 2 * f);
    const a = hash2(i, seed);
    return a + (hash2(i + 1, seed) - a) * s;
  }

  function angleDiff(target, angle) {
    let d = target - angle;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return d;
  }

  // Segment indices ordered by arrival (ties by index), in linear time:
  // counting sort into buckets, then insertion sort inside each (tiny) bucket.
  function sortByArrival(values, count) {
    const order = new Uint32Array(count);
    if (count === 0) return order;
    let min = Infinity;
    let max = -Infinity;
    for (let i = 0; i < count; i++) {
      if (values[i] < min) min = values[i];
      if (values[i] > max) max = values[i];
    }
    const buckets = count;
    const scale = max > min ? (buckets - 1) / (max - min) : 0;
    const start = new Uint32Array(buckets + 1);
    const slot = new Uint32Array(count);
    for (let i = 0; i < count; i++) {
      slot[i] = Math.floor((values[i] - min) * scale);
      start[slot[i] + 1] += 1;
    }
    for (let b = 0; b < buckets; b++) start[b + 1] += start[b];
    const fill = start.slice(0, buckets);
    for (let i = 0; i < count; i++) order[fill[slot[i]]++] = i;
    for (let b = 0; b < buckets; b++) {
      for (let k = start[b] + 1; k < start[b + 1]; k++) {
        const item = order[k];
        const v = values[item];
        let j = k - 1;
        while (j >= start[b] && values[order[j]] > v) {
          order[j + 1] = order[j];
          j -= 1;
        }
        order[j + 1] = item;
      }
    }
    return order;
  }

  // First index whose value is greater than `value` (values ascending).
  function upperBound(values, value) {
    let lo = 0;
    let hi = values.length;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (values[mid] <= value) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  }

  // --- Settings -------------------------------------------------------------

  function getFrostbiteAudioMultiplier(settings = {}) {
    if (settings.sensitivity === "custom" && Number.isFinite(settings.customSensitivity)) {
      return 3.0 * clamp(settings.customSensitivity / 30, 0.05, 3.4);
    }
    if (settings.sensitivity === "low") return 2.2;
    if (settings.sensitivity === "high") return 4.2;
    return 3.0;
  }

  // Audio Sensitivity also scales how strongly the frost reacts to changes.
  function getReactFactor(settings = {}) {
    if (settings.sensitivity === "custom") {
      const value = Number.isFinite(settings.customSensitivity) ? settings.customSensitivity : 30;
      return clamp(value / 30, 0.3, 2);
    }
    return REACT_FACTORS[settings.sensitivity] || REACT_FACTORS.medium;
  }

  // Frost Density (Density Gap slider, customGap 2-30): higher gap = sparser; 7 = medium.
  function getDensityFactor(settings = {}) {
    if (settings.density === "custom") {
      const gap = Number.isFinite(settings.customGap) ? clamp(settings.customGap, 2, 30) : 7;
      return clamp(Math.pow(7 / gap, 0.6), 0.45, 1.8);
    }
    return DENSITY_FACTORS[settings.density] || DENSITY_FACTORS.medium;
  }

  function getExpansionFactor(settings = {}) {
    return EXPANSION_FACTORS[settings.expansion] || EXPANSION_FACTORS.balanced;
  }

  // Ice Glow (customGlowStrength 1-100): 30 = medium.
  function getGlowFactor(settings = {}) {
    if (settings.glowStrength === "custom") {
      const raw = Number.isFinite(settings.customGlowStrength)
        ? settings.customGlowStrength
        : (Number.isFinite(settings.customGlow) ? settings.customGlow : 30);
      return clamp(raw / 30, 0.2, 3);
    }
    return GLOW_FACTORS[settings.glowStrength] || GLOW_FACTORS.medium;
  }

  function getMaxReach(settings, minDim, scale) {
    const base = REACH_PROFILES[settings.reach] || REACH_PROFILES.medium;
    return Math.min(base * scale, minDim * MAX_REACH_FRACTION);
  }

  // { haze, vein, light }. Custom colors are [haze, vein, light]; invalid
  // entries are dropped (one color fills the ramp, two get a lifted light);
  // none -> glacier.
  function getFrostbitePalette(settings = {}) {
    if (settings.colorStyle !== "custom") {
      return PALETTES[settings.colorStyle] || PALETTES.glacier;
    }
    const key = JSON.stringify(settings.customColors);
    if (key === paletteCacheKey) {
      return paletteCacheValue;
    }
    const valid = Array.isArray(settings.customColors)
      ? settings.customColors.map((value) => (typeof value === "string" ? hexToRgb(value) : null)).filter(Boolean)
      : [];
    let palette = PALETTES.glacier;
    if (valid.length === 1) {
      palette = { haze: mix(valid[0], BLACK, 0.3), vein: valid[0], light: mix(valid[0], WHITE, 0.7) };
    } else if (valid.length === 2) {
      palette = { haze: valid[0], vein: valid[1], light: mix(valid[1], WHITE, 0.7) };
    } else if (valid.length >= 3) {
      palette = { haze: valid[0], vein: valid[1], light: valid[2] };
    }
    paletteCacheKey = key;
    paletteCacheValue = palette;
    return palette;
  }

  // --- Frost generation -----------------------------------------------------

  // Edges in perimeter order. dir runs along the edge, n points inward.
  const EDGES = ["top", "right", "bottom", "left"];
  const INWARD = { top: Math.PI / 2, right: Math.PI, bottom: -Math.PI / 2, left: 0 };

  function edgeGeometry(edge, width, height) {
    switch (edge) {
      case "top": return { sx: 0, sy: 0, dx: 1, dy: 0, nx: 0, ny: 1, length: width };
      case "right": return { sx: width, sy: 0, dx: 0, dy: 1, nx: -1, ny: 0, length: height };
      case "bottom": return { sx: width, sy: height, dx: -1, dy: 0, nx: 0, ny: -1, length: width };
      default: return { sx: 0, sy: height, dx: 0, dy: -1, nx: 1, ny: 0, length: height };
    }
  }

  function getLayoutKey(width, height, settings, mode) {
    const suppressed = settings.suppressedEdges || {};
    const suppression = ["left", "right", "top", "bottom"].map((edge) => (suppressed[edge] ? 1 : 0)).join("");
    const densityKey = settings.density === "custom" ? `custom${settings.customGap}` : String(settings.density || "medium");
    const reachKey = REACH_PROFILES[settings.reach] ? settings.reach : "medium";
    return `${Math.round(width)}x${Math.round(height)}:${densityKey}:${reachKey}:${suppression}:${settings.isMirrored ? 1 : 0}:${mode}`;
  }

  // Builds in one go (tests, the preview).
  function buildLayout(width, height, settings, mode) {
    const steps = buildLayoutSteps(width, height, settings, mode);
    let result = steps.next();
    while (!result.done) result = steps.next();
    return result.value;
  }

  // The frost generator; yields between fronds and phases so the app can
  // spread a rebuild over several frames instead of stalling on one.
  function* buildLayoutSteps(width, height, settings, mode) {
    const minDim = Math.min(width, height);
    const scale = clamp(minDim / 1080, 0.6, 1.6);
    const budget = BUDGETS[mode];
    const density = getDensityFactor(settings);
    const maxReach = getMaxReach(settings, minDim, scale);
    const mirrored = Boolean(settings.isMirrored);
    const rawSuppressed = settings.suppressedEdges || {};
    // Grow unmirrored with the suppression mirrored, then flip x, so the
    // result is an exact mirror image and suppression applies in screen space.
    const suppressed = mirrored
      ? { left: rawSuppressed.right, right: rawSuppressed.left, top: rawSuppressed.top, bottom: rawSuppressed.bottom }
      : rawSuppressed;
    const active = { top: !suppressed.top, right: !suppressed.right, bottom: !suppressed.bottom, left: !suppressed.left };
    const rng = createRng(BASE_SEED);
    const hitRadius = HIT_RADIUS * scale;
    const cell = CELL_SIZE * scale;
    const maxSegments = Math.round(budget.maxSegments * clamp(density, 0.7, 1.4));

    // Segment store. a0/a1 are arrival times (px of growth) at either end.
    const S = { x1: [], y1: [], x2: [], y2: [], a0: [], a1: [], cls: [], tone: [], parent: [], branch: [], owner: [], frond: [] };
    let count = 0;
    let merges = 0;
    const grid = new Map();
    const fringe = [];
    const glintRaw = [];
    let glintCounter = 0;

    function addSegment(x1, y1, x2, y2, a0, a1, cls, tone, parent, branch, owner, frond, collide) {
      const index = count;
      S.x1.push(x1); S.y1.push(y1); S.x2.push(x2); S.y2.push(y2);
      S.a0.push(a0); S.a1.push(a1); S.cls.push(cls); S.tone.push(tone);
      S.parent.push(parent); S.branch.push(branch); S.owner.push(owner); S.frond.push(frond);
      count += 1;
      if (collide) {
        const cx0 = Math.floor(Math.min(x1, x2) / cell);
        const cx1 = Math.floor(Math.max(x1, x2) / cell);
        const cy0 = Math.floor(Math.min(y1, y2) / cell);
        const cy1 = Math.floor(Math.max(y1, y2) / cell);
        for (let cx = cx0; cx <= cx1; cx++) {
          for (let cy = cy0; cy <= cy1; cy++) {
            const key = (cx + 8) * 8192 + (cy + 8);
            let list = grid.get(key);
            if (!list) {
              list = [];
              grid.set(key, list);
            }
            list.push(index);
          }
        }
      }
      return index;
    }

    function addGlint(x, y, arrival, kind) {
      glintCounter += 1;
      if (glintCounter % budget.glintEvery !== 0 || glintRaw.length >= MAX_GLINTS * GLINT_STRIDE) return;
      glintRaw.push(x, y, arrival, kind, rng(), rng());
    }

    // Coldness along each active edge: slow noise with real contrast, much
    // colder toward corners (two frames meet there), a little colder at the
    // bottom where condensation collects.
    const perimeterOffset = { top: 0, right: width, bottom: width + height, left: 2 * width + height };
    const coldStep = COLD_STEP * scale;
    const cold = {};
    EDGES.forEach((edge, index) => {
      if (!active[edge]) return;
      const g = edgeGeometry(edge, width, height);
      const prevActive = active[EDGES[(index + 3) % 4]];
      const nextActive = active[EDGES[(index + 1) % 4]];
      const n = Math.ceil(g.length / coldStep) + 2;
      const table = new Float32Array(n);
      const raw = new Float32Array(n);
      let mean = 0;
      for (let i = 0; i < n; i++) {
        const u = perimeterOffset[edge] + Math.min(g.length, i * coldStep);
        raw[i] = 0.62 * noise1(u / (340 * scale), 11) + 0.38 * noise1(u / (115 * scale), 29);
        mean += raw[i] / n;
      }
      for (let i = 0; i < n; i++) {
        const p = Math.min(g.length, i * coldStep);
        // Recentred per edge: cold and warm stretches vary along every edge,
        // but no whole edge ends up colder (denser) than the others.
        const base = raw[i] - mean + 0.5;
        let c = smoothstep(0.3, 0.75, base);
        if (prevActive) c += 0.6 * Math.exp(-p / (CORNER_FALLOFF * scale));
        if (nextActive) c += 0.6 * Math.exp(-(g.length - p) / (CORNER_FALLOFF * scale));
        if (edge === "bottom") c += 0.1;
        table[i] = clamp01(c);
      }
      cold[edge] = table;
    });
    function coldAt(edge, p) {
      const table = cold[edge];
      const f = clamp(p / coldStep, 0, table.length - 1.001);
      const i = Math.floor(f);
      return table[i] + (table[i + 1] - table[i]) * (f - i);
    }

    // Nearest active edge: returns the depth, and sets nearEdge / nearP.
    let nearEdge = "top";
    let nearP = 0;
    function nearest(x, y) {
      let d = Infinity;
      if (active.top && y < d) { d = y; nearEdge = "top"; nearP = x; }
      if (active.right && width - x < d) { d = width - x; nearEdge = "right"; nearP = y; }
      if (active.bottom && height - y < d) { d = height - y; nearEdge = "bottom"; nearP = width - x; }
      if (active.left && x < d) { d = x; nearEdge = "left"; nearP = height - y; }
      return d;
    }
    // How deep frost may grow here (call after nearest): cold spots go deep,
    // warm stretches stay shallow. Never beyond the maximum reach.
    function limitHere() {
      return maxReach * (0.5 + 0.5 * coldAt(nearEdge, nearP));
    }

    // First contact of a growing segment with another crystal: a crossing,
    // or its new end coming within the hit radius of one.
    const stamp = new Int32Array(maxSegments + 4096);
    let stampId = 0;
    let hitX = 0;
    let hitY = 0;
    function findHit(x1, y1, x2, y2, b1, b2, o1, o2) {
      stampId += 1;
      let best = Infinity;
      let found = false;
      const dx = x2 - x1;
      const dy = y2 - y1;
      const cx0 = Math.floor((Math.min(x1, x2) - hitRadius) / cell);
      const cx1 = Math.floor((Math.max(x1, x2) + hitRadius) / cell);
      const cy0 = Math.floor((Math.min(y1, y2) - hitRadius) / cell);
      const cy1 = Math.floor((Math.max(y1, y2) + hitRadius) / cell);
      for (let cx = cx0; cx <= cx1; cx++) {
        for (let cy = cy0; cy <= cy1; cy++) {
          const list = grid.get((cx + 8) * 8192 + (cy + 8));
          if (!list) continue;
          for (let j = 0; j < list.length; j++) {
            const s = list[j];
            if (stamp[s] === stampId) continue;
            stamp[s] = stampId;
            const b = S.branch[s];
            const o = S.owner[s];
            if (b === b1 || b === b2 || o === o1 || o === o2) continue;
            const ax = S.x1[s];
            const ay = S.y1[s];
            const ex = S.x2[s] - ax;
            const ey = S.y2[s] - ay;
            const den = dx * ey - dy * ex;
            if (Math.abs(den) > 1e-9) {
              const t = ((ax - x1) * ey - (ay - y1) * ex) / den;
              const u = ((ax - x1) * dy - (ay - y1) * dx) / den;
              if (t > 0.05 && t <= 1 && u >= 0 && u <= 1) {
                if (t < best) {
                  best = t;
                  found = true;
                  hitX = x1 + dx * t;
                  hitY = y1 + dy * t;
                }
                continue;
              }
            }
            const len2 = ex * ex + ey * ey;
            const u2 = len2 > 0 ? clamp01(((x2 - ax) * ex + (y2 - ay) * ey) / len2) : 0;
            const px = ax + ex * u2;
            const py = ay + ey * u2;
            const dist = Math.hypot(x2 - px, y2 - py);
            if (dist < hitRadius) {
              const t = 1 + (dist / hitRadius) * 0.5;
              if (t < best) {
                best = t;
                found = true;
                hitX = px;
                hitY = py;
              }
            }
          }
        }
      }
      return found;
    }

    // 1. Nucleation sites: one in each frozen corner, then an uneven walk
    //    along every active edge, packed tight where it is cold.
    const sites = [];
    const spacing = (budget.siteSpacing * scale) / density;
    EDGES.forEach((edge, index) => {
      const prev = EDGES[(index + 3) % 4];
      if (!active[edge] || !active[prev]) return;
      const g = edgeGeometry(edge, width, height);
      const pg = edgeGeometry(prev, width, height);
      sites.push({ x: g.sx, y: g.sy, edge, p: 0, c: 1, corner: true, base: Math.atan2(g.ny + pg.ny, g.nx + pg.nx) });
    });
    EDGES.forEach((edge, index) => {
      if (!active[edge]) return;
      const g = edgeGeometry(edge, width, height);
      const startPad = active[EDGES[(index + 3) % 4]] ? 22 * scale : 0;
      const endPad = active[EDGES[(index + 1) % 4]] ? 22 * scale : 0;
      let p = startPad + spacing * 0.4 * rng();
      while (p < g.length - endPad) {
        const c = coldAt(edge, p);
        const u = perimeterOffset[edge] + p;
        const lean = (noise1(u / (230 * scale), 53) - 0.5) * 2 * LEAN_RANGE + (rng() - 0.5) * deg(24);
        sites.push({ x: g.sx + g.dx * p, y: g.sy + g.dy * p, edge, p, c, corner: false, base: INWARD[edge] + lean });
        p += (spacing * (0.3 + 1.4 * rng())) / (0.75 + 0.85 * c);
      }
    });

    // 2. Fronds: each site fans out one to four of them.
    const fronds = [];
    sites.forEach((site, siteIndex) => {
      const start = site.corner ? 0 : Math.pow(1 - site.c, 1.4) * maxReach * 0.9 * (0.75 + 0.5 * rng());
      site.start = start;
      site.maxArrival = start;
      site.maxDepth = 0;
      const n = site.corner
        ? 3 + (rng() < 0.5 ? 1 : 0)
        : 1 + (rng() < 0.3 + 0.45 * site.c ? 1 : 0) + (rng() < 0.2 * site.c ? 1 : 0);
      const spread = site.corner ? deg(24) : lerp(FAN_SPREAD, rng());
      for (let i = 0; i < n; i++) {
        const a = site.base + (i - (n - 1) / 2) * spread + (rng() - 0.5) * deg(10);
        const off = site.corner ? deg(45) : Math.abs(angleDiff(a, INWARD[site.edge]));
        const cap = site.corner
          ? maxReach * (1 + 0.5 * rng()) * 1.2
          : (maxReach * (0.55 + 0.9 * rng()) * (0.7 + 0.5 * site.c)) / Math.max(0.42, Math.cos(Math.min(off, MAX_LEAN)));
        fronds.push({
          x: site.x,
          y: site.y,
          a,
          curv: ((rng() - 0.5) * 2 * CURVE_START) / scale,
          arr: start + rng() * 4 * scale,
          cap,
          reachMul: site.corner ? 0.85 + 0.15 * rng() : 0.6 + 0.4 * Math.pow(rng(), 0.7),
          v: 0.75 + 0.5 * rng(),
          tone: rng() < 0.4 ? 0 : 1,
          gen: 0,
          parentSeg: -1,
          parentBranch: -1,
          frond: fronds.length,
          site: siteIndex,
          pinnaMul: 0.8 + 0.4 * rng()
        });
      }
    });
    // Coldest first: early crystals claim the glass, later ones stop at them.
    fronds.sort((a, b) => a.arr - b.arr);
    yield;

    let nextBranch = 0;
    const pinnaSpacing = (budget.pinnaSpacing * scale) / Math.sqrt(clamp(density, 0.7, 1.4));
    const barbSpacing = budget.barbs > 0 ? (BARB_SPACING * scale) / budget.barbs : Infinity;

    function inBounds(x, y) {
      return x >= -0.5 && x <= width + 0.5 && y >= -0.5 && y <= height + 0.5;
    }

    function growBarb(x, y, a, arrival, length, parent, owner, f) {
      const nx = x + Math.cos(a) * length;
      const ny = y + Math.sin(a) * length;
      if (!inBounds(nx, ny)) return;
      if (nearest(nx, ny) > limitHere() * f.reachMul * 1.1) return;
      addSegment(x, y, nx, ny, arrival, arrival + length / (f.v * BARB_SPEED), BARB, f.tone, parent, -1, owner, f.frond, false);
    }

    function growPinna(x, y, a, arrival, length, side, parentSeg, stemBranch, f, site) {
      const branch = nextBranch++;
      let pa = a + side * (PINNA_ANGLE + (rng() - 0.5) * PINNA_JITTER);
      let px = x;
      let py = y;
      let pArr = arrival;
      let done = 0;
      let parent = parentSeg;
      let nextBarb = length * 0.35;
      let barbSide = rng() < 0.5 ? 1 : -1;
      const v = f.v * PINNA_SPEED;
      while (done < length - 0.3 * scale && count < maxSegments) {
        const step = Math.min(PINNA_STEP * scale, length - done);
        let nx = px + Math.cos(pa) * step;
        let ny = py + Math.sin(pa) * step;
        if (!inBounds(nx, ny)) break;
        const depth = nearest(nx, ny);
        if (depth > limitHere() * f.reachMul * 1.08) break;
        let stop = false;
        let taken = step;
        if (findHit(px, py, nx, ny, branch, stemBranch, -9, -9)) {
          taken = Math.hypot(hitX - px, hitY - py);
          if (taken < 0.4 * scale) break;
          nx = hitX;
          ny = hitY;
          stop = true;
          merges += 1;
        }
        const a1 = pArr + taken / v;
        const seg = addSegment(px, py, nx, ny, pArr, a1, PINNA, f.tone, parent, branch, stemBranch, f.frond, true);
        if (depth > site.maxDepth) site.maxDepth = depth;
        if (a1 > site.maxArrival) site.maxArrival = a1;
        // Barbs: tiny crystals off the outer part of longer side branches.
        while (nextBarb <= done + taken && count < maxSegments) {
          const t = (nextBarb - done) / taken;
          const bx = px + (nx - px) * t;
          const by = py + (ny - py) * t;
          const barbLength = (1.1 + 1.5 * rng()) * scale * (1 - 0.5 * (nextBarb / length));
          growBarb(bx, by, pa + barbSide * BARB_ANGLE, pArr + (a1 - pArr) * t, barbLength, seg, stemBranch, f);
          barbSide = -barbSide;
          nextBarb += barbSpacing * (0.85 + 0.3 * rng());
        }
        parent = seg;
        px = nx;
        py = ny;
        pArr = a1;
        done += taken;
        pa -= side * PINNA_BEND;
        if (stop) break;
      }
      if (done > 6 * scale && rng() < 0.3) addGlint(px, py, pArr, 1);
    }

    function growFrond(f, queue) {
      const branch = nextBranch++;
      const site = sites[f.site];
      let x = f.x;
      let y = f.y;
      let a = f.a;
      let curv = f.curv;
      let arr = f.arr;
      let s = 0;
      let steps = 0;
      let parentSeg = f.parentSeg;
      let nextPinna = pinnaSpacing * (0.4 + 0.6 * rng());
      let side = rng() < 0.5 ? 1 : -1;
      const opposite = rng() < 0.3;
      const pinnaMax = clamp(f.cap * (0.13 + 0.1 * rng()), 3 * scale, 20 * scale) * f.pinnaMul;
      while (count < maxSegments) {
        curv = clamp((curv + ((rng() - 0.5) * CURVE_JITTER) / scale) * CURVE_DAMP, -CURVE_MAX / scale, CURVE_MAX / scale);
        const step = STEM_STEP * scale * (0.9 + 0.2 * rng());
        let na = a + curv * step + (rng() - 0.5) * 0.03;
        nearest(x, y);
        const inward = INWARD[nearEdge];
        const off = angleDiff(na, inward);
        if (Math.abs(off) > MAX_LEAN) {
          na = inward + Math.sign(off) * MAX_LEAN;
          curv *= -0.5;
        }
        let nx = x + Math.cos(na) * step;
        let ny = y + Math.sin(na) * step;
        if (!inBounds(nx, ny)) break;
        const depth = nearest(nx, ny);
        if (depth > limitHere() * f.reachMul) break;
        if (s + step > f.cap) break;
        if (findHit(x, y, nx, ny, branch, f.parentBranch, branch, f.parentBranch)) {
          // Frond meets frost: it grows into it and stops, interlocking.
          const taken = Math.hypot(hitX - x, hitY - y);
          if (taken > 0.3 * scale) {
            const a1 = arr + taken / f.v;
            addSegment(x, y, hitX, hitY, arr, a1, STEM, f.tone, parentSeg, branch, branch, f.frond, true);
            addGlint(hitX, hitY, a1, 2);
            merges += 1;
          }
          steps = 0;
          break;
        }
        const a1 = arr + step / f.v;
        const seg = addSegment(x, y, nx, ny, arr, a1, STEM, f.tone, parentSeg, branch, branch, f.frond, true);
        if (depth > site.maxDepth) site.maxDepth = depth;
        if (a1 > site.maxArrival) site.maxArrival = a1;
        parentSeg = seg;
        x = nx;
        y = ny;
        a = na;
        arr = a1;
        s += step;
        steps += 1;
        // Side branches: longest low on the frond, shortening to the tip.
        while (s >= nextPinna && count < maxSegments) {
          const progress = s / f.cap;
          const envelope = Math.max(0.15, smoothstep(0, 0.12, progress) * Math.pow(Math.max(0, 1 - progress), 0.7));
          const length = pinnaMax * envelope * (0.75 + 0.5 * rng());
          if (f.gen < 2 && length > pinnaMax * 0.7 && f.cap - s > 14 * scale && rng() < SECONDARY_CHANCE) {
            // Secondary nucleation: a new frond grows off this one at 60 degrees.
            queue.push({
              x, y,
              a: a + side * (PINNA_ANGLE + (rng() - 0.5) * PINNA_JITTER),
              curv: (side * CURVE_START * 0.5) / scale,
              arr,
              cap: Math.max(pinnaMax * 1.6, (f.cap - s) * (0.5 + 0.4 * rng())),
              reachMul: f.reachMul,
              v: f.v * (0.85 + 0.2 * rng()),
              tone: rng() < 0.5 ? f.tone : 1 - f.tone,
              gen: f.gen + 1,
              parentSeg: seg,
              parentBranch: branch,
              frond: f.frond,
              site: f.site,
              pinnaMul: f.pinnaMul * 0.7
            });
            side = -side;
          } else if (length > 1.5 * scale) {
            if (opposite) {
              growPinna(x, y, a, arr, length, 1, seg, branch, f, site);
              growPinna(x, y, a, arr, length * (0.8 + 0.3 * rng()), -1, seg, branch, f, site);
            } else {
              growPinna(x, y, a, arr, length, side, seg, branch, f, site);
              side = -side;
            }
          }
          nextPinna += pinnaSpacing * (0.85 + 0.3 * rng());
        }
        // Forks: the frond splits, the old rib bending away from the new one.
        if (f.gen < 2 && s > f.cap * 0.28 && f.cap - s > 22 * scale && rng() < FORK_CHANCE) {
          const forkSide = rng() < 0.5 ? 1 : -1;
          const spread = lerp(FORK_ANGLE, rng());
          queue.push({
            x, y,
            a: a + forkSide * spread,
            curv: -curv,
            arr,
            cap: (f.cap - s) * (0.6 + 0.3 * rng()),
            reachMul: f.reachMul,
            v: f.v * (0.9 + 0.15 * rng()),
            tone: f.tone,
            gen: f.gen + 1,
            parentSeg: seg,
            parentBranch: branch,
            frond: f.frond,
            site: f.site,
            pinnaMul: f.pinnaMul * 0.85
          });
          a -= forkSide * spread * 0.35;
          addGlint(x, y, arr, 0);
        }
      }
      if (steps > 0) addGlint(x, y, arr, 1);
    }

    for (const frond of fronds) {
      if (count >= maxSegments) break;
      const queue = [frond];
      while (queue.length && count < maxSegments) growFrond(queue.pop(), queue);
      yield;
    }

    // 3. Hoar fringe: a fur of tiny needles on the frame, longer where cold.
    const fringeStep = budget.fringeStep * scale;
    EDGES.forEach((edge) => {
      if (!active[edge]) return;
      const g = edgeGeometry(edge, width, height);
      const inward = INWARD[edge];
      for (let p = rng() * fringeStep; p < g.length; p += fringeStep * (0.6 + 0.8 * rng())) {
        const c = coldAt(edge, p);
        const length = (1 + 5.5 * c * Math.pow(rng(), 1.6)) * scale;
        const a = inward + (rng() - 0.5) * deg(80);
        const x = g.sx + g.dx * p + g.nx * 0.3 * scale;
        const y = g.sy + g.dy * p + g.ny * 0.3 * scale;
        const ex = x + Math.cos(a) * length;
        const ey = y + Math.sin(a) * length;
        fringe.push(x, y, ex, ey);
        if (c > 0.45 && length > 3 * scale && rng() < 0.35) {
          const side = rng() < 0.5 ? 1 : -1;
          const mx = (x + ex) / 2;
          const my = (y + ey) / 2;
          const b = length * 0.4;
          fringe.push(mx, my, mx + Math.cos(a + side * BARB_ANGLE) * b, my + Math.sin(a + side * BARB_ANGLE) * b);
        }
      }
    });

    yield;

    // 4. Reveal values: arrival times mapped to the share of frost length
    //    that has arrived, so g is linear in "how much frost".
    const order = sortByArrival(S.a1, count);
    yield;
    const knotA = new Float64Array(count + 1);
    const knotC = new Float64Array(count + 1);
    let total = 0;
    knotA[0] = 0;
    for (let k = 0; k < count; k++) {
      const i = order[k];
      total += Math.hypot(S.x2[i] - S.x1[i], S.y2[i] - S.y1[i]);
      knotA[k + 1] = S.a1[i];
      knotC[k + 1] = total;
    }
    const invTotal = total > 0 ? 1 / total : 0;
    function mapT(a) {
      const k = upperBound(knotA, a) - 1;
      if (k < 0) return 0;
      if (k >= count) return 1;
      const span = knotA[k + 1] - knotA[k];
      const f = span > 0 ? (a - knotA[k]) / span : 0;
      return clamp01((knotC[k] + (knotC[k + 1] - knotC[k]) * f) * invTotal);
    }
    const T0 = new Float32Array(count);
    const T1 = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      T0[i] = mapT(S.a0[i]);
      T1[i] = Math.max(T0[i], mapT(S.a1[i]));
      if ((i & 8191) === 8191) yield;
    }

    if (mirrored) {
      for (let i = 0; i < count; i++) {
        S.x1[i] = width - S.x1[i];
        S.x2[i] = width - S.x2[i];
      }
      for (let i = 0; i < fringe.length; i += 2) fringe[i] = width - fringe[i];
      for (let i = 0; i < glintRaw.length; i += GLINT_STRIDE) glintRaw[i] = width - glintRaw[i];
      for (const site of sites) site.x = width - site.x;
    }

    yield;

    // 5. Pack by drawing group (class x tone), each sorted by T1, with the
    //    index where every reveal band ends.
    const groups = GROUPS.map(([cls, tone]) => ({ cls, tone, ids: [] }));
    for (let k = 0; k < count; k++) {
      const i = order[k];
      groups[S.cls[i] * 2 + S.tone[i]].ids.push(i);
    }
    for (const group of groups) {
      const n = group.ids.length;
      group.X1 = new Float32Array(n);
      group.Y1 = new Float32Array(n);
      group.X2 = new Float32Array(n);
      group.Y2 = new Float32Array(n);
      group.T0 = new Float32Array(n);
      group.T1 = new Float32Array(n);
      let maxSpan = 0;
      group.ids.forEach((i, j) => {
        group.X1[j] = S.x1[i]; group.Y1[j] = S.y1[i]; group.X2[j] = S.x2[i]; group.Y2[j] = S.y2[i];
        group.T0[j] = T0[i]; group.T1[j] = T1[i];
        maxSpan = Math.max(maxSpan, T1[i] - T0[i]);
      });
      group.maxSpan = maxSpan;
      group.bandIndex = new Int32Array(BANDS + 1);
      for (let b = 0; b <= BANDS; b++) group.bandIndex[b] = b === BANDS ? n : upperBound(group.T1, b / BANDS);
      delete group.ids;
      yield;
    }

    // Frozen haze: a faint glow behind the deeper sites, revealed with them.
    const patches = [];
    sites.forEach((site) => {
      if (!site.corner && site.maxDepth < maxReach * 0.45) return;
      const radius = Math.min(maxReach, Math.max(10 * scale, site.maxDepth * 1.15));
      const t = mapT(site.start + 0.4 * (site.maxArrival - site.start));
      patches.push(site.x, site.y, radius, site.corner ? 1 : 0.5 + 0.5 * site.c, t);
    });
    const patchBand = [];
    for (let i = 0; i < patches.length; i += PATCH_STRIDE) patchBand.push(Math.max(0, Math.ceil(patches[i + 4] * BANDS) - 1));

    const glints = Float32Array.from(glintRaw);
    for (let i = 0; i < glints.length; i += GLINT_STRIDE) glints[i + 2] = mapT(glints[i + 2]);

    const screenActive = mirrored
      ? { top: active.top, bottom: active.bottom, left: active.right, right: active.left }
      : { ...active };

    return {
      width,
      height,
      scale,
      lineScale: clamp(Math.sqrt(minDim / 1080), 0.85, 1.3),
      budget,
      maxReach,
      active: screenActive,
      empty: !(screenActive.top || screenActive.right || screenActive.bottom || screenActive.left),
      groups,
      fringe: Float32Array.from(fringe),
      patches: Float32Array.from(patches),
      patchBand: Int32Array.from(patchBand),
      glints,
      sites: sites.length,
      fronds: fronds.length,
      segmentCount: count,
      merges,
      raw: S,
      rawT0: T0,
      rawT1: T1,
      siteList: sites
    };
  }

  function nowMs() {
    return typeof performance !== "undefined" && performance && typeof performance.now === "function" ? performance.now() : Date.now();
  }

  function adoptLayout(next, key) {
    layout = next;
    layoutKey = key;
    pending = null;
    for (const pulse of pulses) pulse.active = false;
    return layout;
  }

  // The current layout. In the app (canvas available) a new layout is built
  // a few milliseconds per frame; until it is ready the old frost stays up
  // if it still fits the screen (otherwise nothing is drawn for a moment).
  function ensureLayout(width, height, settings, mode) {
    const key = getLayoutKey(width, height, settings, mode);
    if (layout && key === layoutKey) {
      pending = null;
      return layout;
    }
    const sliced = !cacheFailed && (typeof document !== "undefined" || typeof OffscreenCanvas === "function");
    if (!sliced) return adoptLayout(buildLayout(width, height, settings, mode), key);
    if (!pending || pending.key !== key) pending = { key, steps: buildLayoutSteps(width, height, settings, mode) };
    const start = nowMs();
    for (;;) {
      const result = pending.steps.next();
      if (result.done) return adoptLayout(result.value, key);
      if (nowMs() - start > BUILD_SLICE_MS) break;
    }
    return layout && layout.width === width && layout.height === height ? layout : null;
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

  function resolveBand(audioBands, key, level) {
    const value = audioBands ? audioBands[key] : undefined;
    return typeof value === "number" && Number.isFinite(value) ? clamp01(value) : level;
  }

  function follow(current, target, rates, delta) {
    const rate = target > current ? rates[0] : rates[1];
    return current + (target - current) * (1 - Math.exp(-rate * delta));
  }

  // Running average and spread; returns how far value sits above the
  // average in units of the spread (about 1 = a clear peak).
  function track(tracker, value, delta) {
    if (tracker.avg === null) tracker.avg = value;
    const deviation = value - tracker.avg;
    tracker.avg += deviation * (1 - Math.exp(-TRACK_AVERAGE_RATE * delta));
    tracker.spread += (Math.abs(deviation) - tracker.spread) * (1 - Math.exp(-TRACK_SPREAD_RATE * delta));
    tracker.spread = Math.max(tracker.floor, tracker.spread);
    return deviation / (tracker.spread * 2.2);
  }

  function updateAudio(delta, smoothedLevel, audioBands) {
    const level = clamp01(Number.isFinite(smoothedLevel) ? smoothedLevel : 0);
    const bass = resolveBand(audioBands, "bass", level);
    const mids = resolveBand(audioBands, "mids", level);
    const highs = resolveBand(audioBands, "highs", level);
    simTime += delta;

    energy = follow(energy, smoothstep(0.03, 0.6, level), ENERGY_RATES, delta);
    bands.bass = follow(bands.bass, bass, BAND_RATES.bass, delta);
    bands.mids = follow(bands.mids, mids, BAND_RATES.mids, delta);
    bands.highs = follow(bands.highs, highs, BAND_RATES.highs, delta);

    audible = smoothstep(0.02, 0.08, level);
    const relLevel = track(trackers.level, level, delta);
    relBassNow = track(trackers.bass, bass, delta) * audible;
    const relMids = track(trackers.mids, mids, delta);
    const relHighs = track(trackers.highs, highs, delta);
    envelopes.bass = follow(envelopes.bass, clamp01(relBassNow), ENVELOPE_RATES.bass, delta);
    envelopes.mids = follow(envelopes.mids, clamp01(0.5 + 0.5 * relMids) * audible, ENVELOPE_RATES.mids, delta);
    envelopes.highs = follow(envelopes.highs, clamp01(relHighs) * audible, ENVELOPE_RATES.highs, delta);
    envelopes.swell = follow(envelopes.swell, clamp01(0.5 + 0.5 * relLevel), ENVELOPE_RATES.swell, delta);

    sparkle *= Math.exp(-SPARKLE_DECAY_RATE * delta);
    if (sparkle < 1e-4) sparkle = 0;
    if (envelopes.highs < SPARKLE_REARM) sparkleArmed = true;
    if (sparkleArmed && envelopes.highs > SPARKLE_TRIGGER && simTime - lastSparkleAt >= SPARKLE_COOLDOWN) {
      sparkleArmed = false;
      lastSparkleAt = simTime;
      sparkle = Math.max(sparkle, 0.5 + 0.5 * envelopes.highs);
    }
  }

  function visibleEnd() {
    return Math.min(1, growth + SURGE_SPAN * surge);
  }

  function launchPulse(strength) {
    let slot = pulses.find((pulse) => !pulse.active);
    if (!slot) {
      slot = pulses.reduce((farthest, pulse) => (pulse.front > farthest.front ? pulse : farthest), pulses[0]);
    }
    slot.active = true;
    slot.front = 0;
    slot.speed = (Math.max(MIN_PULSE_SPAN, visibleEnd()) / PULSE_TIME) * (0.92 + 0.16 * random());
    slot.strength = clamp01(strength);
    pulsesLaunched += 1;
  }

  function updateFrost(delta, react, expansion) {
    const drive = clamp01(expansion * (GROWTH_SHARE * energy * react + SWELL_SHARE * (envelopes.swell - 0.5) * audible));
    const target = IDLE_GROWTH + (1 - IDLE_GROWTH) * drive;
    const previous = growth;
    growth = follow(growth, target, GROWTH_RATES, delta);

    if (relBassNow < BEAT_REARM) beatArmed = true;
    if (beatArmed && audible > 0.5 && relBassNow * react > BEAT_TRIGGER && simTime - lastBeatAt >= BEAT_COOLDOWN) {
      beatArmed = false;
      lastBeatAt = simTime;
      beats += 1;
      const strength = clamp01(0.55 + 0.45 * (relBassNow * react - BEAT_TRIGGER));
      surgeTarget = Math.max(surgeTarget, strength * clamp(expansion, 0.5, 1.4));
      surgeHold = SURGE_HOLD;
      flash = Math.max(flash, strength);
      growth = Math.min(1, growth + BEAT_GROWTH * strength * expansion);
      launchPulse(strength);
    }
    if (surgeHold > 0) surgeHold -= delta;
    else surgeTarget *= Math.exp(-SURGE_TARGET_DECAY * delta);
    if (surgeTarget < 1e-4) surgeTarget = 0;
    surge = follow(surge, surgeTarget, SURGE_RATES, delta);
    flash *= Math.exp(-FLASH_DECAY * delta);
    if (flash < 1e-4) flash = 0;
    growthVelocity = (growth - previous) / delta;

    // Silence still sends a faint light through the ice now and then.
    nextAmbientPulse -= delta;
    if (nextAmbientPulse <= 0) {
      launchPulse(0.3 + 0.1 * random());
      nextAmbientPulse = lerp(AMBIENT_PULSE_GAP, random());
    }

    const end = visibleEnd();
    for (const pulse of pulses) {
      if (!pulse.active) continue;
      pulse.front += pulse.speed * delta;
      if (pulse.front - PULSE_TAIL > end) pulse.active = false;
    }
  }

  // --- Styles -----------------------------------------------------------------

  function getStyles(palette, glow, budget) {
    const key = `${palette.haze}|${palette.vein}|${palette.light}|${glow}|${budget.halos.length}`;
    if (key === styleCacheKey) return styleCacheValue;
    const glowAlpha = Math.pow(glow, 0.8);
    styleCacheKey = key;
    styleCacheValue = {
      key,
      haze: palette.haze,
      halo: rgb(mix(palette.vein, palette.haze, 0.3)),
      haloPasses: budget.halos.map((pass) => ({ width: pass.width * (0.8 + 0.2 * glow), alpha: pass.alpha * glowAlpha })),
      cores: CORE_LIGHT.map((tones) => tones.map((t) => rgb(mix(palette.vein, palette.light, t)))),
      light: rgb(mix(palette.light, WHITE, 0.35)),
      glint: rgb(mix(palette.light, WHITE, 0.6)),
      hazeAlpha: Math.min(0.06, 0.04 * Math.pow(glow, 0.7))
    };
    return styleCacheValue;
  }

  // --- Drawing --------------------------------------------------------------

  // Adds the part of each group segment in [lo, hi) whose reveal value lies
  // in the window [wa, wb].
  function traceGroup(context, group, lo, hi, wa, wb) {
    const { X1, Y1, X2, Y2, T0, T1 } = group;
    let added = 0;
    for (let i = lo; i < hi; i++) {
      const t0 = T0[i];
      const t1 = T1[i];
      if (t0 >= wb || t1 < wa) continue;
      const span = t1 - t0;
      let f0 = 0;
      let f1 = 1;
      if (span > 1e-9) {
        if (t0 < wa) f0 = (wa - t0) / span;
        if (t1 > wb) f1 = (wb - t0) / span;
      }
      if (f1 - f0 < 1e-3) continue;
      const x1 = X1[i];
      const y1 = Y1[i];
      const dx = X2[i] - x1;
      const dy = Y2[i] - y1;
      context.moveTo(x1 + dx * f0, y1 + dy * f0);
      context.lineTo(x1 + dx * f1, y1 + dy * f1);
      added += 1;
    }
    return added;
  }

  // Index range of a group that can hold segments revealed in [wa, wb].
  function windowRange(group, wa, wb, minIndex = 0) {
    const lo = Math.max(minIndex, wa === -Infinity ? 0 : upperBound(group.T1, wa - 1e-7));
    const hi = wb >= 1 ? group.T1.length : upperBound(group.T1, wb + group.maxSpan);
    return [lo, hi];
  }

  function strokeGroup(context, group, wa, wb, minIndex, maxIndex) {
    let [lo, hi] = windowRange(group, wa, wb, minIndex);
    if (maxIndex !== undefined) hi = Math.min(hi, maxIndex);
    if (hi <= lo) return 0;
    context.beginPath();
    const added = traceGroup(context, group, lo, hi, wa, wb);
    if (added > 0) context.stroke();
    stroked += added;
    return added;
  }

  // The frost body (halos then crisp crystals) for reveal window [wa, wb],
  // limited to group indices [band b0 end, band b1 end) when bands are given.
  function drawBody(context, L, styles, alpha, wa, wb, b0, b1) {
    const lineScale = L.lineScale;
    const range = (group) => [b0 === undefined ? 0 : group.bandIndex[b0], b1 === undefined ? undefined : group.bandIndex[b1]];
    context.strokeStyle = styles.halo;
    for (const pass of styles.haloPasses) {
      for (const group of L.groups) {
        if (group.cls === BARB) continue;
        context.lineWidth = CLASS_WIDTH[group.cls] * lineScale * pass.width;
        context.globalAlpha = clamp01(pass.alpha * CLASS_ALPHA[group.cls] * TONE_ALPHA[group.tone] * alpha);
        const [lo, hi] = range(group);
        strokeGroup(context, group, wa, wb, lo, hi);
      }
    }
    for (const group of L.groups) {
      context.strokeStyle = styles.cores[group.cls][group.tone];
      context.lineWidth = CLASS_WIDTH[group.cls] * lineScale;
      context.globalAlpha = clamp01(CLASS_ALPHA[group.cls] * TONE_ALPHA[group.tone] * alpha);
      const [lo, hi] = range(group);
      strokeGroup(context, group, wa, wb, lo, hi);
    }
  }

  function drawFringe(context, L, styles, alpha) {
    const data = L.fringe;
    if (data.length === 0) return;
    context.strokeStyle = styles.cores[FRINGE][0];
    context.lineWidth = CLASS_WIDTH[FRINGE] * L.lineScale;
    context.globalAlpha = clamp01(CLASS_ALPHA[FRINGE] * alpha);
    context.beginPath();
    for (let i = 0; i < data.length; i += 4) {
      context.moveTo(data[i], data[i + 1]);
      context.lineTo(data[i + 2], data[i + 3]);
    }
    context.stroke();
  }

  // Faint frozen haze behind the deeper sites: patches whose band is in
  // [b0, b1), or (no bands) whose reveal value is below g.
  function drawHaze(context, L, styles, alpha, b0, b1, g) {
    const data = L.patches;
    for (let i = 0, j = 0; i < data.length; i += PATCH_STRIDE, j++) {
      if (b0 !== undefined ? (L.patchBand[j] < b0 || L.patchBand[j] >= b1) : data[i + 4] > g) continue;
      const x = data[i];
      const y = data[i + 1];
      const r = data[i + 2];
      const gradient = context.createRadialGradient(x, y, 0, x, y, r);
      gradient.addColorStop(0, rgba(styles.haze, 1));
      gradient.addColorStop(0.45, rgba(styles.haze, 0.4));
      gradient.addColorStop(1, rgba(styles.haze, 0));
      context.fillStyle = gradient;
      context.globalAlpha = clamp01(styles.hazeAlpha * data[i + 3] * alpha);
      context.beginPath();
      context.rect(Math.max(0, x - r), Math.max(0, y - r), Math.min(L.width, x + r) - Math.max(0, x - r), Math.min(L.height, y + r) - Math.max(0, y - r));
      context.fill();
    }
  }

  // --- Bitmap cache -------------------------------------------------------------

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

  function deviceScaleOf(context) {
    if (typeof context.getTransform === "function") {
      try {
        const m = context.getTransform();
        const s = m ? Math.hypot(m.a, m.b) : NaN;
        if (Number.isFinite(s) && s > 0.25) return Math.min(4, s);
      } catch (error) {
        return 1;
      }
    }
    return 1;
  }

  function makeSurface(previous, W, H) {
    const canvas = previous ? previous.canvas : createCanvas(W, H);
    const ctx = canvas && typeof canvas.getContext === "function" ? canvas.getContext("2d") : null;
    if (!ctx) return null;
    if (canvas.width !== W) canvas.width = W;
    if (canvas.height !== H) canvas.height = H;
    return { canvas, ctx };
  }

  function resetSurface(surface, c) {
    const ctx = surface.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, c.W, c.H);
    ctx.setTransform(c.ds, 0, 0, c.ds, 0, 0);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.shadowBlur = 0;
  }

  function bake(surface, c, L, styles, b0, b1) {
    if (b1 <= b0) return;
    const before = stroked;
    const ctx = surface.ctx;
    ctx.setTransform(c.ds, 0, 0, c.ds, 0, 0);
    drawHaze(ctx, L, styles, 1, b0, b1);
    drawBody(ctx, L, styles, 1, -Infinity, Infinity, b0, b1);
    ctx.globalAlpha = 1;
    stroked = before;
    bakes += 1;
  }

  // Edge strips (device px, no overlaps) that hold all the frost.
  function computeStrips(L, ds, W, H) {
    const R = Math.min(Math.ceil((L.maxReach + 8 * L.scale) * ds), Math.floor(Math.min(W, H) / 2));
    const { top, bottom, left, right } = L.active;
    const strips = [];
    if (top) strips.push([0, 0, W, R]);
    if (bottom) strips.push([0, H - R, W, R]);
    const y0 = top ? R : 0;
    const y1 = bottom ? H - R : H;
    if (left && y1 > y0) strips.push([0, y0, R, y1 - y0]);
    if (right && y1 > y0) strips.push([W - R, y0, R, y1 - y0]);
    return strips;
  }

  function getCache(context, L, styles) {
    if (cacheFailed) return null;
    const ds = deviceScaleOf(context);
    const W = Math.max(1, Math.ceil(L.width * ds));
    const H = Math.max(1, Math.ceil(L.height * ds));
    const key = `${layoutKey}|${styles.key}|${W}x${H}|${ds}`;
    if (cache && cache.key === key) return cache;
    const base = makeSurface(cache && cache.base, W, H);
    const lower = base ? makeSurface(cache && cache.lower, W, H) : null;
    if (!base || !lower) {
      cacheFailed = true;
      cache = null;
      return null;
    }
    cache = { key, ds, W, H, base, lower, bB: 0, bL: 0, lowerReady: false, strips: computeStrips(L, ds, W, H) };
    resetSurface(base, cache);
    drawFringe(base.ctx, L, styles, 1);
    base.ctx.globalAlpha = 1;
    rebuilds += 1;
    return cache;
  }

  // Keep base = bands [0, bB) fully grown, with lower = [0, bL) a few bands
  // behind as a checkpoint. At most one band is baked per frame (anything
  // above bB is drawn live meanwhile), so growth never causes a long frame.
  // Thawing copies the checkpoint back; if the frost thaws past the
  // checkpoint, the checkpoint is rebuilt a band per frame first.
  function syncCache(c, L, styles, g) {
    const want = clamp(Math.floor(g * BANDS + 1e-6), 0, BANDS);
    const checkpoint = Math.max(0, want - CHECKPOINT_BANDS);
    if (!c.lowerReady && want <= c.bB) {
      // The checkpoint is set up on a frame with no other baking to do.
      resetSurface(c.lower, c);
      drawFringe(c.lower.ctx, L, styles, 1);
      c.lower.ctx.globalAlpha = 1;
      c.lowerReady = true;
      c.bL = 0;
      return;
    }
    if (c.lowerReady && want < c.bB - 1 && c.bL <= want && c.bL >= checkpoint - 1) {
      const ctx = c.base.ctx;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = 1;
      ctx.clearRect(0, 0, c.W, c.H);
      ctx.drawImage(c.lower.canvas, 0, 0);
      c.bB = c.bL;
      rebuilds += 1;
      return;
    }
    if (c.lowerReady && c.bL > want) {
      resetSurface(c.lower, c);
      drawFringe(c.lower.ctx, L, styles, 1);
      c.bL = 0;
      return;
    }
    if (want > c.bB) {
      const next = Math.min(want, c.bB + BAKES_PER_FRAME);
      bake(c.base, c, L, styles, c.bB, next);
      c.bB = next;
      return;
    }
    const target = Math.max(0, Math.min(c.bB, want) - CHECKPOINT_BANDS);
    if (c.lowerReady && c.bL < target) {
      bake(c.lower, c, L, styles, c.bL, c.bL + 1);
      c.bL += 1;
    }
  }

  function blit(context, c, alpha) {
    context.globalAlpha = clamp01(alpha);
    for (const [sx, sy, sw, sh] of c.strips) {
      context.drawImage(c.base.canvas, sx, sy, sw, sh, sx / c.ds, sy / c.ds, sw / c.ds, sh / c.ds);
    }
  }

  // --- Live layers ----------------------------------------------------------

  function strokeLight(context, L, wa, wb, widthScale, alpha, classes) {
    for (const group of L.groups) {
      if (!classes.includes(group.cls)) continue;
      context.lineWidth = CLASS_WIDTH[group.cls] * L.lineScale * widthScale;
      context.globalAlpha = clamp01(alpha * TONE_ALPHA[group.tone]);
      strokeGroup(context, group, wa, wb, 0);
    }
  }

  // The growing front glints, and on a beat the frost flares out ahead of
  // it, fading back as the surge passes.
  function drawFront(context, frame) {
    const { layout: L, styles } = frame;
    context.strokeStyle = styles.light;
    if (frame.frontAlpha > 0.02) {
      strokeLight(context, L, growth - FRONT_SPAN, growth, 1, frame.frontAlpha, [STEM]);
    }
    const end = visibleEnd();
    if (end > growth + 1e-4 && frame.surgeAlpha > 0.02) {
      strokeLight(context, L, growth, end, 1.1, frame.surgeAlpha, [STEM]);
    }
  }

  // Light running out through the crystals from the frame.
  function drawPulses(context, frame) {
    const { layout: L, styles } = frame;
    const end = visibleEnd();
    context.strokeStyle = styles.light;
    let drawn = 0;
    for (const pulse of pulses) {
      if (!pulse.active || drawn >= L.budget.maxPulses) continue;
      const fade = pulse.strength * (1 - smoothstep(end * 0.85, end + PULSE_TAIL, pulse.front));
      if (fade < 0.02) continue;
      drawn += 1;
      const head = Math.min(end, pulse.front);
      const tail = pulse.front - PULSE_TAIL;
      const neck = pulse.front - PULSE_TAIL * 0.35;
      // The light runs along the ribs (the bloom lights the side branches).
      if (L.budget.pulseHalo) {
        strokeLight(context, L, tail, head, 3.6, 0.18 * fade * frame.glowAlpha, [STEM]);
      }
      strokeLight(context, L, neck, head, 1.6, 0.9 * fade, [STEM]);
    }
  }

  // 4-point crystalline highlight.
  function addSparkle(context, x, y, radius) {
    const w = radius * 0.18;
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

  const glintBuckets = Array.from({ length: GLINT_BUCKETS }, () => []);

  // Tips, forks and meeting points: a slow twinkle, treble shimmer, a flash
  // where the light passes, and glints along the front on a beat.
  function drawGlints(context, frame) {
    const L = frame.layout;
    const glints = L.glints;
    const end = visibleEnd();
    for (const bucket of glintBuckets) bucket.length = 0;
    for (let i = 0; i < glints.length; i += GLINT_STRIDE) {
      const t = glints[i + 2];
      if (t > end) continue;
      const kind = glints[i + 3];
      const seed = glints[i + 4];
      const seed2 = glints[i + 5];
      const twinkle = Math.pow(0.5 + 0.5 * Math.sin(simTime * (0.5 + 0.9 * seed) + seed * 40), 8);
      let lit = 0;
      for (const pulse of pulses) {
        if (!pulse.active) continue;
        const offset = Math.abs(pulse.front - t);
        if (offset < PULSE_TAIL) lit = Math.max(lit, pulse.strength * (1 - offset / PULSE_TAIL));
      }
      const atFront = end - t < 0.03 ? 1 - (end - t) / 0.03 : 0;
      const intensity = clamp01(
        0.12 * twinkle * (kind === 0 ? 0.6 : 1) +
        frame.shimmer * 0.5 * (seed2 > 0.4 ? 1 : 0.3) * (0.6 + 0.4 * Math.sin(simTime * 9 * (0.6 + seed) + seed2 * 20)) +
        sparkle * 0.4 * (seed2 > 0.55 ? 1 : 0) +
        0.6 * lit +
        0.5 * (surge + 0.5 * flash) * atFront * (seed2 > 0.3 ? 1 : 0)
      );
      if (intensity < frame.glintThreshold) continue;
      const radius = (0.9 + 1.0 * seed) * L.lineScale * (0.7 + 0.6 * intensity);
      glintBuckets[Math.min(GLINT_BUCKETS - 1, Math.floor(intensity * GLINT_BUCKETS))].push(glints[i], glints[i + 1], radius);
    }
    // Brightest first, up to the per-frame cap.
    let budget = frame.maxGlints * 3;
    for (let index = GLINT_BUCKETS - 1; index >= 0; index--) {
      const bucket = glintBuckets[index];
      if (bucket.length > budget) bucket.length = budget;
      budget -= bucket.length;
    }
    context.fillStyle = frame.styles.glint;
    glintBuckets.forEach((items, index) => {
      if (items.length === 0) return;
      const alpha = ((index + 1) / GLINT_BUCKETS) * frame.glintAlpha;
      if (L.budget.softGlints && index >= GLINT_BUCKETS - 3) {
        context.globalAlpha = alpha * 0.25;
        context.beginPath();
        for (let i = 0; i < items.length; i += 3) addSparkle(context, items[i], items[i + 1], items[i + 2] * 1.9);
        context.fill();
      }
      context.globalAlpha = alpha;
      context.beginPath();
      for (let i = 0; i < items.length; i += 3) addSparkle(context, items[i], items[i + 1], items[i + 2]);
      context.fill();
    });
  }

  function drawFrostbite(options) {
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
    const L = ensureLayout(width, height, settings, mode);
    const react = getReactFactor(settings);
    const delta = getFrameDelta(time);
    if (delta > 0) {
      updateAudio(delta, smoothedLevel, audioBands);
      updateFrost(delta, react, getExpansionFactor(settings));
    }
    if (!L || L.empty) {
      return;
    }

    const palette = getFrostbitePalette(settings);
    const glow = getGlowFactor(settings);
    const styles = getStyles(palette, glow, L.budget);
    const beatGlow = clamp01((0.6 * envelopes.bass + 0.4 * surge) * react);
    const frame = {
      layout: L,
      styles,
      glowAlpha: Math.pow(glow, 0.8),
      body: clamp01(0.66 + 0.24 * beatGlow + 0.08 * energy + 0.04 * envelopes.mids),
      bloom: clamp01(0.9 * flash * Math.pow(glow, 0.6) * Math.sqrt(react)),
      frontAlpha: clamp01((0.18 + 0.5 * clamp01(growthVelocity / 0.08) + 0.35 * surge) * Math.pow(glow, 0.5)),
      surgeAlpha: clamp01(0.8 * surge * Math.pow(glow, 0.4)),
      shimmer: clamp01((0.15 * bands.highs + 1.0 * envelopes.highs + 0.6 * sparkle) * react),
      glintAlpha: clamp01(0.7 * Math.pow(glow, 0.4)),
      glintThreshold: mode === "performance" ? 0.18 : 0.11,
      maxGlints: MAX_GLINTS_DRAWN[mode]
    };

    context.save();
    context.shadowBlur = 0;
    context.shadowColor = "transparent";

    const c = getCache(context, L, styles);
    // Hairlines on screen use butt caps (cheaper to rasterize than round
    // caps, and identical at this width); the bitmap keeps round caps.
    context.lineCap = c ? "butt" : "round";
    context.lineJoin = "round";
    stroked = 0;
    if (c) {
      // Grown frost from the bitmap; only the bands still growing are live.
      syncCache(c, L, styles, growth);
      blit(context, c, frame.body);
      if (frame.bloom > 0.01) {
        context.globalCompositeOperation = "lighter";
        blit(context, c, frame.bloom);
        context.globalCompositeOperation = "source-over";
      }
      for (const group of L.groups) group.liveFrom = group.bandIndex[c.bB];
      drawLiveBody(context, L, styles, frame.body, growth);
    } else {
      // No offscreen canvas: stroke everything that is grown.
      const body = clamp01(frame.body + 0.2 * flash);
      drawHaze(context, L, styles, body, undefined, undefined, growth);
      drawFringe(context, L, styles, body);
      drawBody(context, L, styles, body, -Infinity, growth);
    }
    drawFront(context, frame);
    drawPulses(context, frame);
    drawGlints(context, frame);

    context.globalCompositeOperation = "source-over";
    context.globalAlpha = 1;
    context.shadowBlur = 0;
    context.restore();
  }

  // Segments above the baked bands that are partly or fully grown: crisp
  // ribs and side branches only. Halos and barbs appear when their (thin)
  // band is baked a frame or two later, which keeps the live work tiny.
  function drawLiveBody(context, L, styles, alpha, g) {
    const lineScale = L.lineScale;
    for (const group of L.groups) {
      if (group.cls === BARB) continue;
      context.strokeStyle = styles.cores[group.cls][group.tone];
      context.lineWidth = CLASS_WIDTH[group.cls] * lineScale;
      context.globalAlpha = clamp01(CLASS_ALPHA[group.cls] * TONE_ALPHA[group.tone] * alpha);
      strokeGroup(context, group, -Infinity, g, group.liveFrom);
    }
  }

  // Read-only diagnostics (used by tests).
  function getFrostbiteSnapshot() {
    return {
      energy,
      bass: bands.bass,
      mids: bands.mids,
      highs: bands.highs,
      envelopes: { ...envelopes },
      growth,
      idleGrowth: IDLE_GROWTH,
      visible: visibleEnd(),
      surge,
      flash,
      sparkle,
      simTime,
      beats,
      maxReach: layout ? layout.maxReach : 0,
      pulses: pulses.filter((pulse) => pulse.active).map((pulse) => ({ front: pulse.front, strength: pulse.strength })),
      pulsesLaunched,
      cached: Boolean(cache),
      building: Boolean(pending),
      bakedBands: cache ? cache.bB : 0,
      bakes,
      rebuilds,
      stroked
    };
  }

  // Frost summary for a configuration (used by tests and the preview).
  function getFrostbiteLayout(settings = {}, width = 1920, height = 1080, performanceMode = "balanced") {
    const mode = BUDGETS[performanceMode] ? performanceMode : "balanced";
    const summary = buildLayout(width, height, settings, mode);
    const S = summary.raw;
    const segs = [];
    for (let i = 0; i < summary.segmentCount; i++) {
      segs.push({
        x1: S.x1[i], y1: S.y1[i], x2: S.x2[i], y2: S.y2[i],
        t0: summary.rawT0[i], t1: summary.rawT1[i],
        cls: S.cls[i], tone: S.tone[i], parent: S.parent[i], frond: S.frond[i]
      });
    }
    const fringe = [];
    for (let i = 0; i < summary.fringe.length; i += 4) {
      fringe.push({ x1: summary.fringe[i], y1: summary.fringe[i + 1], x2: summary.fringe[i + 2], y2: summary.fringe[i + 3] });
    }
    return {
      sites: summary.siteList.map((site) => ({ x: site.x, y: site.y, edge: site.edge, corner: site.corner, cold: site.c, depth: site.maxDepth })),
      fronds: summary.fronds,
      segments: summary.segmentCount,
      merges: summary.merges,
      glints: summary.glints.length / GLINT_STRIDE,
      maxReach: summary.maxReach,
      idleGrowth: IDLE_GROWTH,
      active: { ...summary.active },
      segs,
      fringe
    };
  }

  window.ParalineFrostbite = {
    getFrostbiteAudioMultiplier,
    getFrostbitePalette,
    getFrostbiteLayout,
    getFrostbiteSnapshot,
    drawFrostbite
  };
})();
