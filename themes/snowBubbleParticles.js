(() => {
  const { clamp01, getGlowMultiplier, hexToRgb } = window.ParalineShared;

  // --- Palette ----------------------------------------------------------------
  // Each flake has a white core and a colored halo. Weights are the share of
  // flakes that use each color (preview: ~65% cyan-blue, ~35% rose-pink).
  const CYAN = [34, 211, 238];
  const ROSE = [244, 63, 94];
  const DEFAULT_PALETTE = { colors: [CYAN, ROSE], weights: [0.65, 0.35], aurora: [ROSE, CYAN] };
  const CUSTOM_WEIGHTS = { 1: [1], 2: [0.65, 0.35], 3: [0.5, 0.3, 0.2] };

  // --- Depth layers -----------------------------------------------------------
  // Radius in px at 1080p, medium size. Opacity is applied through globalAlpha.
  const DEPTHS = [
    { share: 0.35, radius: [2.2, 4.0], speed: 0.42, opacity: [0.28, 0.46] }, // background
    { share: 0.51, radius: [4.0, 8.0], speed: 0.82, opacity: [0.5, 0.8] },   // midground
    { share: 0.14, radius: [9.0, 15.0], speed: 1.35, opacity: [0.24, 0.4] }  // foreground bokeh
  ];

  // Fall speeds in px/s at 1080p. `surge` is the extra speed on a beat.
  const MOTION_PROFILES = {
    calm: { fall: 26, fallBoost: 34, drift: 14, surge: 18 },
    balanced: { fall: 36, fallBoost: 48, drift: 20, surge: 28 },
    energetic: { fall: 48, fallBoost: 66, drift: 28, surge: 40 }
  };

  const DENSITY_MAX = { low: 60, medium: 100, high: 150 };
  const SIZE_SCALE = { small: 0.72, medium: 1, large: 1.4 };
  const PERFORMANCE_DENSITY = { quality: 1, balanced: 1, performance: 0.7 };

  const DEFAULT_FRAME_DELTA = 1 / 60;
  const MAX_FRAME_DELTA = 0.05;
  const MIN_FRAME_DELTA = 0.001;
  const ENERGY_ATTACK_RATE = 14;
  const ENERGY_RELEASE_RATE = 4;
  const SLOW_ENERGY_RATE = 1.2;
  const PREPOPULATE_SHARE = 0.75;
  const MELT_START = 0.6;
  const AURORA_DEPTH = 0.28;
  const RNG_SEED = 0x5eed;

  let flakes = [];
  let activeKey = "";
  let lastTime = null;
  let simTime = 0;
  let energy = 0.2;
  let slowEnergy = 0.2;
  let beatPulse = 0;
  let spawnCarry = 0;
  let rngState = RNG_SEED;

  let paletteCacheKey = null;
  let paletteCacheValue = null;

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  // Deterministic PRNG (mulberry32) so a reset always produces the same snowfall.
  function random() {
    rngState = (rngState + 0x6d2b79f5) | 0;
    let t = rngState;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  function lerp(range, t) {
    return range[0] + (range[1] - range[0]) * t;
  }

  // --- Settings -----------------------------------------------------------------

  function getSnowBubbleAudioMultiplier(settings = {}) {
    if (settings.motionStyle === "custom" && Number.isFinite(settings.customSensitivity)) {
      return 3.1 * clamp(settings.customSensitivity / 30, 0.1, 3.4);
    }
    if (settings.motionStyle === "calm") {
      return 2.2;
    }
    if (settings.motionStyle === "energetic") {
      return 4.1;
    }
    return 3.1;
  }

  function getMotionProfile(settings = {}) {
    if (settings.motionStyle === "custom") {
      const speedScale = Number.isFinite(settings.customSpeed) ? clamp(settings.customSpeed / 30, 0.25, 3) : 1;
      const sensScale = Number.isFinite(settings.customSensitivity) ? clamp(settings.customSensitivity / 30, 0.2, 3) : 1;
      const base = MOTION_PROFILES.balanced;
      return {
        fall: base.fall * speedScale,
        fallBoost: base.fallBoost * speedScale * sensScale,
        drift: base.drift * Math.sqrt(speedScale),
        surge: base.surge * speedScale * sensScale
      };
    }
    return MOTION_PROFILES[settings.motionStyle] || MOTION_PROFILES.balanced;
  }

  // Density slider is a gap: higher customGap = fewer flakes (7 == medium).
  function getMaxFlakes(settings, width, performanceMode) {
    let base;
    if (settings.density === "custom" && Number.isFinite(settings.customGap)) {
      base = clamp(Math.round(700 / clamp(settings.customGap, 2, 30)), 24, 200);
    } else {
      base = DENSITY_MAX[settings.density] || DENSITY_MAX.medium;
    }
    const areaScale = settings.fallArea === "fullWidth" ? 1.5 : 1;
    const widthScale = clamp(width / 1920, 0.5, 2);
    const perfScale = PERFORMANCE_DENSITY[performanceMode] || 1;
    return Math.max(8, Math.round(base * areaScale * widthScale * perfScale));
  }

  // Particle Size slider (customThickness 1-20): 4 == medium.
  function getSizeScale(settings, height) {
    let scale;
    if (settings.particleSize === "custom" && Number.isFinite(settings.customThickness)) {
      scale = clamp(settings.customThickness / 4, 0.35, 3);
    } else {
      scale = SIZE_SCALE[settings.particleSize] || SIZE_SCALE.medium;
    }
    return scale * clamp(Math.sqrt(height / 1080), 0.75, 1.6);
  }

  function getSnowGlowMultiplier(settings = {}) {
    if (settings.glowStrength === "custom") {
      const raw = Number.isFinite(settings.customGlowStrength)
        ? settings.customGlowStrength
        : (Number.isFinite(settings.customGlow) ? settings.customGlow : 30);
      return clamp(raw / 30, 0.2, 3.4);
    }
    return getGlowMultiplier(settings.glowStrength);
  }

  function buildPaletteEntry(rgb) {
    const entry = {
      rgb,
      solid: `rgb(${rgb[0]}, ${rgb[1]}, ${rgb[2]})`,
      halo: `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, 0.55)`,
      clear: `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, 0)`,
      sprite: null
    };

    if (typeof document !== "undefined" && typeof document.createElement === "function") {
      try {
        const size = 64;
        const half = size * 0.5;
        const canvas = document.createElement("canvas");
        canvas.width = size;
        canvas.height = size;
        const sctx = canvas.getContext("2d");
        if (sctx) {
          const grad = sctx.createRadialGradient(half, half, 0, half, half, half);
          grad.addColorStop(0, "rgba(255, 255, 255, 1)");
          grad.addColorStop(0.35, entry.halo);
          grad.addColorStop(1, entry.clear);
          sctx.fillStyle = grad;
          sctx.fillRect(0, 0, size, size);
          entry.sprite = canvas;
        }
      } catch (_err) {
        // Ignore offscreen sprite creation issues and fall back to per-flake gradients.
      }
    }

    return entry;
  }

  // Custom colors (manual or adaptive/wallpaper) replace the preset when at least
  // one entry is valid hex. Invalid entries are dropped.
  function getSnowPalette(settings = {}) {
    const key = Array.isArray(settings.customColors) ? JSON.stringify(settings.customColors) : "";
    if (key === paletteCacheKey) {
      return paletteCacheValue;
    }

    let colors = DEFAULT_PALETTE.colors;
    let weights = DEFAULT_PALETTE.weights;
    let aurora = DEFAULT_PALETTE.aurora;

    if (Array.isArray(settings.customColors)) {
      const valid = [];
      for (const value of settings.customColors.slice(0, 3)) {
        const rgb = typeof value === "string" ? hexToRgb(value) : null;
        if (rgb) valid.push(rgb);
      }
      if (valid.length > 0) {
        colors = valid;
        weights = CUSTOM_WEIGHTS[valid.length];
        aurora = [valid[1] || valid[0], valid[0]];
      }
    }

    const cumulative = [];
    let sum = 0;
    for (const weight of weights) {
      sum += weight;
      cumulative.push(sum);
    }

    paletteCacheKey = key;
    paletteCacheValue = {
      entries: colors.map(buildPaletteEntry),
      cumulative,
      auroraTop: `rgba(${aurora[0][0]}, ${aurora[0][1]}, ${aurora[0][2]}, 0.727)`,
      auroraMid: `rgba(${aurora[1][0]}, ${aurora[1][1]}, ${aurora[1][2]}, 1)`,
      auroraEnd: `rgba(${aurora[1][0]}, ${aurora[1][1]}, ${aurora[1][2]}, 0)`
    };
    return paletteCacheValue;
  }

  function pickPaletteEntry(palette, roll) {
    for (let index = 0; index < palette.cumulative.length; index++) {
      if (roll < palette.cumulative[index]) return palette.entries[index];
    }
    return palette.entries[palette.entries.length - 1];
  }

  // --- Flakes -------------------------------------------------------------------

  function pickDepth(roll) {
    if (roll < DEPTHS[0].share) return 0;
    if (roll > 1 - DEPTHS[2].share) return 2;
    return 1;
  }

  // Melt depth: 18%-40% of the screen height. "middle" arches deepest at the center;
  // "fullWidth" is an even curtain with some variation.
  function createFlake(width, height, fullWidth, prePopulate) {
    const depth = pickDepth(random());
    const layer = DEPTHS[depth];

    let x;
    let limitY;
    if (fullWidth) {
      x = width * (0.02 + random() * 0.96);
      limitY = height * (0.24 + random() * 0.16);
    } else {
      const spawnWidth = width * 0.42;
      const offset = (random() + random() - 1) * spawnWidth * 0.5;
      x = width * 0.5 + offset;
      const centerStrength = 1 - Math.min(1, Math.abs(offset) / (spawnWidth * 0.5));
      limitY = height * (0.18 + 0.22 * Math.pow(centerStrength, 1.5) + (random() - 0.5) * 0.04);
    }
    limitY = clamp(limitY, height * 0.15, height * 0.42);

    const sizeRoll = random();
    const flake = {
      x,
      y: 0,
      depth,
      sizeRoll,
      speedSeed: layer.speed + random() * 0.3,
      driftSeed: 0.6 + random() * 0.8,
      driftPhase: random() * Math.PI * 2,
      driftDirection: random() > 0.5 ? 1 : -1,
      inwardBias: 0.8 + random() * 0.8,
      opacity: lerp(layer.opacity, random()),
      limitY,
      colorRoll: random(),
      turbulenceSpeed: 1.2 + random() * 2.2
    };

    const radius = lerp(layer.radius, sizeRoll);
    flake.y = prePopulate ? random() * limitY * 0.9 : -(radius + random() * 12);
    return flake;
  }

  function resetState(width, height, settings, performanceMode) {
    flakes = [];
    lastTime = null;
    simTime = 0;
    energy = 0.2;
    slowEnergy = 0.2;
    beatPulse = 0;
    spawnCarry = 0;
    rngState = RNG_SEED;

    const fullWidth = settings.fallArea === "fullWidth";
    const count = Math.round(getMaxFlakes(settings, width, performanceMode) * PREPOPULATE_SHARE);
    for (let index = 0; index < count; index++) {
      flakes.push(createFlake(width, height, fullWidth, true));
    }
  }

  // Only geometry changes reset the snowfall; other settings apply live.
  function ensureState(width, height, settings, performanceMode) {
    const key = `${Math.round(width)}:${Math.round(height)}:${settings.fallArea === "fullWidth" ? "full" : "middle"}`;
    if (key !== activeKey) {
      activeKey = key;
      resetState(width, height, settings, performanceMode);
    }
  }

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
        delta = DEFAULT_FRAME_DELTA; // clock reset: resync and keep the current snow
      } else {
        delta = Math.min(MAX_FRAME_DELTA, Math.max(MIN_FRAME_DELTA, raw));
      }
    }
    lastTime = time;
    return delta;
  }

  function updateEnergy(delta, smoothedLevel) {
    const target = clamp01(Number.isFinite(smoothedLevel) ? smoothedLevel : 0);
    const rate = target > energy ? ENERGY_ATTACK_RATE : ENERGY_RELEASE_RATE;
    energy += (target - energy) * (1 - Math.exp(-rate * delta));
    slowEnergy += (energy - slowEnergy) * (1 - Math.exp(-SLOW_ENERGY_RATE * delta));

    // A beat is a quick rise above the slow average; it decays like the preview.
    const transient = clamp01((energy - slowEnergy) * 2.5);
    beatPulse = Math.max(beatPulse * Math.pow(0.12, delta), transient);
  }

  function updateFlakes(width, height, delta, settings, performanceMode) {
    const fullWidth = settings.fallArea === "fullWidth";
    const motion = getMotionProfile(settings);
    const maxFlakes = getMaxFlakes(settings, width, performanceMode);
    const heightScale = clamp(height / 1080, 0.5, 2.5);

    const spawnRate = maxFlakes * (0.1 + energy * 0.16);
    spawnCarry = Math.min(3, spawnCarry + delta * spawnRate);
    while (spawnCarry >= 1 && flakes.length < maxFlakes) {
      flakes.push(createFlake(width, height, fullWidth, false));
      spawnCarry -= 1;
    }

    const centerX = width * 0.5;
    const pullStrength = fullWidth ? 0.004 : 0.02;
    const globalWind = Math.sin(simTime * 0.4) * 0.42 * motion.drift * 0.7 * heightScale;
    const fallSpeed = (motion.fall + energy * motion.fallBoost) * heightScale;
    const surge = beatPulse * motion.surge * heightScale;

    let kept = 0;
    for (let index = 0; index < flakes.length; index++) {
      const flake = flakes[index];
      const driftOsc = Math.sin(simTime * 0.6 * flake.driftSeed + flake.driftPhase) *
        motion.drift * heightScale * flake.driftSeed * (0.4 + energy * 0.6);
      const centerPull = (centerX - flake.x) * pullStrength * flake.inwardBias;
      const turbulence = Math.sin(simTime * flake.turbulenceSpeed + flake.driftPhase) * 3 * heightScale * (0.5 + energy * 0.5);

      flake.x += (driftOsc * flake.driftDirection + globalWind + centerPull + turbulence) * delta;
      flake.y += (fallSpeed * flake.speedSeed + surge) * delta;

      const outOfBoundsX = flake.x < -width * 0.1 || flake.x > width * 1.1;
      const melted = flake.y > flake.limitY;
      if (!outOfBoundsX && !melted) {
        flakes[kept++] = flake;
      }
    }
    flakes.length = kept;
  }

  // --- Drawing ------------------------------------------------------------------

  function getMeltFade(flake) {
    const meltStart = flake.limitY * MELT_START;
    if (flake.y < meltStart) return 1;
    return clamp01((flake.limitY - flake.y) / (flake.limitY - meltStart));
  }

  function drawAurora(context, width, height, palette, glow) {
    const depth = height * AURORA_DEPTH;
    const breathe = 1 + 0.15 * Math.sin(simTime * 0.5);
    const intensity = (0.03 + energy * 0.08 + beatPulse * 0.04) * Math.sqrt(glow) * breathe;

    const gradient = context.createLinearGradient(0, 0, 0, depth);
    gradient.addColorStop(0, palette.auroraTop);
    gradient.addColorStop(0.3, palette.auroraMid);
    gradient.addColorStop(1, palette.auroraEnd);

    context.globalAlpha = clamp(intensity * 1.1, 0, 0.35);
    context.fillStyle = gradient;
    context.beginPath();
    context.rect(0, 0, width, depth);
    context.fill();
  }

  function drawFlake(context, flake, palette, sizeScale, glow, useGradients) {
    const fade = getMeltFade(flake);
    if (fade <= 0) return;

    const layer = DEPTHS[flake.depth];
    const baseRadius = lerp(layer.radius, flake.sizeRoll) * sizeScale;
    const radius = baseRadius * (0.85 + energy * 0.24 + beatPulse * 0.15) * (0.75 + 0.25 * glow);
    const opacity = clamp(flake.opacity * fade * (0.75 + energy * 0.25) * (0.85 + 0.15 * glow), 0, 1);
    if (opacity <= 0.003 || radius <= 0.1) return;

    const entry = pickPaletteEntry(palette, flake.colorRoll);

    if (useGradients) {
      context.globalAlpha = opacity;
      if (entry.sprite && typeof context.drawImage === "function") {
        context.drawImage(entry.sprite, flake.x - radius, flake.y - radius, radius * 2, radius * 2);
      } else {
        const gradient = context.createRadialGradient(flake.x, flake.y, 0, flake.x, flake.y, radius);
        gradient.addColorStop(0, "rgba(255, 255, 255, 1)");
        gradient.addColorStop(0.35, entry.halo);
        gradient.addColorStop(1, entry.clear);
        context.fillStyle = gradient;
        context.beginPath();
        context.arc(flake.x, flake.y, radius, 0, Math.PI * 2);
        context.fill();
      }
      return;
    }

    // Performance: soft colored halo disc + small white core, no gradients or blur.
    context.globalAlpha = opacity * 0.35;
    context.fillStyle = entry.solid;
    context.beginPath();
    context.arc(flake.x, flake.y, radius * 0.7, 0, Math.PI * 2);
    context.fill();

    context.globalAlpha = opacity;
    context.fillStyle = "rgb(255, 255, 255)";
    context.beginPath();
    context.arc(flake.x, flake.y, Math.max(0.6, radius * 0.25), 0, Math.PI * 2);
    context.fill();
  }

  function drawSnowBubbleParticles(options) {
    const {
      context,
      width,
      height,
      time,
      smoothedLevel,
      settings,
      performanceMode = "balanced"
    } = options;

    if (settings && settings.suppressedEdges && settings.suppressedEdges.top) {
      if (Number.isFinite(time)) {
        lastTime = time;
      }
      return;
    }

    if (!context || !(width > 0) || !(height > 0)) {
      return;
    }

    const safeSettings = settings || {};
    ensureState(width, height, safeSettings, performanceMode);

    const delta = getFrameDelta(time);
    if (delta > 0) {
      simTime += delta;
      updateEnergy(delta, smoothedLevel);
      updateFlakes(width, height, delta, safeSettings, performanceMode);
    }

    const palette = getSnowPalette(safeSettings);
    const glow = getSnowGlowMultiplier(safeSettings);
    const sizeScale = getSizeScale(safeSettings, height);
    const useGradients = performanceMode !== "performance";

    context.save();
    context.shadowBlur = 0;
    context.shadowColor = "transparent";

    drawAurora(context, width, height, palette, glow);

    // Back to front: background, midground, foreground bokeh.
    for (let depth = 0; depth < DEPTHS.length; depth++) {
      for (const flake of flakes) {
        if (flake.depth === depth) {
          drawFlake(context, flake, palette, sizeScale, glow, useGradients);
        }
      }
    }

    context.globalAlpha = 1;
    context.shadowBlur = 0;
    context.restore();
  }

  // Read-only diagnostics (used by tests).
  function getSnowSnapshot() {
    return {
      count: flakes.length,
      energy,
      beatPulse,
      flakes: flakes.map((f) => ({ x: f.x, y: f.y, depth: f.depth, limitY: f.limitY }))
    };
  }

  window.ParalineSnowBubbleParticles = {
    getSnowBubbleAudioMultiplier,
    getSnowSnapshot,
    drawSnowBubbleParticles
  };
})();
