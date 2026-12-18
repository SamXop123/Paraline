(() => {
  const { clamp01, hexToRgb } = window.ParalineShared;

  // ============================================================================
  // Synthwave Horizon: a low-profile outrun grid along the bottom edge.
  // Look follows SynthwaveHorizonPreview.tsx, with layered vector glow instead
  // of shadowBlur. Audio (audioBands, or smoothedLevel as a fallback):
  //   bass beats -> grid shockwave rolling toward the viewer + micro-sun flash
  //   mids       -> terrain ripple height on the transverse grid lines
  //   highs      -> horizon laser filament flare
  // ============================================================================

  const SYNTHWAVE_PALETTES = {
    outrun: {
      grid: [0, 242, 254],       // Electric Cyan #00f2fe
      horizon: [255, 0, 128],    // Hot Neon Magenta #ff007f
      accent: [255, 230, 0],     // Laser Sun Gold #ffe600
      glow: [255, 0, 128]
    },
    sunset: {
      grid: [255, 107, 53],      // Warm Amber #ff6b35
      horizon: [255, 30, 86],    // Crimson Rose
      accent: [255, 220, 90],    // Warm Gold
      glow: [255, 70, 50]
    },
    neonPink: {
      grid: [255, 60, 180],      // Pure Pink
      horizon: [255, 20, 140],
      accent: [255, 180, 230],
      glow: [255, 30, 150]
    },
    electricCyan: {
      grid: [0, 245, 255],       // High Voltage Cyan
      horizon: [0, 160, 255],
      accent: [160, 240, 255],
      glow: [0, 200, 255]
    }
  };

  // Glow passes for lines that glow: `width` x line width, `alpha` x glow scale.
  // The core pass is drawn for every line; performance mode keeps only the
  // horizon laser's single halo.
  const GLOW_PASSES = {
    quality: [
      { width: 4.5, alpha: 0.16 },
      { width: 2.2, alpha: 0.36 }
    ],
    balanced: [
      { width: 4.0, alpha: 0.15 },
      { width: 2.0, alpha: 0.34 }
    ],
    performance: []
  };
  const PERFORMANCE_LASER_HALO = [{ width: 3.0, alpha: 0.3 }];

  const DEFAULT_FRAME_DELTA = 1 / 60;
  const MAX_FRAME_DELTA = 0.05;
  const MIN_FRAME_DELTA = 0.001;
  const BAND_ATTACK_RATE = 16;
  const BAND_RELEASE_RATE = 6;

  // Bass beat detection (same approach as the other v3.0 themes).
  const BASS_AVERAGE_RATE = 1.4;
  const BEAT_THRESHOLD_SCALE = 1.22;
  const BEAT_THRESHOLD_OFFSET = 0.035;
  const BEAT_MIN_RISE_RATE = 0.9;
  const BEAT_COOLDOWN = 0.18;
  const SUN_FLASH_DECAY_RATE = 5;
  const SHOCKWAVE_SPEED = 2.2;   // shockwave travel per second (0..1 depth)

  // Internal animation state (advanced only when the clock moves).
  let lastTime = null;
  let simTime = 0;
  let gridScrollOffset = 0;
  let shockwaveProgress = 0;
  let sunFlash = 0;
  const bandLevels = { bass: 0, mids: 0, highs: 0 };
  let bassAverage = null;
  let lastBass = 0;
  let lastBeatAt = -Infinity;

  let paletteCacheKey = null;
  let paletteCacheValue = null;

  function getSynthwaveHorizonAudioMultiplier() {
    return 3.8;
  }

  function getGlowMultiplierValue(settings = {}) {
    const strength = settings.glowStrength || "medium";
    if (strength === "soft") return 0.55;
    if (strength === "strong") return 1.65;
    if (strength === "custom") {
      const customVal = Number.isFinite(settings.customGlowStrength)
        ? settings.customGlowStrength
        : (Number.isFinite(settings.customGlow) ? settings.customGlow : 30);
      return Math.max(0.2, Math.min(3.5, customVal / 30));
    }
    return 1.0;
  }

  // Custom colors: color 1 = horizon, 2 = grid, 3 = sun accent. Each invalid
  // entry falls back to the matching outrun color, so bad hex never crashes.
  function getPalette(settings = {}) {
    if (settings.colorStyle === "custom" && Array.isArray(settings.customColors)) {
      const key = JSON.stringify(settings.customColors);
      if (key !== paletteCacheKey) {
        const parse = (value) => (typeof value === "string" ? hexToRgb(value) : null);
        const base = SYNTHWAVE_PALETTES.outrun;
        const horizon = parse(settings.customColors[0]) || base.horizon;
        paletteCacheKey = key;
        paletteCacheValue = {
          grid: parse(settings.customColors[1]) || base.grid,
          horizon,
          accent: parse(settings.customColors[2]) || base.accent,
          glow: horizon
        };
      }
      return paletteCacheValue;
    }
    return SYNTHWAVE_PALETTES[settings.colorStyle] || SYNTHWAVE_PALETTES.outrun;
  }

  // Low-profile edge height so it never intrudes on active windows or input areas
  function getHorizonHeight(height, settings = {}) {
    if (settings.horizonHeight === "low") return 26;
    if (settings.horizonHeight === "tall") return 54;
    return 38;
  }

  function getGridSpeed(settings = {}) {
    if (settings.speed === "calm") return 0.4;
    if (settings.speed === "energetic") return 1.4;
    if (settings.speed === "custom" && Number.isFinite(settings.customSpeed)) {
      return 0.8 * (settings.customSpeed / 30);
    }
    return 0.8;
  }

  function getThicknessScale(settings = {}) {
    return Number.isFinite(settings.customThickness) && settings.customThickness > 0
      ? settings.customThickness / 4
      : 1.0;
  }

  // --- Audio / motion -------------------------------------------------------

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
        delta = DEFAULT_FRAME_DELTA; // clock reset: resync
      } else {
        delta = Math.min(MAX_FRAME_DELTA, Math.max(MIN_FRAME_DELTA, raw));
      }
    }
    lastTime = time;
    return delta;
  }

  function resolveBands(audioBands, level) {
    const valid = audioBands &&
      Number.isFinite(audioBands.bass) &&
      Number.isFinite(audioBands.mids) &&
      Number.isFinite(audioBands.highs);
    if (valid) {
      return { bass: clamp01(audioBands.bass), mids: clamp01(audioBands.mids), highs: clamp01(audioBands.highs) };
    }
    return { bass: level, mids: level, highs: level };
  }

  function updateMotion(delta, level, bands, settings) {
    simTime += delta;

    for (const key of ["bass", "mids", "highs"]) {
      const rate = bands[key] > bandLevels[key] ? BAND_ATTACK_RATE : BAND_RELEASE_RATE;
      bandLevels[key] += (bands[key] - bandLevels[key]) * (1 - Math.exp(-rate * delta));
    }

    gridScrollOffset = (gridScrollOffset + delta * getGridSpeed(settings) * (0.6 + level * 2.0)) % 1.0;

    if (bassAverage === null) {
      bassAverage = bands.bass;
      lastBass = bands.bass;
    }
    const rise = (bands.bass - lastBass) / delta;
    const threshold = bassAverage * BEAT_THRESHOLD_SCALE + BEAT_THRESHOLD_OFFSET;
    if (bands.bass > threshold && rise > BEAT_MIN_RISE_RATE && simTime - lastBeatAt >= BEAT_COOLDOWN) {
      lastBeatAt = simTime;
      shockwaveProgress = 0.01;
      const onset = Math.max(0, bands.bass - bassAverage);
      sunFlash = Math.max(sunFlash, clamp01(0.5 + (onset / (0.25 + bassAverage * 0.75)) * 0.5));
    }
    bassAverage += (bands.bass - bassAverage) * (1 - Math.exp(-BASS_AVERAGE_RATE * delta));
    lastBass = bands.bass;

    sunFlash *= Math.exp(-SUN_FLASH_DECAY_RATE * delta);
    if (sunFlash < 1e-4) sunFlash = 0;

    if (shockwaveProgress > 0) {
      shockwaveProgress += delta * SHOCKWAVE_SPEED;
      if (shockwaveProgress > 1.0) shockwaveProgress = 0;
    }
  }

  // --- Drawing --------------------------------------------------------------

  // Strokes the current path with optional halo passes, then the core.
  function strokeLayered(context, buildPath, lineWidth, halos, haloWidthScale, haloAlphaScale) {
    for (const pass of halos) {
      context.lineWidth = lineWidth * pass.width * haloWidthScale;
      context.globalAlpha = clamp01(pass.alpha * haloAlphaScale);
      buildPath();
      context.stroke();
    }
    context.lineWidth = lineWidth;
    context.globalAlpha = 1;
    buildPath();
    context.stroke();
  }

  function drawSynthwaveHorizon(options) {
    const {
      context,
      width,
      height,
      time,
      smoothedLevel = 0,
      audioBands,
      settings = {},
      performanceMode = "balanced"
    } = options;

    if (!context || !(width > 0) || !(height > 0)) return;
    if (settings.suppressedEdges?.bottom) {
      if (Number.isFinite(time)) {
        lastTime = time;
      }
      return;
    }

    const level = clamp01(Number.isFinite(smoothedLevel) ? smoothedLevel : 0);
    const delta = getFrameDelta(time);
    if (delta > 0) {
      updateMotion(delta, level, resolveBands(audioBands, level), settings);
    }

    // Reduced-opacity ambient baseline (0.18) that surges with the music, so the
    // grid never fully disappears in silence.
    const presence = 0.18 + clamp01((level - 0.02) * 3.2) * 0.82;

    const palette = getPalette(settings);
    const horizonH = getHorizonHeight(height, settings);
    const horizonY = height - horizonH;
    const glowMultiplier = getGlowMultiplierValue(settings);
    const glowAlphaMult = Math.min(1.5, 0.65 + glowMultiplier * 0.35);
    const thicknessScale = getThicknessScale(settings);
    const isPerf = performanceMode === "performance";
    const halos = GLOW_PASSES[performanceMode] || GLOW_PASSES.balanced;
    const haloWidthScale = 0.75 + 0.25 * glowMultiplier;
    const haloAlphaScale = Math.min(1.8, Math.pow(glowMultiplier, 0.8)) * (0.45 + 0.55 * presence);

    const vanishingX = width * 0.5;
    const vanishingY = horizonY;
    const grid = palette.grid;

    context.save();
    context.shadowBlur = 0;
    context.shadowColor = "transparent";
    context.lineCap = "round";
    context.lineJoin = "round";

    // ─── 1. Rolling perspective transverse (horizontal) grid lines ───────────
    const numHorizontalLines = isPerf ? 5 : 8;
    const steps = isPerf ? 14 : 24;
    const stepX = width / steps;
    for (let i = 0; i < numHorizontalLines; i++) {
      const rawDepth = (i / numHorizontalLines + gridScrollOffset / numHorizontalLines) % 1.0;
      const depth = Math.pow(rawDepth, 2.0);
      const lineY = horizonY + depth * horizonH;
      const depthFade = Math.pow(depth, 1.4);
      const lineAlpha = Math.min(1.0, depthFade * (0.35 + level * 0.65) * presence * glowAlphaMult);
      if (lineAlpha < 0.01) continue;

      let shockBoost = 0;
      if (shockwaveProgress > 0) {
        const dist = Math.abs(rawDepth - shockwaveProgress);
        if (dist < 0.15) {
          shockBoost = (1.0 - dist / 0.15) * 0.7 * Math.max(presence, 0.5);
        }
      }

      const r = Math.min(255, Math.round(grid[0] + shockBoost * 80));
      const g = Math.min(255, Math.round(grid[1] + shockBoost * 80));
      const b = Math.min(255, Math.round(grid[2] + shockBoost * 80));
      const alpha = Math.min(1.0, lineAlpha + shockBoost);
      const lineWidth = Math.max(0.6, (0.7 + depth * 1.5) * thicknessScale * (1 + shockBoost * 0.6));

      // Terrain ripple driven by mids, strictly contained in the edge strip.
      const rippleAmp = bandLevels.mids * 4.5 * (1.0 - depth * 0.5) * presence;
      const buildPath = () => {
        context.beginPath();
        for (let s = 0; s <= steps; s++) {
          const x = s * stepX;
          const normX = (x - vanishingX) / (width * 0.5);
          const wave = Math.sin(normX * Math.PI * 3.5 + simTime * 3.0) * rippleAmp * Math.exp(-Math.abs(normX) * 0.8);
          if (s === 0) context.moveTo(x, lineY - wave);
          else context.lineTo(x, lineY - wave);
        }
      };

      context.strokeStyle = `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`;
      const lineHalos = (depth > 0.5 || shockBoost > 0) ? halos : [];
      strokeLayered(context, buildPath, lineWidth, lineHalos, haloWidthScale, haloAlphaScale * (1 + shockBoost));
    }

    // ─── 2. Longitudinal radiating perspective beams ─────────────────────────
    const numVerticalLines = isPerf ? 12 : 18;
    const spreadWidth = width * 1.3;
    const startX = vanishingX - spreadWidth * 0.5;
    const stepSpread = spreadWidth / numVerticalLines;
    for (let j = 0; j <= numVerticalLines; j++) {
      const bottomX = startX + j * stepSpread;
      const normFromCenter = (bottomX - vanishingX) / (spreadWidth * 0.5);
      const centerFade = 1.0 - Math.min(1.0, Math.abs(normFromCenter) * 0.4);
      const beamAlpha = Math.min(1.0, (0.25 + level * 0.6) * centerFade * presence * glowAlphaMult);
      if (beamAlpha < 0.01) continue;

      const lineWidth = Math.max(0.5, (0.8 + level * 0.8) * thicknessScale);
      const grad = context.createLinearGradient(vanishingX, vanishingY, bottomX, height);
      grad.addColorStop(0.0, "rgba(0,0,0,0)");
      grad.addColorStop(0.3, `rgba(${grid[0]}, ${grid[1]}, ${grid[2]}, ${(beamAlpha * 0.3).toFixed(3)})`);
      grad.addColorStop(1.0, `rgba(${grid[0]}, ${grid[1]}, ${grid[2]}, ${beamAlpha.toFixed(3)})`);

      const buildPath = () => {
        context.beginPath();
        context.moveTo(vanishingX, vanishingY);
        context.lineTo(bottomX, height);
      };
      context.strokeStyle = grad;
      strokeLayered(context, buildPath, lineWidth, Math.abs(normFromCenter) < 0.4 ? halos : [], haloWidthScale, haloAlphaScale);
    }

    // ─── 3. Horizon laser filament, flared by highs ──────────────────────────
    const highs = bandLevels.highs;
    const laserAlpha = Math.min(1.0, (0.4 + level * 0.6 + highs * 0.35) * presence * glowAlphaMult);
    const horizonGrad = context.createLinearGradient(0, 0, width, 0);
    const edgeStop = `rgba(${grid[0]}, ${grid[1]}, ${grid[2]}, ${(laserAlpha * 0.5).toFixed(3)})`;
    horizonGrad.addColorStop(0.0, edgeStop);
    horizonGrad.addColorStop(0.5, `rgba(${palette.horizon[0]}, ${palette.horizon[1]}, ${palette.horizon[2]}, ${laserAlpha.toFixed(3)})`);
    horizonGrad.addColorStop(1.0, edgeStop);
    context.strokeStyle = horizonGrad;
    const laserWidth = Math.max(0.8, 1.0 + level * 1.2 + highs * 1.4);
    const laserHalos = isPerf ? PERFORMANCE_LASER_HALO : halos;
    strokeLayered(
      context,
      () => {
        context.beginPath();
        context.moveTo(0, horizonY);
        context.lineTo(width, horizonY);
      },
      laserWidth,
      laserHalos,
      haloWidthScale * (1 + highs * 0.6),
      haloAlphaScale * (1 + highs * 1.2)
    );

    // ─── 4. Center micro-sun on the horizon, flashing on bass kicks ──────────
    const showSun = settings.sunPulse !== "off";
    if (showSun && (level > 0.08 || sunFlash > 0.02)) {
      const coreIntensity = clamp01(clamp01((level - 0.08) * 2.5) * presence * glowAlphaMult + sunFlash * 0.6);
      const coreRadius = Math.min(22, 6 + level * 10 + sunFlash * 6);
      const sunGrad = context.createRadialGradient(vanishingX, horizonY, 1, vanishingX, horizonY, coreRadius);
      sunGrad.addColorStop(0.0, `rgba(${palette.accent[0]}, ${palette.accent[1]}, ${palette.accent[2]}, ${(coreIntensity * 0.9).toFixed(3)})`);
      sunGrad.addColorStop(0.5, `rgba(${palette.horizon[0]}, ${palette.horizon[1]}, ${palette.horizon[2]}, ${(coreIntensity * 0.5).toFixed(3)})`);
      sunGrad.addColorStop(1.0, "rgba(0, 0, 0, 0)");
      context.globalAlpha = 1;
      context.beginPath();
      context.arc(vanishingX, horizonY, coreRadius, Math.PI, 0, false);
      context.fillStyle = sunGrad;
      context.fill();
    }

    context.globalAlpha = 1;
    context.shadowBlur = 0;
    context.restore();
  }

  // Read-only diagnostics (used by tests).
  function getSynthwaveSnapshot() {
    return { ...bandLevels, shockwaveProgress, sunFlash, gridScrollOffset, simTime };
  }

  window.ParalineSynthwaveHorizon = {
    getSynthwaveHorizonAudioMultiplier,
    getSynthwaveSnapshot,
    drawSynthwaveHorizon
  };
})();
