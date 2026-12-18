(() => {
  const { clamp01, hexToRgb } = window.ParalineShared;

  // ============================================================================
  // Ripple Flow: broken wavefront segments travelling outward from the middle
  // of the side edges (sideRipples) or the bottom edge (flatRipples).
  // Look follows RippleFlowPreview.tsx (3-pass layered vector glow).
  // Audio (audioBands, or smoothedLevel as a fallback):
  //   bass beats -> a brighter, wider, faster "surge" wavefront per kick
  //   mids       -> travel speed
  //   highs      -> sparkle in the break gaps of each segment
  // ============================================================================

  const RIPPLE_FLOW_COLORS = {
    red: [255, 78, 108],
    blue: [92, 186, 255],
    white: [245, 248, 255]
  };

  const GLOW_PASSES = {
    quality: [
      { width: 6.0, alpha: 0.12, halo: true },
      { width: 3.0, alpha: 0.32, halo: true },
      { width: 1.0, alpha: 1.0 }
    ],
    balanced: [
      { width: 5.2, alpha: 0.12, halo: true },
      { width: 2.8, alpha: 0.3, halo: true },
      { width: 1.0, alpha: 1.0 }
    ],
    performance: [
      { width: 3.4, alpha: 0.22, halo: true },
      { width: 1.0, alpha: 1.0 }
    ]
  };

  const DEFAULT_FRAME_DELTA = 1 / 60;
  const MAX_FRAME_DELTA = 0.05;
  const MIN_FRAME_DELTA = 0.001;
  const ENERGY_RATE = 5;
  const BAND_ATTACK_RATE = 18;
  const BAND_RELEASE_RATE = 6;

  // Bass beat detection (same approach as the other v3.0 themes).
  const BASS_AVERAGE_RATE = 1.4;
  const BEAT_THRESHOLD_SCALE = 1.22;
  const BEAT_THRESHOLD_OFFSET = 0.035;
  const BEAT_MIN_RISE_RATE = 0.9;
  const BEAT_COOLDOWN = 0.18;
  const BEAT_DECAY_RATE = 6;
  // A surge front keeps absorbing the rising hit briefly.
  const SURGE_ATTACK_WINDOW = 0.1;

  // Surge styling at full strength.
  const SURGE_WIDTH = 0.6;      // core width x (1 + 0.6)
  const SURGE_LENGTH = 0.5;     // segment length x (1 + 0.5)
  const SURGE_HALO = 0.9;       // halo alpha x (1 + 0.9)
  const SURGE_SPEED = 0.35;     // travel speed x (1 + 0.35)
  const HIGHS_GAP = 2.5;        // break gap x (1 + 2.5 x highs)

  // Side mode travel was tuned for a 540 px half-span (1080p height); wider
  // spans speed up so a front reaches the edge in about the same time.
  const REFERENCE_HALF_SPAN = 540;

  let wavefronts = [];
  let lastTime = null;
  let simTime = 0;
  let nextSpawnAt = 0;
  let smoothedEnergy = 0.22;
  let waveSequence = 0;
  let activeKey = "";
  const bandLevels = { bass: 0, mids: 0, highs: 0 };
  let bassAverage = null;
  let lastBass = 0;
  let lastBeatAt = -Infinity;
  let beatPulse = 0;
  const HEX_COLOR_PATTERN = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function normalizeHexColor(color) {
    if (typeof color !== "string" || !HEX_COLOR_PATTERN.test(color)) {
      return null;
    }
    if (color.length === 4) {
      return `#${color.slice(1).split("").map((channel) => channel + channel).join("")}`;
    }
    return color;
  }

  function getRippleFlowAudioMultiplier(settings = {}) {
    if (settings.sensitivity === "custom" && Number.isFinite(settings.customSensitivity)) {
      return 3.2 * clamp(settings.customSensitivity / 30, 0.2, 3.4);
    }
    if (settings.sensitivity === "low") {
      return 2.2;
    }
    if (settings.sensitivity === "high") {
      return 4.4;
    }
    return 3.2;
  }

  function getRippleProfile(settings = {}) {
    if (settings.intensity === "custom") {
      const scale = Number.isFinite(settings.customSensitivity)
        ? clamp(settings.customSensitivity / 30, 0.35, 2.5)
        : 1.0;
      return {
        maxFronts: Math.max(4, Math.min(10, Math.round(6 * (0.75 + 0.25 * scale)))),
        segmentLength: 20 * (0.7 + 0.3 * scale),
        lineWidth: 1.85 * (0.8 + 0.2 * scale),
        baseSpeed: 76 * (0.75 + 0.25 * scale),
        audioBoost: 124 * scale,
        spawnInterval: Math.max(0.42, Math.min(0.95, 0.66 / Math.sqrt(scale))),
        fadePower: 1.3,
        verticalPulse: 3.4 * scale,
        breakAmount: 0.09,
        alpha: clamp(0.74 * (0.78 + 0.22 * scale), 0.45, 0.96)
      };
    }

    if (settings.intensity === "low") {
      return {
        maxFronts: 5,
        segmentLength: 16,
        lineWidth: 1.5,
        baseSpeed: 64,
        audioBoost: 96,
        spawnInterval: 0.82,
        fadePower: 1.45,
        verticalPulse: 2.4,
        breakAmount: 0.06,
        alpha: 0.62
      };
    }

    if (settings.intensity === "high") {
      return {
        maxFronts: 8,
        segmentLength: 26,
        lineWidth: 2.25,
        baseSpeed: 92,
        audioBoost: 154,
        spawnInterval: 0.54,
        fadePower: 1.18,
        verticalPulse: 4.8,
        breakAmount: 0.13,
        alpha: 0.88
      };
    }

    return {
      maxFronts: 6,
      segmentLength: 20,
      lineWidth: 1.85,
      baseSpeed: 76,
      audioBoost: 124,
      spawnInterval: 0.66,
      fadePower: 1.3,
      verticalPulse: 3.4,
      breakAmount: 0.09,
      alpha: 0.74
    };
  }

  function ensureThemeState(width, height, settings) {
    const nextKey = `${Math.round(width)}:${Math.round(height)}:${settings.mode}`;
    if (activeKey === nextKey) {
      return;
    }
    activeKey = nextKey;
    wavefronts = [];
    nextSpawnAt = simTime;
    waveSequence = 0;
  }

  function createWavefront(profile, surge = 0) {
    const sequenceOffset = waveSequence % 4;
    waveSequence += 1;

    return {
      distance: 0,
      speedScale: 0.94 + sequenceOffset * 0.035,
      bornAt: simTime,
      phase: sequenceOffset * Math.PI * 0.5,
      alphaScale: surge > 0 ? 1 : 1 - sequenceOffset * 0.045,
      segmentScale: 1 - sequenceOffset * 0.035,
      maxDistancePadding: profile.segmentLength * (0.7 + SURGE_LENGTH * surge),
      surge
    };
  }

  function rgba(color, opacity) {
    return `rgba(${color[0]}, ${color[1]}, ${color[2]}, ${opacity})`;
  }

  function mixChannel(a, b, t) {
    return Math.round(a + (b - a) * t);
  }

  // Returns either a plain [r,g,b] array (solid) or
  // { mode: "gradient", stops: [[r,g,b], ...] } for custom multi-color.
  function getRippleFlowColor(settings = {}) {
    if (settings.colorStyle === "custom" && Array.isArray(settings.customColors) && settings.customColors.length) {
      const stops = settings.customColors
        .map((c) => {
          const norm = normalizeHexColor(c);
          return norm ? hexToRgb(norm) : null;
        })
        .filter(Boolean);

      if (stops.length >= 2) {
        return { mode: "gradient", stops };
      }
      if (stops.length === 1) {
        return stops[0];
      }
    }
    return RIPPLE_FLOW_COLORS[settings.colorStyle] || RIPPLE_FLOW_COLORS.blue;
  }

  // Resolves a colorSpec at a normalised progress value [0, 1].
  function resolveRippleColor(colorSpec, progress) {
    if (Array.isArray(colorSpec)) {
      return colorSpec;
    }

    const { stops } = colorSpec;
    const scaled = clamp01(progress) * (stops.length - 1);
    const indexA = Math.min(Math.floor(scaled), stops.length - 2);
    const blend = scaled - indexA;
    const a = stops[indexA];
    const b = stops[indexA + 1];
    return [mixChannel(a[0], b[0], blend), mixChannel(a[1], b[1], blend), mixChannel(a[2], b[2], blend)];
  }

  // --- Audio ----------------------------------------------------------------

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

  function getSurgeStrength(bass, average) {
    const onset = Math.max(0, bass - average);
    return clamp01((onset / (0.25 + average * 0.75)) * 0.7 + bass * 0.3);
  }

  // Returns true when a bass beat started this frame.
  function updateAudio(delta, level, bands) {
    smoothedEnergy += (level - smoothedEnergy) * (1 - Math.exp(-ENERGY_RATE * delta));
    for (const key of ["bass", "mids", "highs"]) {
      const rate = bands[key] > bandLevels[key] ? BAND_ATTACK_RATE : BAND_RELEASE_RATE;
      bandLevels[key] += (bands[key] - bandLevels[key]) * (1 - Math.exp(-rate * delta));
    }

    if (bassAverage === null) {
      bassAverage = bands.bass;
      lastBass = bands.bass;
    }
    beatPulse *= Math.exp(-BEAT_DECAY_RATE * delta);
    if (beatPulse < 1e-4) beatPulse = 0;

    const strength = getSurgeStrength(bands.bass, bassAverage);
    // The newest surge keeps growing while the kick is still rising.
    if (simTime - lastBeatAt < SURGE_ATTACK_WINDOW) {
      const newest = wavefronts[0];
      if (newest && newest.surge > 0 && strength > newest.surge) {
        newest.surge = strength;
        beatPulse = Math.max(beatPulse, strength);
      }
    }

    const rise = (bands.bass - lastBass) / delta;
    const threshold = bassAverage * BEAT_THRESHOLD_SCALE + BEAT_THRESHOLD_OFFSET;
    let beat = false;
    if (bands.bass > threshold && rise > BEAT_MIN_RISE_RATE && simTime - lastBeatAt >= BEAT_COOLDOWN) {
      lastBeatAt = simTime;
      beat = true;
      beatPulse = Math.max(beatPulse, Math.max(0.4, strength));
    }

    bassAverage += (bands.bass - bassAverage) * (1 - Math.exp(-BASS_AVERAGE_RATE * delta));
    lastBass = bands.bass;
    return beat ? Math.max(0.4, strength) : 0;
  }

  function updateWavefronts(delta, profile, maxDistance, travelScale, surge) {
    if (surge > 0) {
      // A kick replaces the next scheduled front with a surge.
      wavefronts.unshift(createWavefront(profile, surge));
      nextSpawnAt = simTime + Math.max(0.26, profile.spawnInterval - smoothedEnergy * 0.22);
    } else if (simTime >= nextSpawnAt) {
      wavefronts.unshift(createWavefront(profile));
      nextSpawnAt = simTime + Math.max(0.26, profile.spawnInterval - smoothedEnergy * 0.22);
    }

    const speed = (profile.baseSpeed + bandLevels.mids * profile.audioBoost) * travelScale;
    for (const front of wavefronts) {
      front.distance += delta * speed * front.speedScale * (1 + SURGE_SPEED * front.surge);
    }

    wavefronts = wavefronts
      .filter((front) => front.distance <= maxDistance + front.maxDistancePadding)
      .slice(0, profile.maxFronts);
  }

  // --- Drawing --------------------------------------------------------------

  // Draws one broken segment (two halves around a gap) with the layered glow.
  // `vertical` picks the orientation. Alpha lives in the color (like the
  // preview) and each pass sets an absolute globalAlpha for dual-layer opacity.
  function drawSegment(context, frame, vertical, x, y, length, color, opacity, gapFactor, surge) {
    const halfLength = length * 0.5;
    const gap = length * frame.profile.breakAmount * gapFactor;
    const coreWidth = frame.profile.lineWidth * frame.lineScale * (1 + SURGE_WIDTH * surge);
    const haloBoost = 1 + SURGE_HALO * surge;

    context.strokeStyle = rgba(color, 1);
    for (const pass of frame.passes) {
      context.lineWidth = coreWidth * pass.width;
      context.globalAlpha = pass.halo ? clamp01(opacity * pass.alpha * haloBoost) : clamp01(opacity);
      context.beginPath();
      if (vertical) {
        context.moveTo(x, y - halfLength);
        context.lineTo(x, y - gap);
        context.moveTo(x, y + gap);
        context.lineTo(x, y + halfLength);
      } else {
        context.moveTo(x - halfLength, y);
        context.lineTo(x - gap, y);
        context.moveTo(x + gap, y);
        context.lineTo(x + halfLength, y);
      }
      context.stroke();
    }
  }

  function getGapFactor(front, distanceRate) {
    const base = Math.sin(front.distance * distanceRate + front.phase) * 0.5 + 0.5;
    // Highs make the gaps flicker open and closed.
    const sparkle = (Math.sin(simTime * 23 + front.phase * 3 + front.distance * 0.08) * 0.5 + 0.5) * bandLevels.highs;
    return base * (1 + HIGHS_GAP * sparkle);
  }

  function getFrontStyle(front, frame, maxDistance, lengthBase) {
    const fade = clamp01(1 - front.distance / maxDistance);
    const opacity = Math.pow(fade, frame.profile.fadePower) * frame.profile.alpha * front.alphaScale * (1 + 0.25 * front.surge);
    const length = lengthBase * front.segmentScale * (1 + SURGE_LENGTH * front.surge) * frame.lineScale;
    return { fade, opacity: clamp01(opacity), length, progress: clamp01(front.distance / maxDistance) };
  }

  function drawSideRipples(context, width, height, frame, suppressed) {
    const centerY = height * 0.5;
    const maxDistance = centerY + frame.profile.segmentLength;
    const leftX = 2.5;
    const rightX = width - 2.5;
    const reach = frame.profile.segmentLength * frame.lineScale;

    // Origin segments flare on each kick.
    const originOpacity = clamp01(0.18 + smoothedEnergy * 0.32 + beatPulse * 0.4);
    const originLength = (8 + smoothedEnergy * 8 + beatPulse * 10) * frame.lineScale;
    const originColor = resolveRippleColor(frame.colorSpec, 0);
    if (!suppressed.left) drawSegment(context, frame, true, leftX, centerY, originLength, originColor, originOpacity, 0, beatPulse);
    if (!suppressed.right) drawSegment(context, frame, true, rightX, centerY, originLength, originColor, originOpacity, 0, beatPulse);

    for (const front of wavefronts) {
      const style = getFrontStyle(front, frame, maxDistance, frame.profile.segmentLength * (0.76 + smoothedEnergy * 0.42));
      if (style.opacity <= 0.01) continue;
      const gapFactor = getGapFactor(front, 0.055);
      const color = resolveRippleColor(frame.colorSpec, style.progress);
      const upperY = centerY - front.distance;
      const lowerY = centerY + front.distance;

      if (upperY > -reach) {
        if (!suppressed.left) drawSegment(context, frame, true, leftX, upperY, style.length, color, style.opacity, gapFactor, front.surge);
        if (!suppressed.right) drawSegment(context, frame, true, rightX, upperY, style.length, color, style.opacity, gapFactor, front.surge);
      }
      if (lowerY < height + reach) {
        if (!suppressed.left) drawSegment(context, frame, true, leftX, lowerY, style.length, color, style.opacity, gapFactor, front.surge);
        if (!suppressed.right) drawSegment(context, frame, true, rightX, lowerY, style.length, color, style.opacity, gapFactor, front.surge);
      }
    }
  }

  function drawBottomRipples(context, width, height, frame, suppressed) {
    if (suppressed.bottom) return;
    const centerX = width * 0.5;
    const maxDistance = centerX + frame.profile.segmentLength;
    const baseY = height - 7;
    const reach = frame.profile.segmentLength * frame.lineScale;

    const originOpacity = clamp01(0.18 + smoothedEnergy * 0.32 + beatPulse * 0.4);
    const originLength = (10 + smoothedEnergy * 10 + beatPulse * 12) * frame.lineScale;
    drawSegment(context, frame, false, centerX, baseY, originLength, resolveRippleColor(frame.colorSpec, 0), originOpacity, 0, beatPulse);

    for (const front of wavefronts) {
      const style = getFrontStyle(front, frame, maxDistance, frame.profile.segmentLength * (0.82 + smoothedEnergy * 0.36));
      if (style.opacity <= 0.01) continue;
      const gapFactor = getGapFactor(front, 0.045);
      const color = resolveRippleColor(frame.colorSpec, style.progress);
      const pulse = Math.sin(front.distance * 0.04 - simTime * 1.4 + front.phase);
      const y = baseY - pulse * frame.profile.verticalPulse * style.fade * (0.55 + smoothedEnergy + front.surge * 0.6);
      const leftX = centerX - front.distance;
      const rightX = centerX + front.distance;

      if (leftX > -reach) {
        drawSegment(context, frame, false, leftX, y, style.length, color, style.opacity, gapFactor, front.surge);
      }
      if (rightX < width + reach) {
        drawSegment(context, frame, false, rightX, y, style.length, color, style.opacity, gapFactor, front.surge);
      }
    }
  }

  function drawRippleFlow(options) {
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

    const profile = getRippleProfile(settings);
    const isFlat = settings.mode === "flatRipples";
    const halfSpan = isFlat ? width * 0.5 : height * 0.5;
    const travelScale = clamp(halfSpan / REFERENCE_HALF_SPAN, 0.8, 2.6);
    const maxDistance = halfSpan + profile.segmentLength;

    const delta = getFrameDelta(time);
    if (delta > 0) {
      simTime += delta;
      const level = clamp01(Number.isFinite(smoothedLevel) ? smoothedLevel : 0);
      const surge = updateAudio(delta, level, resolveBands(audioBands, level));
      updateWavefronts(delta, profile, maxDistance, travelScale, surge);
    }

    const frame = {
      profile,
      colorSpec: getRippleFlowColor(settings),
      passes: GLOW_PASSES[performanceMode] || GLOW_PASSES.balanced,
      lineScale: clamp(Math.sqrt(Math.max(1, height) / 1080), 0.8, 1.5)
    };
    const suppressed = settings.suppressedEdges || {};

    context.save();
    context.shadowBlur = 0;
    context.shadowColor = "transparent";
    context.lineCap = "round";

    if (isFlat) {
      drawBottomRipples(context, width, height, frame, suppressed);
    } else {
      drawSideRipples(context, width, height, frame, suppressed);
    }

    context.globalAlpha = 1;
    context.shadowBlur = 0;
    context.restore();
  }

  // Read-only diagnostics (used by tests).
  function getRippleFlowSnapshot() {
    return {
      ...bandLevels,
      beatPulse,
      simTime,
      fronts: wavefronts.map((front) => ({ distance: front.distance, surge: front.surge }))
    };
  }

  window.ParalineRippleFlow = {
    getRippleFlowAudioMultiplier,
    getRippleFlowSnapshot,
    drawRippleFlow
  };
})();
