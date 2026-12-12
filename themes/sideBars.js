(() => {
  const { clamp01, hexToRgb } = window.ParalineShared;

  // ============================================================================
  // Side Bars: a vertical EQ on each screen edge (SideBarsPreview.tsx look).
  // Bars are mapped across frequencies from the middle outward:
  //   center bars -> bass (plus a kick on each detected bass beat)
  //   mid-span    -> mids
  //   outer bars  -> highs
  // Without audioBands every band falls back to smoothedLevel, which gives the
  // original center-weighted response.
  // ============================================================================

  const SIDE_BARS_STYLES = {
    white: {
      mode: "solid",
      color: [245, 248, 255]
    },
    yellow: {
      mode: "solid",
      color: [255, 228, 110]
    },
    aqua: {
      mode: "solid",
      color: [110, 244, 255]
    },
    multicolor: {
      mode: "palette",
      colors: [
        [255, 82, 102],
        [102, 132, 255],
        [245, 248, 255],
        [92, 244, 255],
        [255, 118, 214]
      ]
    }
  };

  // Layered glow: each pass fills the bar grown by `pad` (x bar height, plus
  // `padPx`) at `alpha` x the bar opacity. The last pass is the crisp core.
  const GLOW_PASSES = {
    quality: [
      { pad: 1.4, padPx: 2, alpha: 0.12, halo: true },
      { pad: 0.6, padPx: 1, alpha: 0.32, halo: true },
      { pad: 0, padPx: 0, alpha: 1 }
    ],
    balanced: [
      { pad: 1.2, padPx: 1.5, alpha: 0.12, halo: true },
      { pad: 0.5, padPx: 1, alpha: 0.3, halo: true },
      { pad: 0, padPx: 0, alpha: 1 }
    ],
    performance: [
      { pad: 0.8, padPx: 1, alpha: 0.22, halo: true },
      { pad: 0, padPx: 0, alpha: 1 }
    ]
  };

  // Extra reach for each band so outer (highs) bars visibly dance even though
  // music carries less treble energy.
  const BAND_GAIN = { bass: 1, mids: 1.25, highs: 2.2 };

  const DEFAULT_FRAME_DELTA = 1 / 60;
  const MAX_FRAME_DELTA = 0.05;
  const MIN_FRAME_DELTA = 0.001;
  const BAND_ATTACK_RATE = 22;
  const BAND_RELEASE_RATE = 8;

  // Bass beat detection (same approach as the other v3.0 themes).
  const BASS_AVERAGE_RATE = 1.4;
  const BEAT_THRESHOLD_SCALE = 1.22;
  const BEAT_THRESHOLD_OFFSET = 0.035;
  const BEAT_MIN_RISE_RATE = 0.9;
  const BEAT_COOLDOWN = 0.18;
  const BEAT_ATTACK_WINDOW = 0.1;
  const BEAT_ATTACK_RATE = 30;
  const BEAT_DECAY_RATE = 7;
  const BEAT_KICK_LENGTH = 30;   // px added to center bars on a full kick
  const BEAT_HALO_ALPHA = 0.9;   // halo alpha x (1 + 0.9 beat x center weight)

  let lastTime = null;
  let simTime = 0;
  const bandLevels = { bass: 0, mids: 0, highs: 0 };
  let bassAverage = null;
  let lastBass = 0;
  let lastBeatAt = -Infinity;
  let beatTarget = 0;
  let beatPulse = 0;

  let paletteCacheKey = null;
  let paletteCacheValue = null;

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function getSideBarsSettingsColor(settings) {
    if (settings.colorStyle === "custom" && Array.isArray(settings.customColors)) {
      const key = JSON.stringify(settings.customColors);
      if (key !== paletteCacheKey) {
        const colors = settings.customColors
          .map((value) => (typeof value === "string" ? hexToRgb(value) : null))
          .filter(Boolean);
        paletteCacheKey = key;
        paletteCacheValue = {
          mode: "palette",
          colors: colors.length > 0 ? colors : SIDE_BARS_STYLES.multicolor.colors
        };
      }
      return paletteCacheValue;
    }
    return SIDE_BARS_STYLES[settings.colorStyle] || SIDE_BARS_STYLES.multicolor;
  }

  function getSideBarsAudioMultiplier(settings = {}) {
    let base = 3;
    if (settings.sensitivity === "low") base = 2.2;
    if (settings.sensitivity === "high") base = 4.2;

    if (settings.sensitivity === "custom" && typeof settings.customSensitivity === "number") {
      return base * (settings.customSensitivity / 30);
    }
    return base;
  }

  function getSideBarsThicknessProfile(settings = {}) {
    if (settings.barThickness === "custom" && Number.isFinite(settings.customThickness)) {
      return { barHeight: clamp(settings.customThickness, 1, 20) };
    }
    if (settings.barThickness === "thin") {
      return { barHeight: 2 };
    }
    if (settings.barThickness === "medium") {
      return { barHeight: 3 };
    }
    // Keep the current visual feel as the thick preset.
    return { barHeight: 4 };
  }

  function getSideBarsDensityGap(settings = {}) {
    if (settings.barDensity === "custom" && Number.isFinite(settings.customGap)) {
      return clamp(settings.customGap, 2, 30);
    }
    if (settings.barDensity === "low") {
      return 11;
    }
    if (settings.barDensity === "high") {
      return 4;
    }
    return 7;
  }

  function mixChannel(a, b, t) {
    return Math.round(a + (b - a) * t);
  }

  function resolveSideBarsColor(style, normalizedY, travelTime) {
    if (style.mode === "solid") {
      return style.color;
    }

    const palette = (style && Array.isArray(style.colors) && style.colors.length > 0)
      ? style.colors
      : SIDE_BARS_STYLES.multicolor.colors;
    const rawTravel = (normalizedY + travelTime * 0.045) % 1;
    const travel = rawTravel < 0 ? rawTravel + 1 : rawTravel;
    const scaled = travel * palette.length;
    const indexA = ((Math.floor(scaled) % palette.length) + palette.length) % palette.length;
    const indexB = (indexA + 1) % palette.length;
    const blend = scaled - Math.floor(scaled);
    const colorA = palette[indexA] || [255, 255, 255];
    const colorB = palette[indexB] || [255, 255, 255];

    return [
      mixChannel(colorA[0], colorB[0], blend),
      mixChannel(colorA[1], colorB[1], blend),
      mixChannel(colorA[2], colorB[2], blend)
    ];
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

  function updateAudio(delta, smoothedLevel, audioBands) {
    if (delta <= 0) {
      return;
    }

    const level = clamp01(Number.isFinite(smoothedLevel) ? smoothedLevel : 0);
    const bands = resolveBands(audioBands, level);
    simTime += delta;

    for (const key of ["bass", "mids", "highs"]) {
      const rate = bands[key] > bandLevels[key] ? BAND_ATTACK_RATE : BAND_RELEASE_RATE;
      bandLevels[key] += (bands[key] - bandLevels[key]) * (1 - Math.exp(-rate * delta));
    }

    if (bassAverage === null) {
      bassAverage = bands.bass;
      lastBass = bands.bass;
    }
    beatTarget *= Math.exp(-BEAT_DECAY_RATE * delta);
    const onset = Math.max(0, bands.bass - bassAverage);
    const beatValue = 0.4 + 0.6 * clamp01((onset / (0.25 + bassAverage * 0.75)) * 0.7 + bands.bass * 0.3);
    if (simTime - lastBeatAt < BEAT_ATTACK_WINDOW && beatValue > beatTarget) {
      beatTarget = beatValue;
    }
    const rise = (bands.bass - lastBass) / delta;
    const threshold = bassAverage * BEAT_THRESHOLD_SCALE + BEAT_THRESHOLD_OFFSET;
    if (bands.bass > threshold && rise > BEAT_MIN_RISE_RATE && simTime - lastBeatAt >= BEAT_COOLDOWN) {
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
  }

  // Band drive for a bar at `distanceFromCenter` (0 = middle, 1 = top/bottom):
  // bass at the middle, mids halfway out, highs at the ends, blended linearly.
  function getBarDrive(distanceFromCenter) {
    const d = clamp01(distanceFromCenter);
    const bass = bandLevels.bass * BAND_GAIN.bass;
    const mids = bandLevels.mids * BAND_GAIN.mids;
    const highs = bandLevels.highs * BAND_GAIN.highs;
    if (d <= 0.5) {
      const t = d / 0.5;
      return bass + (mids - bass) * t;
    }
    const t = (d - 0.5) / 0.5;
    return mids + (highs - mids) * t;
  }

  // --- Drawing --------------------------------------------------------------

  function addBarPath(context, x, y, width, height, radius) {
    if (typeof context.roundRect === "function") {
      context.roundRect(x, y, width, height, radius);
    } else {
      context.rect(x, y, width, height);
    }
  }

  function drawSideBars(options) {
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

    updateAudio(getFrameDelta(time), smoothedLevel, audioBands);

    const style = getSideBarsSettingsColor(settings);
    const { barHeight } = getSideBarsThicknessProfile(settings);
    const gap = getSideBarsDensityGap(settings);
    const sideInset = 4;
    const edgeOverscan = 10;
    const step = barHeight + gap;
    const usableHeight = height + edgeOverscan * 2;
    const count = Math.max(12, Math.ceil(usableHeight / step) + 1);
    const lengthScale = clamp(height / 1080, 0.75, 1.6);
    const overall = Math.max(bandLevels.bass, bandLevels.mids, bandLevels.highs);
    const baseOpacity = 0.34 + overall * 0.18;
    const passes = GLOW_PASSES[performanceMode] || GLOW_PASSES.balanced;

    const suppressed = settings.suppressedEdges || {};
    const suppressLeft = Boolean(suppressed.left && !suppressed.right);
    const suppressRight = Boolean(suppressed.right && !suppressed.left);
    const timeDirection = settings.isMirrored ? -1 : 1;
    const motionTime = simTime * timeDirection;

    context.save();
    context.shadowBlur = 0;
    context.shadowColor = "transparent";

    for (let index = 0; index < count; index++) {
      const normalizedY = count <= 1 ? 0.5 : index / (count - 1);
      const distanceFromCenter = Math.abs(normalizedY - 0.5) / 0.5;
      const centerBias = Math.pow(1 - distanceFromCenter, 1.4);
      // A light per-bar wobble keeps neighbouring bars from moving in lockstep.
      const motion = Math.sin(motionTime * 3.8 + normalizedY * 10.5) * 0.5 + 0.5;
      const drive = getBarDrive(distanceFromCenter);
      const kick = beatPulse * centerBias;

      const baseLength = 3 + centerBias * 8;
      const activeLength = drive * (14 + centerBias * 50) * (0.82 + motion * 0.3) + kick * BEAT_KICK_LENGTH;
      const barLength = Math.max(2, (baseLength + activeLength) * lengthScale);
      const color = resolveSideBarsColor(style, normalizedY, motionTime);
      const opacity = clamp01(baseOpacity + centerBias * 0.24 + motion * 0.06 + kick * 0.15);
      const y = -edgeOverscan + index * step;
      const leftX = sideInset;
      const rightX = width - sideInset - barLength;
      const haloBoost = 1 + BEAT_HALO_ALPHA * kick;

      context.fillStyle = `rgb(${color[0]}, ${color[1]}, ${color[2]})`;
      for (const pass of passes) {
        const pad = barHeight * pass.pad + pass.padPx;
        const passHeight = barHeight + pad * 2;
        const radius = Math.min(passHeight * 0.5, 4 + pad);
        context.globalAlpha = pass.halo ? clamp01(opacity * pass.alpha * haloBoost) : opacity;
        context.beginPath();
        if (!suppressLeft) {
          addBarPath(context, leftX - pad, y - pad, barLength + pad * 2, passHeight, radius);
        }
        if (!suppressRight) {
          addBarPath(context, rightX - pad, y - pad, barLength + pad * 2, passHeight, radius);
        }
        context.fill();
      }
    }

    context.globalAlpha = 1;
    context.shadowBlur = 0;
    context.restore();
  }

  // Read-only diagnostics (used by tests).
  function getSideBarsSnapshot() {
    return { ...bandLevels, beatPulse, simTime };
  }

  window.ParalineSideBars = {
    getSideBarsAudioMultiplier,
    getSideBarsSnapshot,
    drawSideBars
  };
})();
