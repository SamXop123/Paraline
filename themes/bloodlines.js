(() => {
  const { clamp01, hexToRgb } = window.ParalineShared;

  // ============================================================================
  // Bloodlines: velvet-crimson liquid flowing through carved bronze channels
  // along the screen edges, after the Game of Thrones "Bloodlines" titles.
  //
  // Everything stays tucked along the frame: channels and their glow live
  // within ~80 px of an edge (at 1080p) and sweep around corners within
  // ~175 px, so the center of the screen is always clear.
  //
  // Geometry: each run of active edges follows a rounded-rectangle track.
  // Channels along it (primaries plus tributaries that fork off and merge
  // back) are Catmull-Rom anchors converted to cubic Bezier segments, sampled
  // once into Float32Array polylines with cumulative arc length and flow phase.
  // The layout is cached per size / edgeMode / density / suppression /
  // mirroring / performance mode / panoramic offset, so frames only animate.
  //
  // Passes (all vector, zero shadowBlur), back to front:
  //   1. recessed edge haze and corner pools (soft gradients)
  //   2. whisper-faint astrolabe arcs and ticks in the corners
  //   3. carved channel beds, then flowing streams: soft halos, a velvet
  //      crimson core, and a molten-gold filament on each stream's crest
  //   4. antique-gold specular sparks on treble transients
  //
  // Audio (audioBands, or smoothedLevel for any missing band):
  //   overall level -> liquid fullness: a slow ruby current when quiet,
  //                    tributaries fill and glow richer as music swells
  //   bass beats    -> a crimson-gold heartbeat surge racing through the
  //                    channels and a calm bloom of the edge glow
  //   mids          -> flow velocity and astrolabe drift
  //   highs         -> gold sparks at channel forks and stream crests
  // ============================================================================

  const WHITE = [255, 255, 255];

  // Each palette is [channel shadow / base, stream core, highlight / spark].
  const HEX_PALETTES = {
    bloodline: ["#580c17", "#be123c", "#f59e0b"],
    winterBlood: ["#bae6fd", "#9f1239", "#e2e8f0"],
    wildfire: ["#064e3b", "#10b981", "#fde047"],
    obsidianGold: ["#451a03", "#d97706", "#fef08a"]
  };
  const PALETTES = Object.fromEntries(
    Object.entries(HEX_PALETTES).map(([key, colors]) => [key, colors.map(hexToRgb)])
  );

  const EDGE_MODES = new Set(["bottom", "sides", "perimeter"]);
  // Travel order around the track (counter-clockwise on screen): along the
  // bottom left-to-right, up the right side, along the top right-to-left,
  // down the left side. CORNER_AFTER[i] joins EDGE_ORDER[i] to the next edge.
  const EDGE_ORDER = ["bottom", "right", "top", "left"];
  const CORNER_AFTER = ["bottomRight", "topRight", "topLeft", "bottomLeft"];
  const CORNERS = {
    bottomRight: { h: "right", v: "bottom", quadrant: -Math.PI },
    topRight: { h: "right", v: "top", quadrant: Math.PI / 2 },
    topLeft: { h: "left", v: "top", quadrant: 0 },
    bottomLeft: { h: "left", v: "bottom", quadrant: -Math.PI / 2 }
  };

  // Geometry in px at 1080p (scaled with the shorter screen side).
  const CORNER_RADIUS = 110;
  const CORNER_TAIL = 40;            // a run sweeps this far onto an inactive edge
  const SEAM_OVERSHOOT = 24;         // flush runs continue past a suppressed seam
  const ANCHOR_SPACING = 24;
  const SAMPLES_PER_SEGMENT = 3;
  const PRIMARY_INSETS = [14, 27, 40];
  const UNDULATION = 4;
  const WAVE_A = 520;
  const WAVE_B = 230;
  const TRIBUTARY_SPACING = 430;
  const TRIBUTARY_LENGTH = [170, 300];
  const TRIBUTARY_BULGE = [16, 24];
  const HAZE_DEPTH = 80;
  const POOL_RADIUS = 165;
  const ASTROLABE_RINGS = [74, 98, 122, 146];
  const TICK_LENGTH = 4;
  const STREAM_SPACING = 340;
  const BASE_SEED = 0x6b1d3a57;

  // Opacity / width ranges.
  const AURA_ALPHA = [0.03, 0.14];
  const ASTRO_ALPHA = [0.05, 0.14];
  const ASTRO_WIDTH = [0.6, 0.9];
  const BED_ALPHA = [0.06, 0.16];
  const BED_WIDTH = [2.6, 3.6];
  const CORE_ALPHA = [0.45, 0.75];
  const CORE_TAIL_RATIO = 0.6;       // the trailing part of a stream is deeper ruby
  const CORE_WIDTH = [0.9, 1.9];
  const CREST_ALPHA = [0.22, 0.55];
  const CREST_WIDTH = [0.5, 0.9];
  const GLINT_ALPHA = [0.12, 0.75];
  const GLINT_RADIUS = [1.0, 2.4];

  const BUDGETS = {
    quality: {
      primaries: 2,
      maxPrimaries: 3,
      tributarySpacing: 1,
      rings: 4,
      ticks: true,
      halos: [
        { width: [7, 12], alpha: [0.05, 0.1] },
        { width: [3.5, 6], alpha: [0.07, 0.15] }
      ],
      sparks: 1
    },
    balanced: {
      primaries: 2,
      maxPrimaries: 3,
      tributarySpacing: 1.6,
      rings: 3,
      ticks: false,
      halos: [
        { width: [7, 11], alpha: [0.05, 0.1] },
        { width: [3.5, 5.5], alpha: [0.07, 0.15] }
      ],
      sparks: 0.75
    },
    performance: {
      primaries: 1,
      maxPrimaries: 2,
      tributarySpacing: 0,
      rings: 0,
      ticks: false,
      halos: [
        { width: [4.5, 8], alpha: [0.07, 0.15] }
      ],
      sparks: 0.45
    }
  };

  const DENSITY_FACTORS = { low: 0.7, medium: 1, high: 1.35 };
  const MOTION_FACTORS = { calm: 0.55, balanced: 1, energetic: 1.6 };
  const GLOW_FACTORS = { soft: 0.7, medium: 1, strong: 1.35 };

  // Timing and audio response.
  const DEFAULT_FRAME_DELTA = 1 / 60;
  const MAX_FRAME_DELTA = 0.05;
  const MIN_FRAME_DELTA = 0.001;
  const FULLNESS_ATTACK_RATE = 1.5;
  const FULLNESS_RELEASE_RATE = 0.45;
  const BAND_ATTACK_RATE = 18;
  const BAND_RELEASE_RATE = 6;
  const FLOW_SPEED = 46;             // px/s at 1080p, balanced, mids 0.5 -> ~50 px/s
  const ROTATION_SPEED = 0.018;      // rad/s: about one degree per second

  // Bass beat detection (same approach as the other v3.0 themes).
  const BASS_AVERAGE_RATE = 1.4;
  const BEAT_THRESHOLD_SCALE = 1.22;
  const BEAT_THRESHOLD_OFFSET = 0.035;
  const BEAT_MIN_RISE_RATE = 0.9;
  const BEAT_COOLDOWN = 0.18;
  const BLOOM_ATTACK_RATE = 7;
  const BLOOM_RELEASE_RATE = 1.6;
  const BLOOM_TARGET_DECAY = 1.8;
  const SURGE_DURATION = 1.5;        // seconds for a heartbeat to reach the ends
  const SURGE_BAND = 70;             // half-width of the surge front (px)
  const MAX_SURGES = 3;

  // Treble transient sparks.
  const HIGHS_AVERAGE_RATE = 3;
  const SPARKLE_MIN_ONSET = 0.02;
  const SPARKLE_MIN_RISE_RATE = 0.6;
  const SPARKLE_COOLDOWN = 0.07;
  const SPARKLE_DECAY_RATE = 9;
  const MAX_SPARKS = 40;

  let layout = null;
  let layoutKey = "";

  let lastTime = null;
  let simTime = 0;
  let fullness = 0;
  const bandLevels = { bass: 0, mids: 0, highs: 0 };
  let flowSpeed = 0;
  let flowPos = 0;
  let rotation = 0;
  let bassAverage = null;
  let lastBass = 0;
  let lastBeatAt = -Infinity;
  let bloomTarget = 0;
  let bloom = 0;
  let highsAverage = null;
  let lastHighs = 0;
  let lastSparkleAt = -Infinity;
  let sparkle = 0;
  let pendingSparks = 0;
  let rngState = BASE_SEED;
  const surges = Array.from({ length: MAX_SURGES }, () => ({ active: false, progress: 0, strength: 0 }));
  const sparks = Array.from({ length: MAX_SPARKS }, () => ({
    active: false, x: 0, y: 0, age: 0, life: 1, radius: 1, peak: 0
  }));

  let paletteCacheKey = null;
  let paletteCacheValue = null;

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

  // Deterministic PRNG (mulberry32).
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

  // --- Settings -------------------------------------------------------------

  function getBloodlinesAudioMultiplier(settings = {}) {
    if (settings.sensitivity === "custom" && Number.isFinite(settings.customSensitivity)) {
      return 3.0 * clamp(settings.customSensitivity / 30, 0.05, 3.4);
    }
    if (settings.sensitivity === "low") return 2.2;
    if (settings.sensitivity === "high") return 4.2;
    return 3.0;
  }

  // Density Gap slider (customGap 2-30): higher gap = sparser channels; 7 = medium.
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

  // [base, core, highlight]. Custom: invalid entries are dropped. One valid
  // color becomes a darkened base, itself as core and a lightened highlight;
  // two valid colors are base and core with a lightened highlight; none ->
  // bloodline.
  function getBloodlinesPalette(settings = {}) {
    if (settings.colorStyle !== "custom") {
      return PALETTES[settings.colorStyle] || PALETTES.bloodline;
    }
    const key = JSON.stringify(settings.customColors);
    if (key === paletteCacheKey) {
      return paletteCacheValue;
    }
    const valid = Array.isArray(settings.customColors)
      ? settings.customColors.map((value) => (typeof value === "string" ? hexToRgb(value) : null)).filter(Boolean)
      : [];
    let palette = PALETTES.bloodline;
    if (valid.length === 1) {
      palette = [mix(valid[0], [0, 0, 0], 0.55), valid[0], mix(valid[0], WHITE, 0.45)];
    } else if (valid.length === 2) {
      palette = [valid[0], valid[1], mix(valid[1], WHITE, 0.45)];
    } else if (valid.length >= 3) {
      palette = valid.slice(0, 3);
    }
    paletteCacheKey = key;
    paletteCacheValue = palette;
    return palette;
  }

  // --- Layout ---------------------------------------------------------------

  function getPanoramicOffset(settings) {
    const panoramic = settings.panoramic || {};
    if (Number.isFinite(panoramic.xOffset)) return panoramic.xOffset;
    return Number.isFinite(settings.xOffset) ? settings.xOffset : 0;
  }

  function mirrorSide(side) {
    if (side === "left") return "right";
    if (side === "right") return "left";
    return side;
  }

  // Edges carrying channels, in screen space.
  function getActiveScreenEdges(mode, suppressed) {
    const bothSides = Boolean(suppressed.left && suppressed.right);
    if (mode === "bottom") {
      return suppressed.bottom ? [] : ["bottom"];
    }
    if (mode === "sides") {
      // A single suppressed side seam is skipped; the center display of three
      // keeps both sides (Side Bars / Side Braids behavior).
      return ["right", "left"].filter((side) => !suppressed[side] || bothSides);
    }
    return EDGE_ORDER.filter((edge) => !suppressed[edge]);
  }

  // A corner touching a suppressed seam is skipped, unless both opposite
  // seams on that axis are suppressed (center display of three).
  function isCornerVisible(id, suppressed) {
    const corner = CORNERS[id];
    const horizontalSeam = suppressed[corner.h] && !(suppressed.left && suppressed.right);
    const verticalSeam = suppressed[corner.v] && !(suppressed.top && suppressed.bottom);
    return !horizontalSeam && !verticalSeam;
  }

  function getLayoutKey(width, height, settings, mode) {
    const suppressed = settings.suppressedEdges || {};
    const suppression = ["left", "right", "top", "bottom"].map((edge) => (suppressed[edge] ? 1 : 0)).join("");
    const densityKey = settings.density === "custom" ? `custom${settings.customGap}` : String(settings.density || "medium");
    const edgeMode = EDGE_MODES.has(settings.edgeMode) ? settings.edgeMode : "bottom";
    return [
      `${Math.round(width)}x${Math.round(height)}`,
      edgeMode,
      densityKey,
      suppression,
      settings.isMirrored ? 1 : 0,
      mode,
      getPanoramicOffset(settings)
    ].join(":");
  }

  function createTrack(width, height, scale) {
    const radius = Math.min(CORNER_RADIUS * scale, Math.min(width, height) * 0.3);
    const straightLength = (index) => (index % 2 === 0 ? width : height) - radius * 2;
    const cornerLength = radius * Math.PI / 2;
    return {
      width,
      height,
      radius,
      straightLength,
      cornerLength,
      // Point at distance u along a straight piece, inset e from its edge.
      straight(index, u, e) {
        switch (EDGE_ORDER[index]) {
          case "bottom": return [radius + u, height - e];
          case "right": return [width - e, height - radius - u];
          case "top": return [width - radius - u, e];
          default: return [e, radius + u];
        }
      },
      // Point at distance u (measured at inset 0) around a corner, inset e.
      corner(index, u, e) {
        const r = radius - e;
        let cx;
        let cy;
        let theta;
        switch (CORNER_AFTER[index]) {
          case "bottomRight": cx = width - radius; cy = height - radius; theta = Math.PI / 2 - u / radius; break;
          case "topRight": cx = width - radius; cy = radius; theta = -u / radius; break;
          case "topLeft": cx = radius; cy = radius; theta = -Math.PI / 2 - u / radius; break;
          default: cx = radius; cy = height - radius; theta = Math.PI - u / radius; break;
        }
        return [cx + r * Math.cos(theta), cy + r * Math.sin(theta)];
      }
    };
  }

  // Splits the active edges into runs of pieces. Adjacent active edges are
  // joined through visible corners; a run's open end either sweeps around a
  // visible corner into a short tail, or runs flush past a suppressed seam.
  function buildRuns(track, activeEdges, cornerVisible, scale) {
    const active = EDGE_ORDER.map((edge) => activeEdges.includes(edge));
    const connected = (i) => active[i] && active[(i + 1) % 4] && cornerVisible[i];
    const straight = (index, u0, u1) => ({ type: "straight", index, u0, u1 });
    const corner = (index) => ({ type: "corner", index, u0: 0, u1: track.cornerLength });
    const extension = track.radius + SEAM_OVERSHOOT * scale;

    if ([0, 1, 2, 3].every(connected)) {
      const pieces = [];
      for (let i = 0; i < 4; i++) {
        pieces.push(straight(i, 0, track.straightLength(i)), corner(i));
      }
      return [{ pieces, closed: true }];
    }

    const runs = [];
    for (let i = 0; i < 4; i++) {
      if (!active[i] || connected((i + 3) % 4)) continue;
      const pieces = [];
      const before = (i + 3) % 4;
      let startU = 0;
      if (cornerVisible[before]) {
        const tail = Math.min(CORNER_TAIL * scale, track.straightLength(before));
        pieces.push(straight(before, track.straightLength(before) - tail, track.straightLength(before)), corner(before));
      } else {
        startU = -extension;
      }
      let j = i;
      for (let guard = 0; guard < 4; guard++) {
        if (connected(j)) {
          pieces.push(straight(j, startU, track.straightLength(j)), corner(j));
          startU = 0;
          j = (j + 1) % 4;
          continue;
        }
        if (cornerVisible[j]) {
          const next = (j + 1) % 4;
          const tail = Math.min(CORNER_TAIL * scale, track.straightLength(next));
          pieces.push(straight(j, startU, track.straightLength(j)), corner(j), straight(next, 0, tail));
        } else {
          pieces.push(straight(j, startU, track.straightLength(j) + extension));
        }
        break;
      }
      runs.push({ pieces, closed: false });
    }
    return runs;
  }

  // Run coordinate s (inset-independent) -> piece and local u.
  function prepareRun(run, track) {
    let s = 0;
    run.offsets = [];
    run.shift = 0;
    run.offsetSign = 0;
    for (const piece of run.pieces) {
      run.offsets.push(s);
      if (piece.type === "straight") {
        const edge = EDGE_ORDER[piece.index];
        // Flow phase follows screen x along the bottom (and -x along the top)
        // so a panoramic span lines up across displays.
        if (edge === "bottom" && run.offsetSign !== 1) {
          run.shift = track.radius + piece.u0 - s;
          run.offsetSign = 1;
        } else if (edge === "top" && run.offsetSign === 0) {
          run.shift = -(track.width - track.radius) + piece.u0 - s;
          run.offsetSign = -1;
        }
      }
      s += piece.u1 - piece.u0;
    }
    run.length = s;
    run.point = (sValue, e) => {
      let index = run.pieces.length - 1;
      for (let k = 1; k < run.pieces.length; k++) {
        if (sValue < run.offsets[k]) {
          index = k - 1;
          break;
        }
      }
      const piece = run.pieces[index];
      const u = piece.u0 + (sValue - run.offsets[index]);
      return piece.type === "straight" ? track.straight(piece.index, u, e) : track.corner(piece.index, u, e);
    };
    return run;
  }

  // Catmull-Rom through the anchors as cubic Bezier segments, sampled into
  // polylines. s (run coordinate) is interpolated linearly per segment.
  function sampleSpline(anchors, closed, endS) {
    const n = anchors.length;
    const segments = closed ? n : n - 1;
    const count = segments * SAMPLES_PER_SEGMENT + 1;
    const xs = new Float32Array(count);
    const ys = new Float32Array(count);
    const ss = new Float64Array(count);
    // Open ends use extrapolated phantom anchors, so evenly spaced anchors on
    // a straight edge give samples that are evenly spaced too (flow phase stays
    // in step with screen x right up to a seam).
    const at = (i) => {
      if (closed) return anchors[((i % n) + n) % n];
      if (i < 0) return { x: 2 * anchors[0].x - anchors[1].x, y: 2 * anchors[0].y - anchors[1].y };
      if (i > n - 1) return { x: 2 * anchors[n - 1].x - anchors[n - 2].x, y: 2 * anchors[n - 1].y - anchors[n - 2].y };
      return anchors[i];
    };
    let k = 0;
    for (let i = 0; i < segments; i++) {
      const p0 = at(i - 1);
      const p1 = at(i);
      const p2 = at(i + 1);
      const p3 = at(i + 2);
      const c1x = p1.x + (p2.x - p0.x) / 6;
      const c1y = p1.y + (p2.y - p0.y) / 6;
      const c2x = p2.x - (p3.x - p1.x) / 6;
      const c2y = p2.y - (p3.y - p1.y) / 6;
      const s1 = p1.s;
      const s2 = closed && i === n - 1 ? endS : p2.s;
      for (let j = 0; j < SAMPLES_PER_SEGMENT; j++) {
        const t = j / SAMPLES_PER_SEGMENT;
        const mt = 1 - t;
        xs[k] = mt * mt * mt * p1.x + 3 * mt * mt * t * c1x + 3 * mt * t * t * c2x + t * t * t * p2.x;
        ys[k] = mt * mt * mt * p1.y + 3 * mt * mt * t * c1y + 3 * mt * t * t * c2y + t * t * t * p2.y;
        ss[k] = s1 + (s2 - s1) * t;
        k += 1;
      }
    }
    const last = closed ? anchors[0] : anchors[n - 1];
    xs[k] = last.x;
    ys[k] = last.y;
    ss[k] = closed ? endS : last.s;
    return { xs, ys, ss };
  }

  function finishChannel(channel, sampled, run, frame) {
    const { xs, ys, ss } = sampled;
    const count = xs.length;
    const dist = new Float32Array(count);
    const phase = new Float64Array(count);
    for (let i = 0; i < count; i++) {
      if (i > 0) dist[i] = dist[i - 1] + Math.hypot(xs[i] - xs[i - 1], ys[i] - ys[i - 1]);
      phase[i] = ss[i] + run.shift + run.offsetSign * frame.xOffset;
    }
    // Mirror only after measuring, so arc lengths are unaffected.
    if (frame.mirrored) {
      for (let i = 0; i < count; i++) xs[i] = frame.width - xs[i];
    }
    channel.xs = xs;
    channel.ys = ys;
    channel.dist = dist;
    channel.phase = phase;
    channel.length = dist[count - 1];
    return channel;
  }

  function buildLayout(width, height, settings, mode) {
    const budget = BUDGETS[mode];
    const scale = clamp(Math.min(width, height) / 1080, 0.55, 1.5);
    const lineScale = clamp(Math.sqrt(Math.min(width, height) / 1080), 0.85, 1.3);
    const density = getDensityFactor(settings);
    const edgeMode = EDGE_MODES.has(settings.edgeMode) ? settings.edgeMode : "bottom";
    const mirrored = Boolean(settings.isMirrored);
    const rawSuppressed = settings.suppressedEdges || {};
    // Build unmirrored with the suppression mirrored, then flip x, so that
    // suppression always applies in screen space.
    const suppressed = mirrored
      ? { left: rawSuppressed.right, right: rawSuppressed.left, top: rawSuppressed.top, bottom: rawSuppressed.bottom }
      : rawSuppressed;
    const frame = { width, height, mirrored, xOffset: getPanoramicOffset(settings) };

    const track = createTrack(width, height, scale);
    const activeEdges = getActiveScreenEdges(edgeMode, suppressed);
    const cornerVisible = CORNER_AFTER.map((id) => isCornerVisible(id, suppressed));
    const runs = activeEdges.length ? buildRuns(track, activeEdges, cornerVisible, scale).map((run) => prepareRun(run, track)) : [];

    let primaryCount = budget.primaries + (density >= 1.2 ? 1 : 0) - (density <= 0.75 ? 1 : 0);
    primaryCount = clamp(primaryCount, 1, budget.maxPrimaries);

    const channels = [];
    const forks = [];
    const cornerIds = new Set();
    let streamSpacing = STREAM_SPACING * scale;

    runs.forEach((run, runIndex) => {
      const rng = createRng(BASE_SEED + 7919 * (runIndex + 1) + EDGE_ORDER.indexOf(EDGE_ORDER[run.pieces[0].index]) * 104729);
      for (const piece of run.pieces) {
        if (piece.type === "corner") cornerIds.add(CORNER_AFTER[piece.index]);
      }
      if (run.closed) {
        streamSpacing = run.length / Math.max(1, Math.round(run.length / (STREAM_SPACING * scale)));
      }

      // Undulation in global flow phase. Closed loops use whole waves per lap.
      const waveK = (wavelength) => {
        const k = (Math.PI * 2) / (wavelength * scale);
        if (!run.closed) return k;
        const laps = Math.max(1, Math.round(run.length * k / (Math.PI * 2)));
        return (Math.PI * 2 * laps) / run.length;
      };
      const k1 = waveK(WAVE_A);
      const k2 = waveK(WAVE_B);
      const globalPhase = (s) => s + run.shift + run.offsetSign * frame.xOffset;
      const primaryInset = (index, s) => {
        const g = globalPhase(s);
        const wave = 0.6 * Math.sin(k1 * g + index * 2.3 + 0.7) + 0.4 * Math.sin(k2 * g + index * 4.1 + 1.9);
        return (PRIMARY_INSETS[index] + UNDULATION * wave) * scale;
      };

      const anchorsFor = (s0, s1, inset, closed) => {
        const spacing = ANCHOR_SPACING * scale;
        const segments = closed ? Math.max(8, Math.round((s1 - s0) / spacing)) : Math.max(1, Math.ceil((s1 - s0) / spacing));
        const anchors = [];
        const last = closed ? segments - 1 : segments;
        for (let k = 0; k <= last; k++) {
          const s = s0 + ((s1 - s0) * k) / segments;
          const [x, y] = run.point(s, inset(s));
          anchors.push({ x, y, s });
        }
        return anchors;
      };

      const runPrimaries = [];
      for (let p = 0; p < primaryCount; p++) {
        const anchors = anchorsFor(0, run.length, (s) => primaryInset(p, s), run.closed);
        const channel = finishChannel(
          { kind: p === 0 ? "lead" : "primary", index: p, run: runIndex, closed: run.closed, offset: p * streamSpacing * 0.41 },
          sampleSpline(anchors, run.closed, run.length),
          run,
          frame
        );
        channels.push(channel);
        runPrimaries.push(channel);
      }

      // Heartbeat origin: bottom center when the run has a bottom, else its middle.
      for (const channel of runPrimaries) {
        let origin = channel.length / 2;
        if (run.offsetSign === 1) {
          const target = frame.mirrored ? width - width / 2 : width / 2;
          let best = Infinity;
          for (let i = 0; i < channel.xs.length; i++) {
            const score = Math.abs(channel.xs[i] - target) + Math.abs(channel.ys[i] - height) * 4;
            if (score < best) {
              best = score;
              origin = channel.dist[i];
            }
          }
        }
        channel.origin = origin;
        channel.span = channel.closed ? channel.length / 2 : Math.max(origin, channel.length - origin);
      }

      // Tributaries fork off the innermost primary, bulge inward and merge back.
      if (budget.tributarySpacing > 0) {
        const parent = primaryCount - 1;
        const spacing = (TRIBUTARY_SPACING * scale * budget.tributarySpacing) / density;
        run.pieces.forEach((piece, pieceIndex) => {
          if (piece.type !== "straight") return;
          const onScreen0 = Math.max(piece.u0, 0);
          const onScreen1 = Math.min(piece.u1, track.straightLength(piece.index));
          const usable = onScreen1 - onScreen0;
          const count = Math.floor(usable / spacing);
          for (let t = 0; t < count; t++) {
            const length = lerp(TRIBUTARY_LENGTH, rng()) * scale;
            const slot = usable / count;
            const jitter = (rng() - 0.5) * Math.max(0, slot - length) * 0.6;
            const center = onScreen0 + slot * (t + 0.5) + jitter;
            const u0 = Math.max(onScreen0, center - length / 2);
            const u1 = Math.min(onScreen1, center + length / 2);
            if (u1 - u0 < 80 * scale || rng() < 0.12) continue;
            const s0 = run.offsets[pieceIndex] + (u0 - piece.u0);
            const s1 = run.offsets[pieceIndex] + (u1 - piece.u0);
            const bulge = lerp(TRIBUTARY_BULGE, rng()) * scale;
            const inset = (s) => {
              const bump = Math.sin(Math.PI * clamp01((s - s0) / (s1 - s0)));
              return primaryInset(parent, s) + bulge * bump * bump;
            };
            const channel = finishChannel(
              { kind: "tributary", index: parent, run: runIndex, closed: false, offset: runPrimaries[parent].offset },
              sampleSpline(anchorsFor(s0, s1, inset, false), false, s1),
              run,
              frame
            );
            channels.push(channel);
            const last = channel.xs.length - 1;
            forks.push(channel.xs[0], channel.ys[0], channel.xs[last], channel.ys[last]);
          }
        });
      }
    });

    return {
      width,
      height,
      scale,
      lineScale,
      mirrored,
      budget,
      streamSpacing,
      edges: activeEdges.map((edge) => (mirrored ? mirrorSide(edge) : edge)),
      corners: CORNER_AFTER.filter((id) => cornerIds.has(id)),
      runs: runs.map((run) => ({ closed: run.closed, length: run.length })),
      channels,
      forks: Float32Array.from(forks)
    };
  }

  function ensureLayout(width, height, settings, mode) {
    const key = getLayoutKey(width, height, settings, mode);
    if (!layout || key !== layoutKey) {
      layout = buildLayout(width, height, settings, mode);
      layoutKey = key;
      for (const spark of sparks) spark.active = false;
    }
    return layout;
  }

  // --- Polyline helpers ------------------------------------------------------

  // First index i with key[i] > value (key is non-decreasing).
  function upperBound(key, value) {
    let lo = 0;
    let hi = key.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (key[mid] > value) hi = mid;
      else lo = mid + 1;
    }
    return lo;
  }

  function pointAt(channel, key, value, index) {
    const i = clamp(index, 1, key.length - 1);
    const span = key[i] - key[i - 1];
    const t = span > 0 ? clamp01((value - key[i - 1]) / span) : 0;
    return [
      channel.xs[i - 1] + (channel.xs[i] - channel.xs[i - 1]) * t,
      channel.ys[i - 1] + (channel.ys[i] - channel.ys[i - 1]) * t
    ];
  }

  // Adds the part of a channel with key in [a, b] as one subpath.
  function traceRange(context, channel, key, a, b) {
    const n = key.length;
    const lo = Math.max(a, key[0]);
    const hi = Math.min(b, key[n - 1]);
    if (hi - lo < 0.5) return 0;
    let i = Math.max(1, upperBound(key, lo));
    const [sx, sy] = pointAt(channel, key, lo, i);
    context.moveTo(sx, sy);
    while (i < n - 1 && key[i] < hi) {
      context.lineTo(channel.xs[i], channel.ys[i]);
      i += 1;
    }
    const [ex, ey] = pointAt(channel, key, hi, i);
    context.lineTo(ex, ey);
    return 1;
  }

  function traceWhole(context, channel) {
    context.moveTo(channel.xs[0], channel.ys[0]);
    for (let i = 1; i < channel.xs.length; i++) {
      context.lineTo(channel.xs[i], channel.ys[i]);
    }
  }

  // Calls visit(headPhase) for every stream head whose stream [head - length,
  // head] overlaps the channel.
  function forEachStream(channel, spacing, length, visit) {
    const p0 = channel.phase[0];
    const p1 = channel.phase[channel.phase.length - 1];
    const base = flowPos + channel.offset;
    const kMin = Math.ceil((p0 - base) / spacing);
    const kMax = Math.floor((p1 + length - base) / spacing);
    for (let k = kMin; k <= kMax; k++) {
      visit(base + k * spacing);
    }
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

  function launchSurge(strength) {
    let slot = surges.find((surge) => !surge.active);
    if (!slot) {
      slot = surges.reduce((oldest, surge) => (surge.progress > oldest.progress ? surge : oldest), surges[0]);
    }
    slot.active = true;
    slot.progress = 0;
    slot.strength = strength;
  }

  function updateAudio(delta, smoothedLevel, audioBands, motion, scale) {
    const level = clamp01(Number.isFinite(smoothedLevel) ? smoothedLevel : 0);
    const bands = resolveBands(audioBands, level);
    simTime += delta;

    // Liquid fullness fills with the music and drains calmly.
    const target = smoothstep(0.03, 0.55, level);
    const rate = target > fullness ? FULLNESS_ATTACK_RATE : FULLNESS_RELEASE_RATE;
    fullness += (target - fullness) * (1 - Math.exp(-rate * delta));

    for (const key of ["bass", "mids", "highs"]) {
      const bandRate = bands[key] > bandLevels[key] ? BAND_ATTACK_RATE : BAND_RELEASE_RATE;
      bandLevels[key] += (bands[key] - bandLevels[key]) * (1 - Math.exp(-bandRate * delta));
    }

    // Mids carry the liquid and nudge the astrolabe.
    flowSpeed = FLOW_SPEED * scale * motion * (0.5 + 1.2 * bandLevels.mids);
    flowPos += flowSpeed * delta;
    rotation = (rotation + delta * ROTATION_SPEED * motion * (0.5 + 1.5 * bandLevels.mids)) % (Math.PI * 2);

    // Heartbeat surges race outward and fade.
    for (const surge of surges) {
      if (!surge.active) continue;
      surge.progress += delta / SURGE_DURATION;
      if (surge.progress >= 1) surge.active = false;
    }

    // Bass: a heartbeat surge plus a calm bloom of the glow.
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
      const strength = clamp01(0.5 + (onset / (0.25 + bassAverage * 0.75)) * 0.35 + bands.bass * 0.2);
      launchSurge(strength);
      bloomTarget = Math.max(bloomTarget, strength);
    }
    const bloomRate = bloomTarget > bloom ? BLOOM_ATTACK_RATE : BLOOM_RELEASE_RATE;
    bloom += (bloomTarget - bloom) * (1 - Math.exp(-bloomRate * delta));
    if (bloom < 1e-4 && bloomTarget < 1e-4) {
      bloom = 0;
      bloomTarget = 0;
    }
    bassAverage += (bands.bass - bassAverage) * (1 - Math.exp(-BASS_AVERAGE_RATE * delta));
    lastBass = bands.bass;

    // Highs: treble transients light gold sparks.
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
      pendingSparks += 3 + 7 * strength;
    }
    highsAverage += (bands.highs - highsAverage) * (1 - Math.exp(-HIGHS_AVERAGE_RATE * delta));
    lastHighs = bands.highs;
  }

  function getKindWeight(kind) {
    if (kind === "lead") return 1;
    if (kind === "primary") return 0.45 + 0.55 * smoothstep(0.05, 0.5, fullness);
    return smoothstep(0.1, 0.65, fullness);
  }

  function getStreamLength(currentLayout, kind) {
    return currentLayout.streamSpacing * Math.min(0.8, (0.26 + 0.42 * fullness + 0.08 * bloom) * getKindWeight(kind));
  }

  // Spark sites: channel forks and the crests of the lead / primary streams.
  function collectSparkSites(currentLayout) {
    const sites = [];
    for (let i = 0; i < currentLayout.forks.length; i += 2) {
      sites.push(currentLayout.forks[i], currentLayout.forks[i + 1]);
    }
    for (const channel of currentLayout.channels) {
      if (channel.kind === "tributary") continue;
      const length = getStreamLength(currentLayout, channel.kind);
      forEachStream(channel, currentLayout.streamSpacing, length, (head) => {
        const p0 = channel.phase[0];
        const p1 = channel.phase[channel.phase.length - 1];
        if (head < p0 || head > p1) return;
        const [x, y] = pointAt(channel, channel.phase, head, upperBound(channel.phase, head));
        if (x < 0 || x > currentLayout.width || y < 0 || y > currentLayout.height) return;
        sites.push(x, y);
      });
    }
    return sites;
  }

  function updateSparks(delta, currentLayout, frame) {
    for (const spark of sparks) {
      if (!spark.active) continue;
      spark.age += delta;
      if (spark.age >= spark.life) spark.active = false;
    }

    let count = Math.round(pendingSparks * clamp(frame.density, 0.5, 1.6) * currentLayout.budget.sparks);
    pendingSparks = 0;
    if (count <= 0) return;
    const sites = collectSparkSites(currentLayout);
    if (sites.length === 0) return;
    for (const spark of sparks) {
      if (count <= 0) break;
      if (spark.active) continue;
      const site = Math.floor(random() * (sites.length / 2)) * 2;
      spark.active = true;
      spark.x = sites[site];
      spark.y = sites[site + 1];
      spark.age = 0;
      spark.life = 0.35 + 0.35 * random();
      spark.radius = lerp(GLINT_RADIUS, random()) * currentLayout.lineScale;
      spark.peak = clamp(0.4 + 0.35 * sparkle * (0.7 + 0.3 * random()), GLINT_ALPHA[0], GLINT_ALPHA[1]);
      count -= 1;
    }
  }

  // --- Drawing --------------------------------------------------------------

  function drawAura(context, frame) {
    const { width, height, scale } = frame.layout;
    const [base, core] = frame.palette;
    const hazeColor = mix(base, core, 0.2);
    const depth = HAZE_DEPTH * scale;
    context.globalAlpha = frame.auraAlpha;
    for (const edge of frame.layout.edges) {
      let gradient;
      context.beginPath();
      if (edge === "bottom") {
        gradient = context.createLinearGradient(0, height, 0, height - depth);
        context.rect(0, height - depth, width, depth);
      } else if (edge === "top") {
        gradient = context.createLinearGradient(0, 0, 0, depth);
        context.rect(0, 0, width, depth);
      } else if (edge === "left") {
        gradient = context.createLinearGradient(0, 0, depth, 0);
        context.rect(0, 0, depth, height);
      } else {
        gradient = context.createLinearGradient(width, 0, width - depth, 0);
        context.rect(width - depth, 0, depth, height);
      }
      gradient.addColorStop(0, rgba(hazeColor, 1));
      gradient.addColorStop(0.5, rgba(hazeColor, 0.45));
      gradient.addColorStop(1, rgba(hazeColor, 0));
      context.fillStyle = gradient;
      context.fill();
    }

    const poolColor = mix(base, core, 0.35);
    const radius = POOL_RADIUS * scale;
    for (const id of frame.layout.corners) {
      const [cx, cy] = frame.cornerPoint(id);
      const gradient = context.createRadialGradient(cx, cy, 0, cx, cy, radius);
      gradient.addColorStop(0, rgba(poolColor, 1));
      gradient.addColorStop(0.45, rgba(poolColor, 0.4));
      gradient.addColorStop(1, rgba(poolColor, 0));
      context.fillStyle = gradient;
      context.beginPath();
      context.rect(cx === 0 ? 0 : cx - radius, cy === 0 ? 0 : cy - radius, radius, radius);
      context.fill();
    }
  }

  // Concentric bronze arc segments and ticks, rotating about one degree per
  // second. Each ring's pattern repeats every quarter turn so it wraps
  // seamlessly inside the corner's quadrant.
  const RING_SEGMENTS = [
    [[0.05, 0.42], [0.55, 0.8]],
    [[0.12, 0.3], [0.4, 0.7], [0.82, 0.95]],
    [[0.0, 0.25], [0.48, 0.62]],
    [[0.2, 0.55], [0.7, 0.88]]
  ];
  const ARC_STEP = (3 * Math.PI) / 180;
  const QUARTER = Math.PI / 2;

  function drawAstrolabe(context, frame) {
    const rings = frame.layout.budget.rings;
    if (rings === 0 || frame.layout.corners.length === 0) return;
    const { scale } = frame.layout;
    context.strokeStyle = rgb(frame.astroColor);
    context.lineWidth = frame.astroWidth;
    context.globalAlpha = frame.astroAlpha;

    const addArc = (cx, cy, r, a0, a1) => {
      const steps = Math.max(1, Math.ceil((a1 - a0) / ARC_STEP));
      for (let k = 0; k <= steps; k++) {
        const a = a0 + ((a1 - a0) * k) / steps;
        const [x, y] = frame.screen(cx + r * Math.cos(a), cy + r * Math.sin(a));
        if (k === 0) context.moveTo(x, y);
        else context.lineTo(x, y);
      }
    };

    context.beginPath();
    for (const id of frame.layout.corners) {
      const [cx, cy] = frame.unmirroredCorner(id);
      const q0 = CORNERS[id].quadrant;
      for (let ring = 0; ring < rings; ring++) {
        const r = ASTROLABE_RINGS[ring] * scale;
        const turn = rotation * (ring % 2 === 0 ? 1 : -0.7);
        const shift = (((turn / QUARTER) % 1) + 1) % 1;
        for (const [f0, f1] of RING_SEGMENTS[ring]) {
          // Shifted segment, wrapped into [0, 1) of the quadrant.
          let a = f0 + shift;
          let b = f1 + shift;
          if (a >= 1) { a -= 1; b -= 1; }
          if (b <= 1) {
            addArc(cx, cy, r, q0 + a * QUARTER, q0 + b * QUARTER);
          } else {
            addArc(cx, cy, r, q0 + a * QUARTER, q0 + QUARTER);
            if (b - 1 > 0.01) addArc(cx, cy, r, q0, q0 + (b - 1) * QUARTER);
          }
        }
      }
    }
    context.stroke();

    if (!frame.layout.budget.ticks) return;
    context.beginPath();
    for (const id of frame.layout.corners) {
      const [cx, cy] = frame.unmirroredCorner(id);
      const q0 = CORNERS[id].quadrant;
      const r = ASTROLABE_RINGS[1] * scale;
      const tick = TICK_LENGTH * scale;
      const shift = ((((rotation * -0.7) / QUARTER) % 1) + 1) % 1;
      for (let t = 0; t < 18; t++) {
        const f = (t / 18 + shift) % 1;
        const a = q0 + (0.03 + 0.94 * f) * QUARTER;
        const [x0, y0] = frame.screen(cx + r * Math.cos(a), cy + r * Math.sin(a));
        const [x1, y1] = frame.screen(cx + (r + tick) * Math.cos(a), cy + (r + tick) * Math.sin(a));
        context.moveTo(x0, y0);
        context.lineTo(x1, y1);
      }
    }
    context.stroke();
  }

  function drawBeds(context, frame) {
    context.strokeStyle = rgb(frame.bedColor);
    context.lineWidth = frame.bedWidth;
    context.globalAlpha = frame.bedAlpha;
    context.beginPath();
    for (const channel of frame.layout.channels) {
      traceWhole(context, channel);
    }
    context.stroke();
  }

  // One batched stroke per channel kind for a part of every stream:
  // "full" (halos), "tail" / "head" (core), "crest" (molten filament).
  function strokeStreams(context, frame, kind, part) {
    const length = frame.streamLength[kind];
    if (!(length > 1)) return;
    const crest = Math.min(length * 0.3, 55 * frame.layout.scale);
    let added = 0;
    context.beginPath();
    for (const channel of frame.layout.channels) {
      if (channel.kind !== kind) continue;
      forEachStream(channel, frame.layout.streamSpacing, length, (head) => {
        let a = head - length;
        let b = head;
        if (part === "tail") b = head - length * 0.55;
        else if (part === "head") a = head - length * 0.55;
        else if (part === "crest") a = head - crest;
        added += traceRange(context, channel, channel.phase, a, b);
      });
    }
    if (added > 0) context.stroke();
  }

  function drawStreams(context, frame, kinds) {
    const halos = frame.layout.budget.halos;
    halos.forEach((pass) => {
      for (const kind of kinds) {
        const t = frame.tGlow * frame.weight[kind];
        context.strokeStyle = rgb(frame.haloColor);
        context.lineWidth = lerp(pass.width, t) * frame.layout.lineScale;
        context.globalAlpha = lerp(pass.alpha, t);
        strokeStreams(context, frame, kind, "full");
      }
    });
    drawSurges(context, frame, true);

    for (const kind of kinds) {
      const t = frame.tCore * frame.weight[kind];
      const width = lerp(CORE_WIDTH, t) * frame.layout.lineScale;
      const alpha = lerp(CORE_ALPHA, t);
      context.lineWidth = width;
      context.strokeStyle = rgb(frame.tailColor);
      context.globalAlpha = alpha * CORE_TAIL_RATIO;
      strokeStreams(context, frame, kind, "tail");
      context.strokeStyle = rgb(frame.headColor);
      context.globalAlpha = alpha;
      strokeStreams(context, frame, kind, "head");
    }
    drawSurges(context, frame, false);

    for (const kind of kinds) {
      const t = frame.tCrest * frame.weight[kind];
      context.strokeStyle = rgb(frame.crestColor);
      context.lineWidth = lerp(CREST_WIDTH, t) * frame.layout.lineScale;
      context.globalAlpha = lerp(CREST_ALPHA, t);
      strokeStreams(context, frame, kind, "crest");
    }
  }

  // Heartbeat: a crimson-gold front racing outward from each primary
  // channel's origin (bottom center when there is a bottom edge).
  function drawSurges(context, frame, halo) {
    const band = SURGE_BAND * frame.layout.scale;
    for (const surge of surges) {
      if (!surge.active) continue;
      const fade = Math.pow(1 - surge.progress, 0.8) * surge.strength;
      if (fade < 0.05) continue;
      context.strokeStyle = rgb(frame.surgeColor);
      if (halo) {
        context.lineWidth = lerp(frame.layout.budget.halos[0].width, frame.tGlow) * frame.layout.lineScale;
        context.globalAlpha = 0.05 + 0.1 * clamp01(fade);
      } else {
        context.lineWidth = lerp(CORE_WIDTH, clamp01(0.5 + 0.5 * fade)) * frame.layout.lineScale;
        context.globalAlpha = CORE_ALPHA[1] * (0.35 + 0.65 * clamp01(fade));
      }
      let added = 0;
      context.beginPath();
      for (const channel of frame.layout.channels) {
        if (channel.kind === "tributary") continue;
        const travel = surge.progress * channel.span;
        for (const front of [channel.origin - travel, channel.origin + travel]) {
          const shifts = channel.closed ? [-channel.length, 0, channel.length] : [0];
          for (const shift of shifts) {
            added += traceRange(context, channel, channel.dist, front + shift - band, front + shift + band);
          }
        }
      }
      if (added > 0) context.stroke();
    }
  }

  function drawSparks(context, frame) {
    const buckets = new Map();
    for (const spark of sparks) {
      if (!spark.active) continue;
      const t = spark.age / spark.life;
      const envelope = smoothstep(0, 0.12, t) * (1 - smoothstep(0.35, 1, t));
      const alpha = spark.peak * envelope * clamp(frame.glow, 0.7, 1.2);
      if (alpha < GLINT_ALPHA[0]) continue;
      const key = clamp(Math.round(alpha * 40) / 40, GLINT_ALPHA[0], GLINT_ALPHA[1]);
      if (!buckets.has(key)) buckets.set(key, []);
      buckets.get(key).push(spark.x, spark.y, spark.radius);
    }
    context.fillStyle = rgb(frame.sparkColor);
    for (const [alpha, items] of buckets) {
      context.globalAlpha = alpha;
      context.beginPath();
      for (let i = 0; i < items.length; i += 3) {
        context.moveTo(items[i] + items[i + 2], items[i + 1]);
        context.arc(items[i], items[i + 1], items[i + 2], 0, Math.PI * 2);
      }
      context.fill();
    }
  }

  function drawBloodlines(options) {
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
    const currentLayout = ensureLayout(width, height, settings, mode);
    const delta = getFrameDelta(time);
    if (delta > 0) {
      updateAudio(delta, smoothedLevel, audioBands, getMotionFactor(settings), currentLayout.scale);
      updateSparks(delta, currentLayout, { density: getDensityFactor(settings) });
    }
    if (currentLayout.channels.length === 0) {
      return;
    }

    const palette = getBloodlinesPalette(settings);
    const [base, core, highlight] = palette;
    const glow = getGlowFactor(settings);
    const tGlow = clamp01(glow * (0.3 + 0.35 * fullness + 0.45 * bloom));
    const tAstro = clamp01(glow * (0.3 + 0.3 * fullness + 0.4 * bloom));
    const kinds = ["lead", "primary", "tributary"].filter((kind) => currentLayout.channels.some((channel) => channel.kind === kind));
    const mirrorX = (x) => (currentLayout.mirrored ? width - x : x);
    const unmirroredCorner = (id) => [id.endsWith("Right") ? width : 0, id.startsWith("bottom") ? height : 0];
    const frame = {
      layout: currentLayout,
      palette,
      glow,
      tGlow,
      tCore: clamp01(glow * (0.3 + 0.4 * fullness + 0.4 * bloom)),
      tCrest: clamp01(glow * (0.25 + 0.35 * fullness + 0.4 * bloom + 0.2 * bandLevels.highs)),
      auraAlpha: lerp(AURA_ALPHA, clamp01(glow * (0.25 + 0.3 * fullness + 0.55 * bloom))),
      astroAlpha: lerp(ASTRO_ALPHA, tAstro),
      astroWidth: lerp(ASTRO_WIDTH, tAstro) * currentLayout.lineScale,
      bedAlpha: lerp(BED_ALPHA, clamp01(glow * (0.35 + 0.3 * fullness + 0.3 * bloom))),
      bedWidth: lerp(BED_WIDTH, clamp01(0.5 * glow)) * currentLayout.lineScale,
      astroColor: mix(highlight, base, 0.4),
      bedColor: mix(base, highlight, 0.22),
      haloColor: mix(base, core, 0.6),
      tailColor: mix(base, core, 0.45),
      headColor: mix(core, base, 0.18),  // velvet crimson, never neon red
      crestColor: mix(highlight, core, 0.15),
      surgeColor: mix(core, highlight, 0.35),
      sparkColor: mix(highlight, WHITE, 0.2),
      weight: {},
      streamLength: {},
      screen: (x, y) => [mirrorX(x), y],
      unmirroredCorner,
      cornerPoint: (id) => {
        const [x, y] = unmirroredCorner(id);
        return [mirrorX(x), y];
      }
    };
    for (const kind of kinds) {
      frame.weight[kind] = getKindWeight(kind);
      frame.streamLength[kind] = frame.weight[kind] > 0.02 ? getStreamLength(currentLayout, kind) : 0;
    }

    context.save();
    context.shadowBlur = 0;
    context.shadowColor = "transparent";
    context.lineCap = "round";
    context.lineJoin = "round";

    drawAura(context, frame);
    drawAstrolabe(context, frame);
    drawBeds(context, frame);
    drawStreams(context, frame, kinds);
    drawSparks(context, frame);

    context.globalAlpha = 1;
    context.shadowBlur = 0;
    context.restore();
  }

  // Read-only diagnostics (used by tests).
  function getBloodlinesSnapshot() {
    return {
      fullness,
      ...bandLevels,
      flowSpeed,
      flowPos,
      rotation,
      bloom,
      bloomTarget,
      sparkle,
      simTime,
      surges: surges.filter((surge) => surge.active).map((surge) => ({ progress: surge.progress, strength: surge.strength })),
      sparks: sparks.filter((spark) => spark.active).length
    };
  }

  // Layout summary for a given configuration (used by tests).
  function getBloodlinesLayout(settings = {}, width = 1920, height = 1080, performanceMode = "balanced") {
    const mode = BUDGETS[performanceMode] ? performanceMode : "balanced";
    const summary = buildLayout(width, height, settings, mode);
    return {
      edges: [...summary.edges],
      corners: summary.corners.map((id) => {
        const x = id.endsWith("Right") ? width : 0;
        const screenId = !summary.mirrored ? id
          : (id.endsWith("Right") ? id.replace("Right", "Left") : id.replace("Left", "Right"));
        return { id: screenId, x: summary.mirrored ? width - x : x, y: id.startsWith("bottom") ? height : 0 };
      }),
      runs: summary.runs.map((run) => ({ ...run })),
      streamSpacing: summary.streamSpacing,
      channels: summary.channels.map((channel) => ({
        kind: channel.kind,
        run: channel.run,
        closed: channel.closed,
        length: channel.length,
        xs: Array.from(channel.xs),
        ys: Array.from(channel.ys),
        phase: Array.from(channel.phase)
      })),
      primaries: summary.channels.filter((channel) => channel.kind !== "tributary").length,
      tributaries: summary.channels.filter((channel) => channel.kind === "tributary").length,
      forks: summary.forks.length / 2,
      samples: summary.channels.reduce((sum, channel) => sum + channel.xs.length, 0)
    };
  }

  window.ParalineBloodlines = {
    getBloodlinesAudioMultiplier,
    getBloodlinesLayout,
    getBloodlinesSnapshot,
    drawBloodlines
  };
})();
