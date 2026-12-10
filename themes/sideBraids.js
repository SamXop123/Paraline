(() => {
  const { clamp01, getGlowMultiplier, hexToRgb } = window.ParalineShared;

  // ============================================================================
  // Side Braids, modeled on the landing preview (SideBraidsPreview.tsx):
  // - Each braid hugs its screen edge in a thin strip.
  // - Its two strands are standing waves with fixed nodes (where they cinch
  //   together) at every half-wave; medium density = 2 cycles per height,
  //   exactly like the preview's "M 5,0 Q .. 5,25 T 5,50 T 5,75 T 5,100".
  // - With music, each strand swaps sides (+A -> -A -> +A) on its own period
  //   (preview: 1.0 s / 1.2 s on the left, 1.1 s / 0.9 s on the right), so the
  //   pair keeps drifting in and out of sync. In silence they only breathe on
  //   their own side (the preview's inactive state) without crossing.
  // - Music speeds up the swapping; each kick snaps it forward, swells the
  //   strands, and flashes the neon glow.
  // ============================================================================

  const PALETTES = {
    cyanPink: {
      a: [168, 85, 247],  // Purple #a855f7
      b: [56, 189, 248]   // Cyan #38bdf8
    },
    bluePurple: {
      a: [180, 74, 255],  // Purple
      b: [74, 125, 255]   // Blue
    },
    redBlue: {
      a: [255, 51, 102],  // Red
      b: [51, 102, 255]   // Blue
    },
    white: {
      a: [255, 255, 255], // White
      b: [209, 213, 219]  // Silver
    }
  };

  // Full weave cycles per screen height (two half-waves each). Medium = preview.
  const DENSITY_CYCLES = { sparse: 1, medium: 2, dense: 4 };
  const MIN_CYCLES = 1;
  const MAX_CYCLES = 6;

  // Amplitude as a fraction of screen height:
  //   amp       resting amplitude
  //   ampBoost  extra at full music energy
  //   beatAmp   extra at a full beat pulse
  // Swap rate in side-swaps per second (a full +A -> -A -> +A cycle each):
  //   swap       resting rate
  //   swapBoost  extra at full energy (balanced reaches the preview's 0.5/s)
  //   beatSwap   extra at a full beat pulse: the snap on each kick
  // drift: how fast the nodes creep in the flow direction (half-waves per second)
  //   at full energy; beatDrift adds a nudge on each kick. Silence is still.
  const MOTION_PROFILES = {
    calm: { amp: 0.0085, ampBoost: 0.003, beatAmp: 0.0025, swap: 0.13, swapBoost: 0.24, beatSwap: 0.6, drift: 0.03, beatDrift: 0.4 },
    balanced: { amp: 0.0095, ampBoost: 0.0035, beatAmp: 0.003, swap: 0.18, swapBoost: 0.32, beatSwap: 0.9, drift: 0.04, beatDrift: 0.6 },
    energetic: { amp: 0.0105, ampBoost: 0.004, beatAmp: 0.0035, swap: 0.24, swapBoost: 0.42, beatSwap: 1.3, drift: 0.055, beatDrift: 0.8 }
  };

  // Each strand's period relative to the braid's swap rate (preview durations).
  const LEFT_RATIOS = [1 / 1.0, 1 / 1.2];
  const RIGHT_RATIOS = [1 / 1.1, 1 / 0.9];

  // Distance of each braid's center line from its screen edge, as a fraction of
  // screen height (~24 px at 1080p). It depends only on screen size, so no
  // setting ever moves the braid. The strands' cores always stay on screen; only
  // the soft outer glow may spill past the edge, like the preview's clipped strip.
  const BRAID_ANCHOR_RATIO = 0.022;
  const CORE_MARGIN = 2;

  // Layered neon passes: `width` multiplies the core line width, `alpha` is the
  // absolute globalAlpha. Halo passes scale with glow strength; `highlight` is a
  // thin hot center line tinted toward white.
  const GLOW_PASSES = {
    quality: [
      { width: 6.5, alpha: 0.12, maxWidth: 44, halo: true },
      { width: 2.8, alpha: 0.32, maxWidth: 20, halo: true },
      { width: 1.0, alpha: 0.95 },
      { width: 0.42, alpha: 0.6, highlight: true }
    ],
    balanced: [
      { width: 5.6, alpha: 0.12, maxWidth: 38, halo: true },
      { width: 2.6, alpha: 0.3, maxWidth: 18, halo: true },
      { width: 1.0, alpha: 0.95 },
      { width: 0.42, alpha: 0.55, highlight: true }
    ],
    performance: [
      { width: 3.4, alpha: 0.22, maxWidth: 24, halo: true },
      { width: 1.0, alpha: 0.95 }
    ]
  };

  const SAMPLE_STEP = { quality: 4, balanced: 4, performance: 6 };

  const DEFAULT_FRAME_DELTA = 1 / 60;
  const MAX_FRAME_DELTA = 0.05;
  const MIN_FRAME_DELTA = 0.001;
  const LEVEL_SCALE = 0.68;
  const ENERGY_ATTACK_RATE = 18;
  const ENERGY_RELEASE_RATE = 5;

  // Activity: how much the strands cross (0 = breathe on their own side,
  // 1 = full side swaps), eased in as music arrives.
  const ACTIVITY_START = 0.04;
  const ACTIVITY_FULL = 0.3;

  // Beat detection: a level above the rolling average that is rising fast.
  const AVERAGE_RATE = 1.4;            // ~0.7 s memory
  const BEAT_THRESHOLD_SCALE = 1.22;
  const BEAT_THRESHOLD_OFFSET = 0.035;
  const BEAT_MIN_RISE_RATE = 0.9;      // level per second
  const BEAT_COOLDOWN = 0.18;          // seconds
  const BEAT_ATTACK_WINDOW = 0.1;      // the target keeps rising with the hit this long
  const BEAT_ATTACK_RATE = 30;         // pulse rises to its target in ~1-2 frames
  const BEAT_DECAY_RATE = 7;           // half-life ~0.1 s

  // Visual response to a full beat pulse / full energy.
  const BEAT_CORE_THUMP = 0.35;        // core width x (1 + 0.35 beat + 0.15 energy)
  const ENERGY_CORE_THUMP = 0.15;
  const BEAT_HALO_WIDTH = 0.25;        // halo width x (1 + 0.25 beat)
  const BEAT_HALO_ALPHA = 0.9;         // halo alpha x (1 + 0.9 beat + 0.2 energy)
  const ENERGY_HALO_ALPHA = 0.2;
  const BEAT_HIGHLIGHT_ALPHA = 0.6;    // hot core alpha x (1 + 0.6 beat)
  const MAX_HALO_ALPHA = 0.7;

  const TWO_PI = Math.PI * 2;

  let lastTime = null;
  let simTime = 0;
  let energy = 0;
  let runningAverage = null;
  let lastLevel = 0;
  let lastBeatAt = -Infinity;
  let beatTarget = 0;
  let beatPulse = 0;
  // Swap phases: left strand A/B, right strand A/B (offsets so they start apart).
  const swapPhase = [0, 0.9, 0.4, 1.7];
  let nodeDrift = 0;   // in half-waves, wrapped to [0, 2)
  let lastSwapRate = 0;
  let lastAmplitude = 0;

  let paletteCacheKey = null;
  let paletteCacheValue = null;

  let sampleY = new Float32Array(512);
  let sampleS = new Float32Array(512);
  const segments = [];

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function smoothstep(edge0, edge1, value) {
    const t = clamp01((value - edge0) / (edge1 - edge0));
    return t * t * (3 - 2 * t);
  }

  function getSideBraidsAudioMultiplier(settings = {}) {
    if (settings.motionStyle === "custom" && typeof settings.customSensitivity === "number") {
      return 2.6 * (settings.customSensitivity / 30);
    }
    if (settings.motionStyle === "energetic") return 3.4;
    if (settings.motionStyle === "calm") return 1.9;
    return 2.6;
  }

  // --- Settings -------------------------------------------------------------

  function mixRgb(a, b, t) {
    return [
      Math.round(a[0] + (b[0] - a[0]) * t),
      Math.round(a[1] + (b[1] - a[1]) * t),
      Math.round(a[2] + (b[2] - a[2]) * t)
    ];
  }

  function withHighlights(palette) {
    return {
      a: palette.a,
      b: palette.b,
      highlightA: palette.highlightA || mixRgb(palette.a, [255, 255, 255], 0.55),
      highlightB: palette.highlightB || mixRgb(palette.b, [255, 255, 255], 0.55)
    };
  }

  const RESOLVED_PALETTES = Object.fromEntries(
    Object.entries(PALETTES).map(([key, palette]) => [key, withHighlights(palette)])
  );

  // Custom: color 1 and 2 are the strands; color 3 (if valid) tints both hot cores.
  // Invalid entries are dropped; a single valid color gets a lighter partner strand.
  function getCustomPalette(customColors) {
    if (!Array.isArray(customColors)) {
      return null;
    }

    const key = JSON.stringify(customColors);
    if (key === paletteCacheKey) {
      return paletteCacheValue;
    }

    const valid = [];
    for (const value of customColors) {
      const rgb = hexToRgb(value);
      if (rgb) valid.push(rgb);
    }

    let palette = null;
    if (valid.length >= 1) {
      const a = valid[0];
      const b = valid[1] || mixRgb(a, [255, 255, 255], 0.35);
      const tint = valid[2] || null;
      palette = withHighlights({
        a,
        b,
        highlightA: tint ? mixRgb(a, tint, 0.6) : null,
        highlightB: tint ? mixRgb(b, tint, 0.6) : null
      });
    }

    paletteCacheKey = key;
    paletteCacheValue = palette;
    return palette;
  }

  function getPaletteColors(settings = {}) {
    if (settings.colorStyle === "custom") {
      return getCustomPalette(settings.customColors) || RESOLVED_PALETTES.cyanPink;
    }
    return RESOLVED_PALETTES[settings.colorStyle] || RESOLVED_PALETTES.cyanPink;
  }

  // 1.0 = medium. Custom slider value 30 (shown as 3.0 in settings) equals medium.
  function getBraidGlowMultiplier(settings = {}) {
    if (settings.glowStrength === "custom") {
      const raw = Number.isFinite(settings.customGlowStrength)
        ? settings.customGlowStrength
        : (Number.isFinite(settings.customGlow) ? settings.customGlow : 30);
      return clamp(raw / 30, 0.2, 3.4);
    }
    return getGlowMultiplier(settings.glowStrength);
  }

  function getLineWidth(settings = {}) {
    if (settings.braidWidth === "custom" && Number.isFinite(settings.customThickness)) {
      return Math.max(0.3, clamp(settings.customThickness, 1, 20) * 0.3);
    }
    if (settings.braidWidth === "thin") return 1.5;
    if (settings.braidWidth === "thick") return 3.5;
    return 2.5;
  }

  // Braid Density slider (customGap 2-30): higher = denser, matching its label.
  // 2 -> 1 cycle, 7 (default) -> 2 cycles (medium, the preview), 30 -> 6 cycles.
  function getCyclesPerHeight(settings = {}) {
    if (settings.braidDensity === "custom") {
      const gap = Number.isFinite(settings.customGap) ? clamp(settings.customGap, 2, 30) : 7;
      return gap <= 7
        ? 1 + (gap - 2) / 5
        : 2 + (gap - 7) * (4 / 23);
    }
    return DENSITY_CYCLES[settings.braidDensity] || DENSITY_CYCLES.medium;
  }

  function getMotionProfile(settings = {}) {
    if (settings.motionStyle === "custom") {
      const speedScale = Number.isFinite(settings.customSpeed) ? clamp(settings.customSpeed / 30, 0.2, 3) : 1;
      const sensScale = Number.isFinite(settings.customSensitivity) ? clamp(settings.customSensitivity / 30, 0.3, 2.5) : 1;
      const base = MOTION_PROFILES.balanced;
      return {
        amp: base.amp,
        ampBoost: base.ampBoost * sensScale,
        beatAmp: base.beatAmp * sensScale,
        swap: base.swap * speedScale,
        swapBoost: base.swapBoost * speedScale,
        beatSwap: base.beatSwap * speedScale,
        drift: base.drift * speedScale,
        beatDrift: base.beatDrift * speedScale
      };
    }
    return MOTION_PROFILES[settings.motionStyle] || MOTION_PROFILES.balanced;
  }

  function getGlowLayout(settings, performanceMode) {
    const passes = GLOW_PASSES[performanceMode] || GLOW_PASSES.balanced;
    const glow = getBraidGlowMultiplier(settings);
    return {
      passes,
      widthScale: 0.75 + 0.25 * glow,
      alphaScale: clamp(Math.pow(glow, 0.8), 0.3, 2.6)
    };
  }

  // `coreThump` scales the core (and highlight) line, `haloThump` the halos.
  function getPassWidth(pass, lineWidth, widthScale, coreThump = 1, haloThump = 1) {
    if (pass.halo) {
      return Math.min(pass.maxWidth * haloThump, lineWidth * pass.width * widthScale * haloThump);
    }
    if (pass.highlight) {
      return Math.max(0.5, lineWidth * coreThump * pass.width);
    }
    return lineWidth * coreThump * pass.width;
  }

  function getCoreThump(beat, level) {
    return 1 + BEAT_CORE_THUMP * beat + ENERGY_CORE_THUMP * level;
  }

  function getHaloThump(beat) {
    return 1 + BEAT_HALO_WIDTH * beat;
  }

  function getBraidAnchor(width, height) {
    return Math.min(width * 0.25, height * BRAID_ANCHOR_RATIO);
  }

  // Geometry that depends only on settings and canvas size. The center line is
  // a fixed anchor near the edge; the amplitude is sized so the widest core
  // stroke (full energy, full beat) always stays inside [0, width].
  function getBraidLayout(settings = {}, width = 1920, height = 1080, performanceMode = "balanced") {
    const motion = getMotionProfile(settings);
    const lineWidth = getLineWidth(settings);
    const cycles = clamp(getCyclesPerHeight(settings), MIN_CYCLES, MAX_CYCLES);
    const halfWaves = Math.max(2, Math.round(cycles * 2));
    const segment = height / halfWaves;
    const glowLayout = getGlowLayout(settings, performanceMode);

    const coreHalfWidth = (lineWidth * getCoreThump(1, 1)) / 2;
    const inset = Math.max(getBraidAnchor(width, height), coreHalfWidth + CORE_MARGIN + 2);
    const room = inset - coreHalfWidth - CORE_MARGIN;

    let baseAmp = height * motion.amp;
    let boostAmp = height * motion.ampBoost;
    let beatAmp = height * motion.beatAmp;
    let peakAmp = baseAmp + boostAmp + beatAmp;
    if (peakAmp > room) {
      const scale = room / peakAmp;
      baseAmp *= scale;
      boostAmp *= scale;
      beatAmp *= scale;
      peakAmp = room;
    }

    return {
      cycles,
      halfWaves,
      segment,
      wavelength: segment * 2,
      lineWidth,
      baseAmp,
      boostAmp,
      beatAmp,
      peakAmp,
      maxAmp: peakAmp,
      coreHalfWidth,
      inset,
      glowLayout,
      motion
    };
  }

  // --- Motion ---------------------------------------------------------------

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
        delta = 0; // paused: freeze
      } else if (raw < 0) {
        delta = DEFAULT_FRAME_DELTA; // clock reset: resync, keep current phase
      } else {
        delta = Math.min(MAX_FRAME_DELTA, Math.max(MIN_FRAME_DELTA, raw));
      }
    }
    lastTime = time;
    return delta;
  }

  // Beat strength 0..1: the jump above the rolling average (relative to it),
  // plus a share of the absolute level so loud drops hit hardest.
  function getBeatStrength(level, average) {
    const excess = Math.max(0, level - average);
    const relative = clamp01(excess / (0.25 + average * 0.75));
    return clamp01(relative * 0.7 + level * 0.3);
  }

  // Advances energy, beat detection, swap phases, and node drift. Nothing moves
  // while paused.
  function updateMotion(time, smoothedLevel, settings, motion) {
    const delta = getFrameDelta(time);
    if (delta <= 0) {
      return;
    }

    const level = clamp01((Number.isFinite(smoothedLevel) ? smoothedLevel : 0) / LEVEL_SCALE);
    simTime += delta;

    if (runningAverage === null) {
      // First frame: start from the current level so startup is not a "beat".
      runningAverage = level;
      lastLevel = level;
    }

    const energyRate = level > energy ? ENERGY_ATTACK_RATE : ENERGY_RELEASE_RATE;
    energy += (level - energy) * (1 - Math.exp(-energyRate * delta));

    // Beat: decay the target, extend it while a fresh hit is still rising, and
    // start a new one on a sharp rise above the rolling average.
    beatTarget *= Math.exp(-BEAT_DECAY_RATE * delta);
    const beatValue = 0.4 + 0.6 * getBeatStrength(level, runningAverage);
    if (simTime - lastBeatAt < BEAT_ATTACK_WINDOW && beatValue > beatTarget) {
      beatTarget = beatValue;
    }
    const riseRate = (level - lastLevel) / delta;
    const threshold = runningAverage * BEAT_THRESHOLD_SCALE + BEAT_THRESHOLD_OFFSET;
    if (level > threshold && riseRate > BEAT_MIN_RISE_RATE && simTime - lastBeatAt >= BEAT_COOLDOWN) {
      lastBeatAt = simTime;
      beatTarget = Math.max(beatTarget, beatValue);
    }
    if (beatTarget < 1e-4) beatTarget = 0;

    if (beatTarget > beatPulse) {
      beatPulse += (beatTarget - beatPulse) * (1 - Math.exp(-BEAT_ATTACK_RATE * delta));
    } else {
      beatPulse = beatTarget;
    }

    // Swapping speeds up with the music and snaps forward on each kick.
    lastSwapRate = motion.swap + energy * motion.swapBoost + beatPulse * motion.beatSwap;
    const advance = delta * lastSwapRate * TWO_PI;
    swapPhase[0] = (swapPhase[0] + advance * LEFT_RATIOS[0]) % TWO_PI;
    swapPhase[1] = (swapPhase[1] + advance * LEFT_RATIOS[1]) % TWO_PI;
    swapPhase[2] = (swapPhase[2] + advance * RIGHT_RATIOS[0]) % TWO_PI;
    swapPhase[3] = (swapPhase[3] + advance * RIGHT_RATIOS[1]) % TWO_PI;

    // Nodes stay put in silence; music creeps them along the flow direction and
    // each kick nudges them. isMirrored / bottomUp each reverse the direction.
    const flowDir = (settings.flowDirection === "bottomUp" ? -1 : 1) * (settings.isMirrored ? -1 : 1);
    const driftRate = energy * motion.drift + beatPulse * motion.beatDrift;
    nodeDrift = (((nodeDrift + delta * driftRate * flowDir) % 2) + 2) % 2;

    runningAverage += (level - runningAverage) * (1 - Math.exp(-AVERAGE_RATE * delta));
    lastLevel = level;
  }

  // --- Geometry sampling ----------------------------------------------------

  function ensureSampleCapacity(count) {
    if (sampleY.length < count) {
      const size = Math.ceil(count * 1.5);
      sampleY = new Float32Array(size);
      sampleS = new Float32Array(size);
    }
  }

  // Splits the braid at its nodes (where both strands cinch together) so the
  // over/under order can alternate per half-wave like a plait. Node rows are
  // snapped to whole pixels so butt-capped joints meet cleanly.
  // Fills sampleY / sampleS (the standing-wave shape sin(pi y / segment)) and
  // the `segments` list.
  function sampleBraid(height, segmentHeight, step) {
    segments.length = 0;
    const offset = nodeDrift * segmentHeight;
    const boundaries = [0];
    const firstNode = Math.ceil(-offset / segmentHeight);
    for (let n = firstNode; ; n++) {
      const y = Math.round(n * segmentHeight + offset);
      if (y >= height) break;
      if (y > boundaries[boundaries.length - 1]) boundaries.push(y);
    }
    boundaries.push(height);

    let total = 0;
    for (let index = 0; index < boundaries.length - 1; index++) {
      const span = boundaries[index + 1] - boundaries[index];
      if (span > 0) total += Math.ceil(span / step) + 1;
    }
    ensureSampleCapacity(total);

    let cursor = 0;
    for (let index = 0; index < boundaries.length - 1; index++) {
      const y0 = boundaries[index];
      const y1 = boundaries[index + 1];
      const span = y1 - y0;
      if (span <= 0) continue;

      const steps = Math.ceil(span / step);
      const start = cursor;
      for (let i = 0; i <= steps; i++) {
        const y = i === steps ? y1 : y0 + (span * i) / steps;
        sampleY[cursor] = y;
        sampleS[cursor] = Math.sin((Math.PI * (y - offset)) / segmentHeight);
        cursor += 1;
      }

      // Half-wave index decides which strand passes over (alternates per node).
      const halfWave = Math.floor(((y0 + y1) / 2 - offset) / segmentHeight);
      segments.push({ start, count: steps + 1, frontIsA: ((halfWave % 2) + 2) % 2 === 0 });
    }
  }

  // Strand value v: signed swing toward the screen center (positive) or edge.
  function traceStrand(context, baseX, inward, value, isA, wantFront) {
    let any = false;
    context.beginPath();
    for (const segment of segments) {
      if ((segment.frontIsA === isA) !== wantFront) continue;
      any = true;
      const end = segment.start + segment.count;
      for (let i = segment.start; i < end; i++) {
        const x = baseX + inward * value * sampleS[i];
        if (i === segment.start) context.moveTo(x, sampleY[i]);
        else context.lineTo(x, sampleY[i]);
      }
    }
    return any;
  }

  function rgb(color) {
    return `rgb(${color[0]}, ${color[1]}, ${color[2]})`;
  }

  // Preview shapes: active = full swap (cos), idle = breathing on its own side
  // (strand A between 100% and 50%, strand B between 100% and 30%).
  function getStrandValues(amplitude, activity, phaseA, phaseB) {
    const cosA = Math.cos(phaseA);
    const cosB = Math.cos(phaseB);
    const idleA = 0.75 + 0.25 * cosA;
    const idleB = 0.65 + 0.35 * cosB;
    return {
      a: amplitude * (idleA + (cosA - idleA) * activity),
      b: -amplitude * (idleB + (cosB - idleB) * activity)
    };
  }

  // `pulse` carries this frame's beat response: width thumps, halo bloom, and
  // hot-core brightness.
  function drawBraid(context, baseX, inward, height, values, colors, layout, step, pulse) {
    sampleBraid(height, layout.segment, step);
    const { passes, widthScale, alphaScale } = layout.glowLayout;
    const strands = [
      { isA: true, value: values.a, color: rgb(colors.a), highlight: rgb(colors.highlightA) },
      { isA: false, value: values.b, color: rgb(colors.b), highlight: rgb(colors.highlightB) }
    ];

    // Back layer first, then front layer, each with every glow pass.
    for (const wantFront of [false, true]) {
      for (const pass of passes) {
        context.lineWidth = getPassWidth(pass, layout.lineWidth, widthScale, pulse.coreThump, pulse.haloThump);
        if (pass.halo) {
          context.globalAlpha = Math.min(MAX_HALO_ALPHA, pass.alpha * alphaScale * pulse.haloAlpha);
        } else if (pass.highlight) {
          context.globalAlpha = Math.min(1, pass.alpha * pulse.highlightAlpha);
        } else {
          context.globalAlpha = pass.alpha;
        }
        for (const strand of strands) {
          if (!traceStrand(context, baseX, inward, strand.value, strand.isA, wantFront)) continue;
          context.strokeStyle = pass.highlight ? strand.highlight : strand.color;
          context.stroke();
        }
      }
    }
  }

  function getActivity() {
    return smoothstep(ACTIVITY_START, ACTIVITY_FULL, energy);
  }

  // Swing amplitude for this frame: resting size, plus music energy, plus the
  // beat surge.
  function getCurrentAmplitude(layout) {
    return Math.min(layout.peakAmp, layout.baseAmp + layout.boostAmp * energy + layout.beatAmp * beatPulse);
  }

  function getPulseStyle() {
    return {
      coreThump: getCoreThump(beatPulse, energy),
      haloThump: getHaloThump(beatPulse),
      haloAlpha: 1 + BEAT_HALO_ALPHA * beatPulse + ENERGY_HALO_ALPHA * energy,
      highlightAlpha: 1 + BEAT_HIGHLIGHT_ALPHA * beatPulse
    };
  }

  // Read-only motion diagnostics (used by tests).
  function getBraidSnapshot() {
    return {
      level: energy,
      runningAverage: runningAverage === null ? 0 : runningAverage,
      beatPulse,
      activity: getActivity(),
      swapRate: lastSwapRate,
      swapPhase: swapPhase.slice(),
      nodeDrift,
      amplitude: lastAmplitude
    };
  }

  // --- Main draw ------------------------------------------------------------

  function drawSideBraids(options) {
    const {
      context,
      width,
      height,
      time,
      smoothedLevel,
      settings = {},
      performanceMode = "balanced"
    } = options;

    if (!context || !(width > 0) || !(height > 0)) {
      return;
    }

    const layout = getBraidLayout(settings, width, height, performanceMode);
    updateMotion(time, smoothedLevel, settings, layout.motion);
    const palette = getPaletteColors(settings);
    const step = SAMPLE_STEP[performanceMode] || SAMPLE_STEP.balanced;

    const amplitude = getCurrentAmplitude(layout);
    lastAmplitude = amplitude;
    const activity = getActivity();
    const pulse = getPulseStyle();

    // Single suppressed side: skip it. Both suppressed (center of three displays):
    // draw both so the center monitor never goes blank.
    const suppressed = settings.suppressedEdges || {};
    const suppressLeft = Boolean(suppressed.left && !suppressed.right);
    const suppressRight = Boolean(suppressed.right && !suppressed.left);

    context.save();
    context.shadowBlur = 0;
    context.shadowColor = "transparent";
    context.lineCap = "butt";
    context.lineJoin = "round";

    if (!suppressLeft) {
      const values = getStrandValues(amplitude, activity, swapPhase[0], swapPhase[1]);
      drawBraid(context, layout.inset, 1, height, values, palette, layout, step, pulse);
    }

    if (!suppressRight) {
      // Mirror of the left braid, with the preview's right-side colors and periods.
      const mirrored = {
        a: palette.b,
        b: palette.a,
        highlightA: palette.highlightB,
        highlightB: palette.highlightA
      };
      const values = getStrandValues(amplitude, activity, swapPhase[2], swapPhase[3]);
      drawBraid(context, width - layout.inset, -1, height, values, mirrored, layout, step, pulse);
    }

    context.globalAlpha = 1;
    context.shadowBlur = 0;
    context.restore();
  }

  window.ParalineSideBraids = {
    getSideBraidsAudioMultiplier,
    getBraidLayout,
    getBraidSnapshot,
    drawSideBraids
  };
})();
