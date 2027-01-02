(() => {
  // ============================================================
  //  AURORA DRIFT — Atmospheric Northern Lights Visualizer
  //  Draws layered translucent aurora curtains along the bottom edge,
  //  driven by real frequency bands (bass, mids, highs).
  // ============================================================

  const AURORA_LAYERS = [
    {
      baseAmplitude: 20,
      frequency: 0.0016,
      speed: 0.04,
      maxHeight: 0.28,
      opacity: 0.045,
      blur: 42,
      colorOffset: 0.0,
      widthScale: 1.0
    },
    {
      baseAmplitude: 24,
      frequency: 0.0022,
      speed: 0.06,
      maxHeight: 0.24,
      opacity: 0.065,
      blur: 30,
      colorOffset: 0.14,
      widthScale: 1.0
    },
    {
      baseAmplitude: 30,
      frequency: 0.0028,
      speed: 0.08,
      maxHeight: 0.21,
      opacity: 0.095,
      blur: 20,
      colorOffset: 0.28,
      widthScale: 1.0
    },
    {
      baseAmplitude: 26,
      frequency: 0.0035,
      speed: 0.10,
      maxHeight: 0.18,
      opacity: 0.11,
      blur: 14,
      colorOffset: 0.45,
      widthScale: 0.96
    },
    {
      baseAmplitude: 22,
      frequency: 0.0044,
      speed: 0.12,
      maxHeight: 0.15,
      opacity: 0.085,
      blur: 8,
      colorOffset: 0.65,
      widthScale: 0.90
    },
    {
      baseAmplitude: 16,
      frequency: 0.0055,
      speed: 0.15,
      maxHeight: 0.12,
      opacity: 0.06,
      blur: 5,
      colorOffset: 0.84,
      widthScale: 0.84
    }
  ];

  const PALETTES = {
    cyanViolet: [
      [185, 82, 48],
      [210, 78, 48],
      [255, 70, 54],
      [285, 64, 52],
      [320, 58, 54],
      [285, 64, 52],
      [255, 70, 54],
      [210, 78, 48]
    ],
    emeraldSky: [
      [142, 85, 48],
      [165, 78, 48],
      [188, 82, 48],
      [165, 78, 48]
    ],
    sunsetDream: [
      [330, 85, 56],
      [24, 90, 56],
      [275, 76, 54],
      [24, 90, 56]
    ],
    frozenBlue: [
      [205, 85, 56],
      [192, 82, 66],
      [215, 62, 76],
      [192, 82, 66]
    ],
    monochrome: [
      [0, 0, 90],
      [210, 8, 74],
      [220, 5, 84],
      [210, 8, 74]
    ]
  };

  // Persistent animation & audio envelope state
  let lastTime = 0;
  let localAudioLevel = 0.18;
  let bassBandState = 0.18;
  let midBandState = 0.18;
  let highBandState = 0.08;
  let bassBaseline = 0.18;
  let bassSurgeState = 0;
  let midVariance = 0.03;
  let globalDriftPhase = 0;
  let energyFlowOffset = 0;
  let activePulses = [];
  let lastPulseTime = 0;

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function resolveFiniteNum(value, fallback, min, max) {
    const parsed = typeof value === "number" ? value : parseFloat(value);
    if (!Number.isFinite(parsed)) {
      return fallback;
    }
    return clamp(parsed, min, max);
  }

  function lerpHSL(a, b, t) {
    let dh = b[0] - a[0];
    if (dh > 180) dh -= 360;
    if (dh < -180) dh += 360;
    return [
      (a[0] + dh * t + 360) % 360,
      a[1] + (b[1] - a[1]) * t,
      a[2] + (b[2] - a[2]) * t
    ];
  }

  function getAuroraColor(palettePosition, palette) {
    const count = palette.length;
    const scaled = (((palettePosition % 1) + 1) % 1) * (count - 1);
    const idx = Math.floor(scaled);
    const frac = scaled - idx;
    const a = palette[idx];
    const b = palette[Math.min(idx + 1, count - 1)];
    return lerpHSL(a, b, frac);
  }

  function hexToHsl(hex) {
    if (typeof hex !== "string") {
      return [0, 0, 0];
    }
    let clean = hex.trim().replace(/^#/, "");
    if (clean.length === 3) {
      clean = clean.split("").map((c) => c + c).join("");
    }
    if (!/^[0-9a-fA-F]{6}$/.test(clean)) {
      return [0, 0, 0];
    }
    const r = parseInt(clean.substring(0, 2), 16) / 255;
    const g = parseInt(clean.substring(2, 4), 16) / 255;
    const b = parseInt(clean.substring(4, 6), 16) / 255;

    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const l = (max + min) / 2;
    let h = 0;
    let s = 0;

    if (max !== min) {
      const d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      switch (max) {
        case r:
          h = (g - b) / d + (g < b ? 6 : 0);
          break;
        case g:
          h = (b - r) / d + 2;
          break;
        case b:
          h = (r - g) / d + 4;
          break;
      }
      h /= 6;
    }

    return [Math.round(h * 360), Math.round(s * 100), Math.round(l * 100)];
  }

  // Ping-pong traversal prevents abrupt jumps when wrapping past stop 1.0 back to 0.0.
  function getAuroraColorStops(position, stops) {
    const cycle = ((position % 2) + 2) % 2;
    const t = cycle <= 1 ? cycle : 2 - cycle;

    if (t <= stops[0].pos) return stops[0].hsl;
    if (t >= stops[stops.length - 1].pos) return stops[stops.length - 1].hsl;

    for (let i = 0; i < stops.length - 1; i++) {
      const curr = stops[i];
      const next = stops[i + 1];
      if (t >= curr.pos && t <= next.pos) {
        const span = next.pos - curr.pos;
        if (span <= 0) {
          return next.hsl;
        }
        return lerpHSL(curr.hsl, next.hsl, (t - curr.pos) / span);
      }
    }
    return stops[0].hsl;
  }

  function hsla(hsl, alpha) {
    return `hsla(${hsl[0].toFixed(1)}, ${hsl[1].toFixed(1)}%, ${hsl[2].toFixed(1)}%, ${clamp(alpha, 0, 1)})`;
  }

  const HORIZON_STRENGTH_STEP = 0.005;
  let horizonGradient = null;
  let horizonGradientKey = "";

  function getHorizonGradient(ctx, height, horizonHeight, hsl, strength) {
    const quantizedStrength = Math.round(clamp(strength, 0, 3) / HORIZON_STRENGTH_STEP) * HORIZON_STRENGTH_STEP;
    const key = `${height}:${hsl[0].toFixed(1)}:${hsl[1].toFixed(1)}:${hsl[2].toFixed(1)}:${quantizedStrength}`;
    if (horizonGradient && key === horizonGradientKey) {
      return horizonGradient;
    }
    const gradient = ctx.createLinearGradient(0, height - horizonHeight, 0, height);
    gradient.addColorStop(0, hsla(hsl, 0));
    gradient.addColorStop(0.35, hsla(hsl, 0.025 * quantizedStrength));
    gradient.addColorStop(0.7, hsla(hsl, 0.065 * quantizedStrength));
    gradient.addColorStop(1, hsla(hsl, 0.1 * quantizedStrength));
    horizonGradient = gradient;
    horizonGradientKey = key;
    return gradient;
  }

  function setLayerShadow(ctx, hsl, alpha, blur, performanceMode) {
    const shared = window.ParalineShared;
    if (shared && typeof shared.getOptimizedBlur === "function" && shared.getOptimizedBlur(blur, performanceMode) === 0) {
      ctx.shadowBlur = 0;
      ctx.shadowColor = "transparent";
      return;
    }
    if (shared && typeof shared.applyOptimizedShadow === "function") {
      shared.applyOptimizedShadow(ctx, hsla(hsl, alpha), blur, performanceMode);
    } else {
      ctx.shadowBlur = blur;
      ctx.shadowColor = hsla(hsl, alpha);
    }
  }

  // Reusable geometry buffers (avoid per-frame allocations)
  let crestX = new Float64Array(512);
  let crestRise = new Float64Array(512);
  let filamentX = new Float64Array(2048);
  let filamentY = new Float64Array(2048);

  function ensureCrestCapacity(count) {
    if (crestX.length < count) {
      const size = Math.ceil(count * 1.5);
      crestX = new Float64Array(size);
      crestRise = new Float64Array(size);
    }
  }

  function ensureFilamentCapacity(count) {
    if (filamentX.length < count) {
      const size = Math.ceil(count * 1.5);
      filamentX = new Float64Array(size);
      filamentY = new Float64Array(size);
    }
  }

  function resolveConfig(settings, performanceMode) {
    const style = settings.auroraStyle || "cinematic";
    let styleSpeed = 1.0;
    let styleTurbulence = 1.0;
    let styleGlow = 1.0;
    let styleAudio = 1.0;
    if (style === "ambient") {
      styleSpeed = 0.55;
      styleTurbulence = 0.65;
      styleGlow = 0.85;
      styleAudio = 0.65;
    } else if (style === "energetic") {
      styleSpeed = 1.35;
      styleTurbulence = 1.45;
      styleGlow = 1.25;
      styleAudio = 1.4;
    }

    const heightSetting = settings.height || "medium";
    let heightMultiplier = 0.95;
    if (heightSetting === "low") {
      heightMultiplier = 0.6;
    } else if (heightSetting === "tall") {
      heightMultiplier = 1.35;
    } else if (heightSetting === "custom") {
      heightMultiplier = 0.95 * resolveFiniteNum(settings.ribbonHeight, 1.0, 0.3, 2.2);
    }

    const glowSetting = settings.glowStrength || "medium";
    let glowMultiplier = 1.0;
    if (glowSetting === "soft") {
      glowMultiplier = 0.55;
    } else if (glowSetting === "strong") {
      glowMultiplier = 1.55;
    } else if (glowSetting === "custom") {
      glowMultiplier = resolveFiniteNum(settings.bloomStrength, 1.0, 0.2, 2.2);
    }

    const speedSetting = settings.motionSpeed || "balanced";
    let speedMultiplier = 1.0;
    if (speedSetting === "calm") {
      speedMultiplier = 0.45;
    } else if (speedSetting === "fast") {
      speedMultiplier = 1.6;
    } else if (speedSetting === "custom") {
      speedMultiplier = resolveFiniteNum(settings.driftSpeed, 1.0, 0.0, 2.5);
    }

    const audioSetting = settings.audioReactivity || "balanced";
    let audioReactivityScale = 1.0;
    let bassInfluence = 1.0;
    let midInfluence = 1.0;
    let highShimmer = 1.0;
    if (audioSetting === "subtle") {
      audioReactivityScale = 0.45;
    } else if (audioSetting === "responsive") {
      audioReactivityScale = 1.65;
    } else if (audioSetting === "custom") {
      bassInfluence = resolveFiniteNum(settings.bassInfluence, 1.0, 0.0, 2.5);
      midInfluence = resolveFiniteNum(settings.midInfluence, 1.0, 0.0, 2.5);
      highShimmer = resolveFiniteNum(settings.highShimmer, 1.0, 0.0, 2.5);
    }

    const densitySetting = settings.layerDensity || "balanced";
    let activeLayersIndices = [0, 1, 2, 3, 4];
    if (densitySetting === "light") {
      activeLayersIndices = [0, 2, 4];
    } else if (densitySetting === "rich") {
      activeLayersIndices = [0, 1, 2, 3, 4, 5];
    } else if (densitySetting === "custom") {
      const count = Math.round(resolveFiniteNum(settings.layerCount, 5, 1, 6));
      if (count === 1) activeLayersIndices = [2];
      else if (count === 2) activeLayersIndices = [0, 3];
      else if (count === 3) activeLayersIndices = [0, 2, 4];
      else if (count === 4) activeLayersIndices = [0, 1, 3, 4];
      else if (count === 5) activeLayersIndices = [0, 1, 2, 3, 4];
      else activeLayersIndices = [0, 1, 2, 3, 4, 5];
    }

    const paletteKey = settings.colorPalette || "cyanViolet";
    const palette = PALETTES[paletteKey] || PALETTES.cyanViolet;

    let customStops = null;
    if (paletteKey === "custom" && Array.isArray(settings.gradientStops) && settings.gradientStops.length >= 2) {
      customStops = settings.gradientStops
        .map((stop) => ({
          pos: clamp(Number(stop?.pos) || 0, 0, 1),
          hsl: hexToHsl(stop?.color)
        }))
        .sort((a, b) => a.pos - b.pos);
    }

    const glowScale = styleGlow * glowMultiplier;
    const crestBrightness = resolveFiniteNum(settings.crestBrightness, 1.0, 0.1, 2.2);
    const primaryFrequency = resolveFiniteNum(settings.primaryFrequency, 1.0, 0.3, 2.2);
    const atmosphericFade = resolveFiniteNum(settings.atmosphericFade, 1.0, 0.2, 1.8);
    const colorSaturation = resolveFiniteNum(settings.colorSaturation, 1.0, 0.0, 1.8);

    return {
      turbulence: styleTurbulence,
      glow: glowScale,
      speed: speedSetting === "custom" && speedMultiplier === 0 ? 0 : styleSpeed * speedMultiplier,
      heightMultiplier,
      opacityCap: clamp(0.14 * Math.max(0.65, glowScale), 0.08, 0.34),
      audioReactivityScale: styleAudio * audioReactivityScale,
      activeLayersIndices,
      palette,
      customStops,
      performanceMode: performanceMode || "balanced",
      crestBrightness,
      primaryFrequency,
      atmosphericFade,
      colorSaturation,
      bassInfluence,
      midInfluence,
      highShimmer
    };
  }

  function resolveAudioBands(audioBands, fallbackLevel) {
    const valid = audioBands &&
      Number.isFinite(audioBands.bass) &&
      Number.isFinite(audioBands.mids) &&
      Number.isFinite(audioBands.highs);
    if (valid) {
      return {
        bass: clamp(audioBands.bass, 0, 1),
        mids: clamp(audioBands.mids, 0, 1),
        highs: clamp(audioBands.highs, 0, 1)
      };
    }
    return {
      bass: fallbackLevel * 0.85,
      mids: fallbackLevel * 0.7,
      highs: fallbackLevel * 0.45
    };
  }

  function drawAuroraDrift(options) {
    const {
      context: ctx,
      width,
      height,
      time,
      smoothedLevel,
      audioBands
    } = options;

    const settings = options.settings || {};
    if (settings.suppressedEdges && settings.suppressedEdges.bottom) {
      return;
    }

    const cfg = resolveConfig(settings, options.performanceMode);

    function resolveColor(pos) {
      if (cfg.customStops) {
        return getAuroraColorStops(pos, cfg.customStops);
      }
      return getAuroraColor(pos, cfg.palette);
    }

    let dt = 1 / 60;
    if (lastTime !== 0) {
      const rawDt = time - lastTime;
      if (rawDt < 0) {
        activePulses = [];
        lastPulseTime = time;
        bassSurgeState = 0;
        dt = 1 / 60;
      } else if (rawDt === 0) {
        dt = 0;
      } else {
        dt = Math.min(0.1, rawDt);
      }
    }
    lastTime = time;

    const rawLevel = Number.isFinite(smoothedLevel) ? clamp(smoothedLevel, 0, 1) : 0.24;
    const rawBands = resolveAudioBands(audioBands, rawLevel);

    function smoothSignal(current, target, attack, release) {
      if (dt <= 0) return current;
      const k = target > current ? attack : release;
      const rate = 1 - Math.exp(-k * dt * 60);
      return current + (target - current) * rate;
    }

    if (dt > 0) {
      localAudioLevel = smoothSignal(localAudioLevel, rawLevel, 0.12, 0.08);
      bassBandState = smoothSignal(bassBandState, rawBands.bass, 0.22, 0.08);
      midBandState = smoothSignal(midBandState, rawBands.mids, 0.18, 0.08);
      highBandState = smoothSignal(highBandState, rawBands.highs, 0.26, 0.12);
      bassBaseline = smoothSignal(bassBaseline, rawBands.bass, 0.035, 0.025);
      bassSurgeState = Math.max(0, rawBands.bass - bassBaseline * 1.15);
      midVariance = smoothSignal(midVariance, Math.abs(rawBands.mids - midBandState), 0.1, 0.08);
    }

    const bassSurge = bassSurgeState;
    const scaledBass = Math.min(1.5, (bassBandState * 0.65 + bassSurge * 1.35) * cfg.bassInfluence * cfg.audioReactivityScale);
    const expressiveness = Math.min(1.3, (midBandState * 0.8 + midVariance * 1.8) * cfg.midInfluence * cfg.audioReactivityScale);
    const trebleEnergy = Math.min(1.5, highBandState * cfg.highShimmer * cfg.audioReactivityScale);

    if (dt > 0) {
      activePulses = activePulses.filter((p) => (time - p.birth) >= 0 && (time - p.birth) < 1.8);
      if (bassSurge > 0.14 && cfg.bassInfluence > 0.05 && (time - lastPulseTime) > 0.36 && activePulses.length < 4) {
        activePulses.push({
          birth: time,
          intensity: Math.min(1.0, bassSurge * 1.8 * cfg.audioReactivityScale * cfg.bassInfluence),
          speed: 260 + Math.random() * 80
        });
        lastPulseTime = time;
      }
    }

    const activeSpeed = cfg.speed * (0.55 + Math.min(0.9, scaledBass * 0.35 + expressiveness * 0.45));
    const activeTurbulence = cfg.turbulence * (0.5 + expressiveness * 0.9);
    // Keep glow steady around the user's configured Glow Strength, pulsing only on real bass hits.
    const activeGlow = cfg.glow * (0.88 + Math.min(0.32, bassSurge * 0.45 * cfg.bassInfluence * cfg.audioReactivityScale));

    if (dt > 0 && cfg.speed > 0) {
      globalDriftPhase += dt * 0.012 * activeSpeed;
      energyFlowOffset += dt * (0.28 + expressiveness * 0.65) * activeSpeed;
    }

    const shimmerNoise = Math.sin(time * 42.0) * Math.min(0.14, trebleEnergy * 0.11);
    const shimmerSparkle = Math.cos(time * 52.0) * Math.min(0.2, trebleEnergy * 0.16);

    function adjustHSL(baseHSL) {
      return [
        baseHSL[0],
        clamp(baseHSL[1] * cfg.colorSaturation + localAudioLevel * 5.0 * cfg.audioReactivityScale, 0, 100),
        clamp(baseHSL[2] + scaledBass * 2.5, 0, 78)
      ];
    }

    // 1. Horizon Atmospheric Haze
    const horizonHeight = height * 0.38;
    const ambientColorPos = globalDriftPhase * 0.9;
    const ambientHSL = adjustHSL(resolveColor(ambientColorPos));
    const horizonGrad = getHorizonGradient(ctx, height, horizonHeight, ambientHSL, activeGlow);

    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.fillStyle = horizonGrad;
    ctx.fillRect(0, height - horizonHeight, width, horizonHeight);
    ctx.restore();

    // 2. Draw Aurora Layers
    const baseY = height;
    const topCrestThreshold = Math.max(0, cfg.activeLayersIndices.length - 2);
    const isMirrored = Boolean(settings.isMirrored);
    const panXOffset = (settings.panoramic && typeof settings.panoramic.xOffset === "number")
      ? settings.panoramic.xOffset
      : (typeof settings.xOffset === "number" ? settings.xOffset : 0);

    for (let i = 0; i < cfg.activeLayersIndices.length; i++) {
      const li = cfg.activeLayersIndices[i];
      const layer = AURORA_LAYERS[li];
      drawAuroraLayer(ctx, {
        width,
        height,
        baseY,
        time,
        layer,
        layerIndex: i,
        actualLayerIndex: li,
        drawCrest: i >= topCrestThreshold,
        cfg,
        isMirrored,
        panXOffset,
        activeSpeed,
        activeTurbulence,
        activeGlow,
        scaledBass,
        expressiveness,
        trebleEnergy,
        shimmerNoise,
        shimmerSparkle,
        adjustHSL,
        resolveColor
      });
    }
  }

  function drawAuroraLayer(ctx, opts) {
    const {
      width,
      height,
      baseY,
      time,
      layer,
      actualLayerIndex,
      drawCrest,
      cfg,
      activeTurbulence,
      activeGlow,
      scaledBass,
      expressiveness,
      trebleEnergy,
      shimmerNoise,
      shimmerSparkle,
      adjustHSL,
      resolveColor,
      isMirrored = false,
      panXOffset = 0
    } = opts;

    const step = cfg.performanceMode === "performance" ? 12 : 6;
    const ribbonWidth = width;
    const phaseOffset = actualLayerIndex * 1.63;
    const featherPower = clamp(0.75 * (1.8 - cfg.atmosphericFade * 0.55), 0.12, 1.8);

    ensureCrestCapacity(Math.floor(ribbonWidth / step) + 2);
    let segmentCount = 0;
    for (let x = 0; x <= ribbonWidth; x += step) {
      const nx = x / ribbonWidth;
      const sampleX = (isMirrored ? (ribbonWidth - x) : x) + panXOffset;

      const wave1 = Math.sin(
        sampleX * layer.frequency * cfg.primaryFrequency + globalDriftPhase * layer.speed * 8.0 + phaseOffset
      );
      const wave2 = Math.sin(
        sampleX * layer.frequency * cfg.primaryFrequency * 2.2 + globalDriftPhase * layer.speed * 4.5 + phaseOffset * 0.7
      ) * 0.45;
      const wave3 = Math.sin(
        sampleX * 0.012 + (cfg.speed > 0 ? time * 0.06 * cfg.speed : 0) + phaseOffset * 1.3
      ) * 0.10;

      const combinedWave = wave1 + wave2 + wave3;
      const maxRise = height * layer.maxHeight * cfg.heightMultiplier;
      const amplitude = layer.baseAmplitude * 0.65 * (1.0 + scaledBass * 0.24) * cfg.heightMultiplier;
      const verticalDrift = cfg.speed > 0 ? Math.sin(time * 0.12 * cfg.speed + phaseOffset) * 8 : 0;
      const riseHeight = maxRise * 0.45 + combinedWave * amplitude + verticalDrift;
      const edgeFade = Math.pow(Math.max(0, Math.sin(nx * Math.PI)), featherPower);

      crestX[segmentCount] = x;
      crestRise[segmentCount] = Math.max(2, riseHeight * edgeFade);
      segmentCount += 1;
    }

    if (segmentCount < 2) return;

    const layerColorPos = globalDriftPhase * 0.8 + layer.colorOffset;
    const baseHSL = adjustHSL(resolveColor(layerColorPos));

    let maxRise = 0;
    for (let i = 0; i < segmentCount; i++) {
      if (crestRise[i] > maxRise) maxRise = crestRise[i];
    }
    if (maxRise < 5) return;

    // Pass 1: Volumetric Curtain
    const gradTop = baseY - maxRise - 25 * cfg.atmosphericFade;
    const curtainGrad = ctx.createLinearGradient(0, gradTop, 0, baseY);

    let opacityMultiplier = layer.opacity * activeGlow * (1.0 + scaledBass * 0.14) * (1.0 + shimmerNoise);
    opacityMultiplier = Math.min(cfg.opacityCap, opacityMultiplier);

    const stop1 = clamp(0.18 * (1.6 - cfg.atmosphericFade * 0.45), 0.02, 0.55);
    const stop2 = clamp(0.45 * (1.6 - cfg.atmosphericFade * 0.35), stop1 + 0.05, 0.82);

    curtainGrad.addColorStop(0, hsla(baseHSL, 0));
    curtainGrad.addColorStop(stop1, hsla(baseHSL, opacityMultiplier * 0.38));
    curtainGrad.addColorStop(stop2, hsla(baseHSL, opacityMultiplier * 0.74));
    curtainGrad.addColorStop(0.76, hsla(baseHSL, opacityMultiplier * 0.96));
    curtainGrad.addColorStop(1, hsla(baseHSL, opacityMultiplier * 0.42));

    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.beginPath();
    ctx.moveTo(crestX[0], baseY);
    for (let i = 0; i < segmentCount; i++) {
      ctx.lineTo(crestX[i], baseY - crestRise[i]);
    }
    ctx.lineTo(crestX[segmentCount - 1], baseY);
    ctx.closePath();

    const blurRadius = layer.blur * activeGlow * cfg.atmosphericFade;
    setLayerShadow(ctx, baseHSL, opacityMultiplier * 0.28, blurRadius, cfg.performanceMode);

    ctx.fillStyle = curtainGrad;
    ctx.fill();
    ctx.restore();

    // Pass 2: Additive Plasma Filaments
    const fullFilaments = 20 + actualLayerIndex * 8;
    const numFilaments = cfg.performanceMode === "performance" ? Math.round(fullFilaments * 0.6) : fullFilaments;

    function getCrestHeight(x) {
      const idx = Math.floor(x / step);
      if (idx < 0) return crestRise[0];
      if (idx >= segmentCount - 1) return crestRise[segmentCount - 1];
      const frac = (x / step) - idx;
      return crestRise[idx] * (1 - frac) + crestRise[idx + 1] * frac;
    }

    const vertSegments = cfg.performanceMode === "performance" ? 6 : 12;
    const pointsPerFilament = vertSegments + 1;
    ensureFilamentCapacity(numFilaments * pointsPerFilament);
    let filamentCount = 0;

    for (let fi = 0; fi < numFilaments; fi++) {
      const fn = fi / (numFilaments - 1 || 1);
      const xBase = fn * ribbonWidth;
      const sampleX = (isMirrored ? (ribbonWidth - xBase) : xBase) + panXOffset;
      const filamentRise = getCrestHeight(xBase);

      if (filamentRise < 5) continue;

      const filamentBase = filamentCount * pointsPerFilament;
      for (let si = 0; si <= vertSegments; si++) {
        const t = si / vertSegments;
        const d = t * filamentRise;
        const y = baseY - d;

        const sway = Math.sin(
          sampleX * 0.0028 + d * 0.0009 + (cfg.speed > 0 ? time * 0.28 * layer.speed * cfg.speed : 0) + phaseOffset
        ) * 32;

        const foldPhase = sampleX * 0.015 * cfg.primaryFrequency - d * (0.007 + actualLayerIndex * 0.0006) + energyFlowOffset * (0.75 + actualLayerIndex * 0.15) + phaseOffset;
        const foldAmp = 8 + expressiveness * 40 * activeTurbulence;
        const fold = Math.sin(foldPhase) * foldAmp * (1.0 - t * 0.35);

        let shockwaveDisplacement = 0;
        for (let pi = 0; pi < activePulses.length; pi++) {
          const p = activePulses[pi];
          const elapsed = time - p.birth;
          const pulseCenter = elapsed * p.speed;
          const distToPulse = Math.abs(d - pulseCenter);
          const pulseWidth = 130 + elapsed * 75;
          if (distToPulse < pulseWidth) {
            const normalizedDist = distToPulse / pulseWidth;
            const env = Math.pow(1.0 - normalizedDist, 2.2);
            const wave = Math.sin(distToPulse * 0.026 - elapsed * 4.8 + actualLayerIndex * 0.5);
            const decay = Math.exp(-elapsed * 1.35);
            shockwaveDisplacement += wave * env * p.intensity * decay * 10;
          }
        }

        const vibration = Math.sin(time * 72.0 + d * 0.18) * trebleEnergy * 2.4;
        filamentX[filamentBase + si] = xBase + sway + fold + shockwaveDisplacement + vibration;
        filamentY[filamentBase + si] = y;
      }

      filamentCount += 1;
    }

    if (filamentCount > 0) {
      const strokeGrad = ctx.createLinearGradient(0, baseY - maxRise, 0, baseY);
      const brightHSL = [baseHSL[0], baseHSL[1], Math.min(baseHSL[2] + 12, 86)];
      const filOpacity = Math.min(
        cfg.opacityCap * 1.5,
        layer.opacity * 0.58 * activeGlow * (1.0 + scaledBass * 0.12) * (1.0 + shimmerNoise)
      );

      strokeGrad.addColorStop(0, hsla(brightHSL, 0));
      strokeGrad.addColorStop(0.2, hsla(brightHSL, filOpacity * 0.32));
      strokeGrad.addColorStop(0.5, hsla(brightHSL, filOpacity * 0.85));
      strokeGrad.addColorStop(0.82, hsla(brightHSL, filOpacity));
      strokeGrad.addColorStop(1, hsla(brightHSL, filOpacity * 0.16));

      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.strokeStyle = strokeGrad;
      ctx.lineWidth = 1.1 + (1.0 - layer.widthScale) * 0.7 + actualLayerIndex * 0.3;

      setLayerShadow(ctx, brightHSL, filOpacity * 0.25, layer.blur * 0.42 * activeGlow * cfg.atmosphericFade, cfg.performanceMode);

      ctx.beginPath();
      for (let fi = 0; fi < filamentCount; fi++) {
        const base = fi * pointsPerFilament;
        ctx.moveTo(filamentX[base], filamentY[base]);
        for (let i = 1; i < pointsPerFilament; i++) {
          ctx.lineTo(filamentX[base + i], filamentY[base + i]);
        }
      }
      ctx.stroke();
      ctx.restore();
    }

    // Pass 3: Luminous Crest Highlights on foreground active layers
    if (drawCrest) {
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.beginPath();
      ctx.moveTo(crestX[0], baseY - crestRise[0]);

      for (let i = 1; i < segmentCount - 1; i++) {
        const currX = crestX[i];
        const currRise = crestRise[i];
        const nextX = crestX[i + 1];
        const nextRise = crestRise[i + 1];
        ctx.quadraticCurveTo(currX, baseY - currRise, (currX + nextX) / 2, (baseY - currRise + baseY - nextRise) / 2);
      }

      const crestHSL = [baseHSL[0], baseHSL[1], Math.min(baseHSL[2] + 16, 92)];
      const crestOpacity = Math.min(
        cfg.opacityCap * 1.9,
        layer.opacity * 0.56 * activeGlow * (1.0 + shimmerSparkle) * cfg.crestBrightness
      );

      ctx.strokeStyle = hsla(crestHSL, crestOpacity);
      ctx.lineWidth = Math.max(0.8, 1.5 + layer.blur * 0.04 * activeGlow);
      ctx.lineCap = "round";
      ctx.lineJoin = "round";

      setLayerShadow(ctx, baseHSL, crestOpacity * 0.35, layer.blur * 0.5 * activeGlow * cfg.atmosphericFade, cfg.performanceMode);

      ctx.stroke();
      ctx.restore();
    }
  }

  function getAuroraDriftAudioMultiplier(settings = {}) {
    const reactivity = settings.audioReactivity || "balanced";
    if (reactivity === "subtle") return 1.8;
    if (reactivity === "responsive") return 5.5;
    if (reactivity === "custom") {
      const bass = resolveFiniteNum(settings.bassInfluence, 1.0, 0.0, 2.5);
      const mid = resolveFiniteNum(settings.midInfluence, 1.0, 0.0, 2.5);
      const high = resolveFiniteNum(settings.highShimmer, 1.0, 0.0, 2.5);
      const avg = (bass + mid + high) / 3;
      return clamp(3.65 * avg, 0.8, 6.0);
    }
    return 3.65;
  }

  window.ParalineAuroraDrift = {
    getAuroraDriftAudioMultiplier,
    drawAuroraDrift
  };
})();
