(() => {
  const { clamp01, getGlowMultiplier, hexToRgb } = window.ParalineShared;

  // ============================================================================
  // Edge Crystals: short glowing shards that flutter along the left/right edges.
  // Look follows EdgeCrystalsPreview.tsx (3-pass layered vector glow per shard).
  // Audio (60 Hz bands from the helper, or smoothedLevel as a fallback):
  //   overall level  -> how many shards are lit and how long they reach
  //   highs          -> sharp activation flicker and white-hot diamond tips,
  //                     plus a sparkle flash on each treble transient
  //   bass beats     -> outward shard bursts and a glow surge on each kick
  // ============================================================================

  const EDGE_CRYSTALS_COLORS = {
    blue: {
      primary: [108, 194, 255],
      secondary: [54, 126, 235]
    },
    purple: {
      primary: [192, 142, 255],
      secondary: [126, 88, 226]
    },
    red: {
      primary: [255, 112, 134],
      secondary: [226, 58, 92]
    },
    white: {
      primary: [244, 248, 255],
      secondary: [190, 214, 240]
    }
  };

  // Layered glow passes: `width` multiplies the core line width, `alpha`
  // multiplies the shard opacity. quality mirrors the preview exactly.
  const GLOW_PASSES = {
    quality: [
      { width: 6.0, alpha: 0.35, halo: true },
      { width: 3.0, alpha: 0.65, halo: true },
      { width: 1.0, alpha: 1.0 }
    ],
    balanced: [
      { width: 5.2, alpha: 0.33, halo: true },
      { width: 2.8, alpha: 0.62, halo: true },
      { width: 1.0, alpha: 1.0 }
    ],
    performance: [
      { width: 3.4, alpha: 0.5, halo: true },
      { width: 1.0, alpha: 1.0 }
    ]
  };

  const DEFAULT_FRAME_DELTA = 1 / 60;
  const MAX_FRAME_DELTA = 0.05;
  const MIN_FRAME_DELTA = 0.001;

  // Level followers (rates per second; preview energy uses 11 / 5).
  const ENERGY_ATTACK_RATE = 11;
  const ENERGY_RELEASE_RATE = 5;
  const HIGHS_ATTACK_RATE = 24;
  const HIGHS_RELEASE_RATE = 9;

  // Bass beat detection (same approach as Pulse Lines / Side Braids).
  const BASS_AVERAGE_RATE = 1.4;
  const BEAT_THRESHOLD_SCALE = 1.22;
  const BEAT_THRESHOLD_OFFSET = 0.035;
  const BEAT_MIN_RISE_RATE = 0.9;
  const BEAT_COOLDOWN = 0.18;
  const BEAT_ATTACK_WINDOW = 0.1;
  const BEAT_ATTACK_RATE = 30;
  const BEAT_DECAY_RATE = 6;      // half-life ~0.12 s

  // Treble transient (hi-hat / cymbal) sparkle.
  const HIGHS_AVERAGE_RATE = 3;
  const SPARKLE_MIN_ONSET = 0.02;
  const SPARKLE_MIN_RISE_RATE = 0.6;
  const SPARKLE_COOLDOWN = 0.07;
  const SPARKLE_DECAY_RATE = 11;  // half-life ~0.06 s

  // Visual response.
  const BEAT_BURST = 0.7;         // shard length x (1 + up to 0.7) on a full kick
  const BEAT_HALO_WIDTH = 0.35;   // halo width x (1 + 0.35 beat)
  const BEAT_HALO_ALPHA = 0.8;    // halo alpha x (1 + 0.8 beat)
  const BEAT_ACTIVATION = 0.25;
  const HIGHS_FLICKER = 0.4;
  const SPARKLE_ACTIVATION = 0.35;

  let strokes = [];
  let activeKey = "";
  let lastTime = null;
  let simTime = 0;
  let energy = 0.22;
  let bassLevel = 0;
  let highsLevel = 0;
  let bassAverage = null;
  let lastBass = 0;
  let lastBeatAt = -Infinity;
  let beatTarget = 0;
  let beatPulse = 0;
  let highsAverage = null;
  let lastHighs = 0;
  let lastSparkleAt = -Infinity;
  let sparkle = 0;

  let paletteCacheKey = null;
  let paletteCacheValue = null;

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function getEdgeCrystalsAudioMultiplier(settings = {}) {
    let base = 3.1;
    if (settings.flutterStyle === "soft") base = 2.1;
    if (settings.flutterStyle === "energetic") base = 4.2;

    if (settings.flutterStyle === "custom" && typeof settings.customSensitivity === "number") {
      return base * (settings.customSensitivity / 30);
    }
    return base;
  }

  // --- Settings -------------------------------------------------------------

  // Shard count per side at 1080p; scaled with screen height so spacing stays
  // proportional. customGap is the spacing slider (higher = sparser).
  function getCountPerSide(settings = {}, height = 1080) {
    let base;
    if (settings.density === "custom" && Number.isFinite(settings.customGap)) {
      base = 300 / clamp(settings.customGap, 2, 30);
    } else if (settings.density === "low") {
      base = 18;
    } else if (settings.density === "high") {
      base = 38;
    } else {
      base = 28;
    }
    const heightScale = clamp(height / 1080, 0.6, 2);
    return clamp(Math.round(base * heightScale), 5, 160);
  }

  function getFlutterProfile(settings = {}) {
    if (settings.flutterStyle === "custom") {
      const sensScale = Number.isFinite(settings.customSensitivity) ? clamp(settings.customSensitivity / 30, 0.2, 3.4) : 1.0;
      const speedScale = Number.isFinite(settings.customSpeed) ? clamp(settings.customSpeed / 30, 0.2, 3.4) : 1.0;
      return {
        baseLength: 10 * sensScale,
        audioLengthBoost: 24 * sensScale,
        flutterAmplitude: 3.8 * sensScale,
        verticalFlutter: 2.1 * sensScale,
        speed: 2.5 * speedScale,
        lineWidth: 2.2,
        activationBoost: 0.26 * sensScale
      };
    }

    if (settings.flutterStyle === "soft") {
      return {
        baseLength: 8,
        audioLengthBoost: 18,
        flutterAmplitude: 2.6,
        verticalFlutter: 1.4,
        speed: 1.8,
        lineWidth: 2,
        activationBoost: 0.18
      };
    }

    if (settings.flutterStyle === "energetic") {
      return {
        baseLength: 12,
        audioLengthBoost: 30,
        flutterAmplitude: 5,
        verticalFlutter: 2.8,
        speed: 3.4,
        lineWidth: 2.4,
        activationBoost: 0.36
      };
    }

    return {
      baseLength: 10,
      audioLengthBoost: 24,
      flutterAmplitude: 3.8,
      verticalFlutter: 2.1,
      speed: 2.5,
      lineWidth: 2.2,
      activationBoost: 0.26
    };
  }

  // 1.0 = medium. Custom slider value 30 (shown as 3.0 in settings) equals medium.
  function getCrystalGlowMultiplier(settings = {}) {
    if (settings.glowStrength === "custom") {
      const raw = Number.isFinite(settings.customGlowStrength)
        ? settings.customGlowStrength
        : (Number.isFinite(settings.customGlow) ? settings.customGlow : 30);
      return clamp(raw / 30, 0.2, 3.4);
    }
    return getGlowMultiplier(settings.glowStrength);
  }

  // Preview geometry is ~1x; desktop shards grow with sqrt(height) so they stay
  // crisp and readable without reaching far into the screen.
  function getDisplayScale(height) {
    return clamp(Math.sqrt(Math.max(1, height) / 360), 1, 2.6);
  }

  function getLineScale(height) {
    return clamp(Math.sqrt(Math.max(1, height) / 1080), 0.8, 1.5);
  }

  function getEdgeCrystalsSettingsColor(settings) {
    if (settings.colorStyle === "custom" && Array.isArray(settings.customColors)) {
      const key = JSON.stringify(settings.customColors);
      if (key !== paletteCacheKey) {
        const colors = settings.customColors
          .map((value) => (typeof value === "string" ? hexToRgb(value) : null))
          .filter(Boolean);
        paletteCacheKey = key;
        paletteCacheValue = {
          mode: "palette",
          colors: colors.length > 0 ? colors : [EDGE_CRYSTALS_COLORS.blue.primary, EDGE_CRYSTALS_COLORS.blue.secondary]
        };
      }
      return paletteCacheValue;
    }
    return EDGE_CRYSTALS_COLORS[settings.colorStyle] || EDGE_CRYSTALS_COLORS.blue;
  }

  function mixToWhite(color, amount) {
    return [
      Math.round(color[0] + (255 - color[0]) * amount),
      Math.round(color[1] + (255 - color[1]) * amount),
      Math.round(color[2] + (255 - color[2]) * amount)
    ];
  }

  function rgba(color, opacity) {
    return `rgba(${color[0]}, ${color[1]}, ${color[2]}, ${opacity})`;
  }

  // --- Shards ---------------------------------------------------------------

  function seededRandom(seed) {
    const value = Math.sin(seed * 12.9898) * 43758.5453;
    return value - Math.floor(value);
  }

  function createStroke(side, index, height, verticalInset) {
    const seed = index + (side === "left" ? 1.7 : 9.4);
    const randomA = seededRandom(seed);
    const randomB = seededRandom(seed + 2.1);
    const randomC = seededRandom(seed + 4.8);
    const randomD = seededRandom(seed + 7.3);
    const randomE = seededRandom(seed + 11.6);
    const safeHeight = Math.max(1, height - verticalInset * 2);

    return {
      side,
      yBase: verticalInset + randomA * safeHeight,
      phase: randomB * Math.PI * 2,
      speedSeed: 0.85 + randomC * 0.6,
      amplitudeSeed: 0.72 + randomD * 0.7,
      activationSeed: randomA,
      tiltSeed: randomC * 2 - 1,
      lengthSeed: 0.7 + randomB * 0.75,
      opacitySeed: 0.68 + randomD * 0.32,
      sparkleSeed: randomE
    };
  }

  function ensureThemeState(width, height, settings) {
    const countPerSide = getCountPerSide(settings, height);
    const nextKey = `${Math.round(width)}:${Math.round(height)}:${countPerSide}`;
    if (activeKey === nextKey) {
      return;
    }

    activeKey = nextKey;
    const verticalInset = 24 * clamp(height / 1080, 0.6, 2);
    strokes = [];
    for (let index = 0; index < countPerSide; index++) {
      strokes.push(createStroke("left", index, height, verticalInset));
      strokes.push(createStroke("right", index, height, verticalInset));
    }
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
        delta = DEFAULT_FRAME_DELTA; // clock reset: resync, keep current state
      } else {
        delta = Math.min(MAX_FRAME_DELTA, Math.max(MIN_FRAME_DELTA, raw));
      }
    }
    lastTime = time;
    return delta;
  }

  function follow(current, target, attackRate, releaseRate, delta) {
    const rate = target > current ? attackRate : releaseRate;
    return current + (target - current) * (1 - Math.exp(-rate * delta));
  }

  // Bands from the renderer, or the overall level for every band as a fallback.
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

  function updateAudio(delta, smoothedLevel, audioBands) {
    if (delta <= 0) {
      return;
    }

    const level = clamp01(Number.isFinite(smoothedLevel) ? smoothedLevel : 0);
    const bands = resolveBands(audioBands, level);
    simTime += delta;

    energy = follow(energy, level, ENERGY_ATTACK_RATE, ENERGY_RELEASE_RATE, delta);
    highsLevel = follow(highsLevel, bands.highs, HIGHS_ATTACK_RATE, HIGHS_RELEASE_RATE, delta);
    bassLevel = follow(bassLevel, bands.bass, ENERGY_ATTACK_RATE, ENERGY_RELEASE_RATE, delta);

    // Bass beat: sharp rise above the rolling bass average.
    if (bassAverage === null) {
      bassAverage = bands.bass;
      lastBass = bands.bass;
    }
    beatTarget *= Math.exp(-BEAT_DECAY_RATE * delta);
    const bassOnset = Math.max(0, bands.bass - bassAverage);
    const beatValue = 0.4 + 0.6 * clamp01(bassOnset / (0.25 + bassAverage * 0.75) * 0.7 + bands.bass * 0.3);
    if (simTime - lastBeatAt < BEAT_ATTACK_WINDOW && beatValue > beatTarget) {
      beatTarget = beatValue;
    }
    const bassRise = (bands.bass - lastBass) / delta;
    const bassThreshold = bassAverage * BEAT_THRESHOLD_SCALE + BEAT_THRESHOLD_OFFSET;
    if (bands.bass > bassThreshold && bassRise > BEAT_MIN_RISE_RATE && simTime - lastBeatAt >= BEAT_COOLDOWN) {
      lastBeatAt = simTime;
      beatTarget = Math.max(beatTarget, beatValue);
    }
    if (beatTarget < 1e-4) beatTarget = 0;
    if (beatTarget > beatPulse) {
      beatPulse += (beatTarget - beatPulse) * (1 - Math.exp(-BEAT_ATTACK_RATE * delta));
    } else {
      beatPulse = beatTarget;
    }
    bassAverage += (bands.bass - bassAverage) * (1 - Math.exp(-BASS_AVERAGE_RATE * delta));
    lastBass = bands.bass;

    // Treble sparkle: quick rise above the rolling highs average.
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
      sparkle = Math.max(sparkle, clamp01(0.5 + highsOnset * 3));
    }
    highsAverage += (bands.highs - highsAverage) * (1 - Math.exp(-HIGHS_AVERAGE_RATE * delta));
    lastHighs = bands.highs;
  }

  // --- Drawing --------------------------------------------------------------

  function shouldDrawSide(settings, side) {
    if (settings.edgeMode === "left") {
      return side === "left";
    }
    if (settings.edgeMode === "right") {
      return side === "right";
    }
    return true;
  }

  function strokeSegment(context, x1, y1, x2, y2) {
    context.beginPath();
    context.moveTo(x1, y1);
    context.lineTo(x2, y2);
    context.stroke();
  }

  function drawStroke(context, stroke, width, frame) {
    const { profile, colors, scale, lineWidth, passes, haloWidthScale, haloAlphaScale } = frame;

    const phase = simTime * profile.speed * stroke.speedSeed + stroke.phase;
    const activityWave = Math.sin(phase * 0.7 + stroke.activationSeed * Math.PI * 2) * 0.5 + 0.5;

    // Highs make individual shards flicker on and off; each treble hit lights
    // up a random subset; kicks wake everything a little.
    const flicker = (Math.sin(simTime * 19 * stroke.speedSeed + stroke.phase * 3) * 0.5 + 0.5) * highsLevel * HIGHS_FLICKER;
    const sparkleLift = sparkle * SPARKLE_ACTIVATION * (stroke.sparkleSeed > 0.45 ? 1 : 0.3);
    const activation = clamp01(
      (0.16 + energy * (0.66 + profile.activationBoost)) - stroke.activationSeed * 0.46 + activityWave * 0.34 +
      flicker + sparkleLift + beatPulse * BEAT_ACTIVATION
    );

    if (activation <= 0.05) {
      return;
    }

    const burst = 1 + BEAT_BURST * beatPulse * (0.6 + 0.4 * (stroke.amplitudeSeed - 0.72) / 0.7);
    const flutterX = Math.sin(phase * 1.6) * profile.flutterAmplitude * stroke.amplitudeSeed * (0.35 + energy * 0.9) * scale;
    const flutterY = Math.sin(phase * 1.1 + stroke.phase * 0.8) * profile.verticalFlutter * stroke.amplitudeSeed * (0.28 + energy * 0.55) * scale;
    const length = (profile.baseLength + energy * profile.audioLengthBoost) * stroke.lengthSeed * (0.75 + activation * 0.65) * scale * burst;
    const opacity = clamp(0.35 + activation * 0.55 + energy * 0.2, 0.32, 1) * stroke.opacitySeed;

    const drawSide = frame.isMirrored
      ? (stroke.side === "left" ? "right" : "left")
      : stroke.side;
    const y = stroke.yBase + flutterY;
    const edgeX = drawSide === "left" ? 2.5 : width - 2.5;
    const inward = drawSide === "left" ? 1 : -1;
    const startX = edgeX + inward * flutterX * 0.32;
    const endX = edgeX + inward * (length + flutterX);
    const tilt = stroke.tiltSeed * (0.6 + energy * 1.4) * scale;
    const startY = y - tilt;
    const endY = y + tilt;

    let color;
    if (colors.mode === "palette") {
      color = colors.colors[Math.floor(stroke.activationSeed * colors.colors.length) % colors.colors.length];
    } else {
      color = activation > 0.58 ? colors.primary : colors.secondary;
    }
    // Alpha lives in the color (like the preview) and each pass sets an
    // absolute globalAlpha, so dual-layer opacity scales every pass.
    context.strokeStyle = rgba(color, opacity.toFixed(3));

    for (const pass of passes) {
      if (pass.halo) {
        context.lineWidth = lineWidth * pass.width * haloWidthScale;
        context.globalAlpha = Math.min(1, opacity * pass.alpha * haloAlphaScale);
      } else {
        context.lineWidth = lineWidth;
        context.globalAlpha = opacity;
      }
      strokeSegment(context, startX, startY, endX, endY);
    }

    // White-hot diamond tip, driven by highs and treble sparkle.
    const diamond = clamp01(highsLevel * 0.7 + sparkle * (0.4 + 0.6 * stroke.sparkleSeed) - 0.18 - stroke.activationSeed * 0.2);
    if (diamond > 0.04) {
      const tipX = startX + (endX - startX) * 0.62;
      const tipY = startY + (endY - startY) * 0.62;
      context.strokeStyle = rgba(mixToWhite(color, 0.75), 1);
      context.lineWidth = Math.max(0.8, lineWidth * 0.55);
      context.globalAlpha = Math.min(1, opacity * diamond * 1.3);
      strokeSegment(context, tipX, tipY, endX, endY);
    }
  }

  function drawEdgeCrystals(options) {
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

    ensureThemeState(width, height, settings);
    updateAudio(getFrameDelta(time), smoothedLevel, audioBands);

    const glow = getCrystalGlowMultiplier(settings);
    const isMirrored = Boolean(settings.isMirrored);
    const frame = {
      profile: getFlutterProfile(settings),
      colors: getEdgeCrystalsSettingsColor(settings),
      scale: getDisplayScale(height),
      passes: GLOW_PASSES[performanceMode] || GLOW_PASSES.balanced,
      haloWidthScale: (0.75 + 0.25 * glow) * (1 + BEAT_HALO_WIDTH * beatPulse),
      haloAlphaScale: Math.pow(glow, 0.8) * (1 + BEAT_HALO_ALPHA * beatPulse),
      isMirrored
    };
    frame.lineWidth = frame.profile.lineWidth * getLineScale(height);

    // Single suppressed side: skip it. Both suppressed (center of three
    // displays): draw both so the center monitor never goes blank.
    const suppressed = settings.suppressedEdges || {};
    const suppressLeft = Boolean(suppressed.left && !suppressed.right);
    const suppressRight = Boolean(suppressed.right && !suppressed.left);

    context.save();
    context.shadowBlur = 0;
    context.shadowColor = "transparent";
    context.lineCap = "round";

    for (const stroke of strokes) {
      const drawSide = isMirrored
        ? (stroke.side === "left" ? "right" : "left")
        : stroke.side;
      if (!shouldDrawSide(settings, drawSide)) continue;
      if ((drawSide === "left" && suppressLeft) || (drawSide === "right" && suppressRight)) continue;
      drawStroke(context, stroke, width, frame);
    }

    context.globalAlpha = 1;
    context.shadowBlur = 0;
    context.restore();
  }

  // Read-only diagnostics (used by tests).
  function getCrystalSnapshot() {
    return {
      energy,
      bass: bassLevel,
      highs: highsLevel,
      beatPulse,
      sparkle,
      strokeCount: strokes.length,
      simTime
    };
  }

  window.ParalineEdgeCrystals = {
    getEdgeCrystalsAudioMultiplier,
    getCrystalSnapshot,
    drawEdgeCrystals
  };
})();
