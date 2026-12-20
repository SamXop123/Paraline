(() => {
  const {
    clamp01,
    drawGlowBand,
    drawSoftFill,
    applyOptimizedShadow,
    hexToRgb
  } = window.ParalineShared;

  const AMBIENT_TONES = {
    blue: {
      topLine: "rgba(155, 226, 255, 0.64)",
      topGlow: "rgba(120, 205, 255, 0.15)",
      bottomLine: "rgba(176, 236, 255, 0.60)",
      bottomGlow: "rgba(120, 205, 255, 0.12)",
      hazeTop: "rgba(115, 200, 255, 0.09)",
      hazeBottom: "rgba(115, 200, 255, 0.06)"
    },
    purple: {
      topLine: "rgba(210, 178, 255, 0.62)",
      topGlow: "rgba(180, 140, 255, 0.14)",
      bottomLine: "rgba(228, 196, 255, 0.58)",
      bottomGlow: "rgba(180, 140, 255, 0.12)",
      hazeTop: "rgba(186, 146, 255, 0.09)",
      hazeBottom: "rgba(186, 146, 255, 0.06)"
    },
    warm: {
      topLine: "rgba(255, 214, 166, 0.62)",
      topGlow: "rgba(255, 188, 128, 0.14)",
      bottomLine: "rgba(255, 226, 196, 0.58)",
      bottomGlow: "rgba(255, 188, 128, 0.12)",
      hazeTop: "rgba(255, 190, 124, 0.09)",
      hazeBottom: "rgba(255, 190, 124, 0.06)"
    }
  };

  function getAmbientTonePalette(settings) {
    if (settings.tone === "custom" && settings.customColors) {
      const c1 = hexToRgb(settings.customColors[0]) || [0, 242, 254];
      const c2 = hexToRgb(settings.customColors[1]) || [79, 172, 254];
      const c3 = hexToRgb(settings.customColors[2]) || [142, 226, 255];

      const str = (c, alpha) => `rgba(${c[0]}, ${c[1]}, ${c[2]}, ${alpha})`;

      return {
        topLine: str(c2, 0.64),
        topGlow: str(c2, 0.15),
        bottomLine: str(c1, 0.60),
        bottomGlow: str(c1, 0.12),
        hazeTop: str(c3, 0.09),
        hazeBottom: str(c1, 0.06)
      };
    }
    return AMBIENT_TONES[settings.tone] || AMBIENT_TONES.blue;
  }

  function getAmbientSensitivityMultiplier(settings = {}) {
    let base = 4.5;
    if (settings.sensitivity === "low") base = 3.2;
    if (settings.sensitivity === "high") base = 6.2;

    if (settings.sensitivity === "custom" && typeof settings.customSensitivity === "number") {
      return base * (settings.customSensitivity / 30);
    }
    return base;
  }

  function getAmbientGlowScale(settings = {}) {
    if (settings.glowStrength === "soft") {
      return 0.55;
    }
    if (settings.glowStrength === "strong") {
      return 1.75;
    }
    if (settings.glowStrength === "custom") {
      const raw = typeof settings.customGlowStrength === "number"
        ? settings.customGlowStrength
        : settings.customGlow;
      if (typeof raw === "number" && Number.isFinite(raw)) {
        return Math.max(0.05, Math.min(2.3, raw / 30));
      }
    }
    return 1.0;
  }

  function getAmbientOpacityScale(settings = {}) {
    if (settings.opacity === "subtle") {
      return 0.55;
    }
    if (settings.opacity === "high") {
      return 1.55;
    }
    if (settings.opacity === "custom") {
      const raw = settings.customOpacity;
      if (typeof raw === "number" && Number.isFinite(raw)) {
        return Math.max(0.05, Math.min(1.67, raw / 60));
      }
    }
    return 1.0;
  }

  function drawAmbientWaveStroke(context, options) {
    const {
      width,
      time,
      yBase,
      amplitude,
      frequency,
      speed,
      color,
      lineWidth,
      alpha,
      shadowRadius = 0,
      shadowColor = color,
      invert = false,
      xOffset = 0,
      isMirrored = false,
      performanceMode = "balanced"
    } = options;

    if (!Number.isFinite(width) || width <= 0 || alpha <= 0) {
      return;
    }

    const step = 20;
    const phaseA = time * speed;
    const phaseB = time * speed * 0.52;

    context.save();
    context.beginPath();

    let lastX = -1;
    for (let x = 0; x <= width; x += step) {
      const sampleX = isMirrored ? (width - x + xOffset) : (x + xOffset);
      const waveA = Math.sin(sampleX * frequency + phaseA);
      const waveB = Math.sin(sampleX * frequency * 0.42 - phaseB);
      const lift = (waveA + waveB) * amplitude;
      const y = yBase + (invert ? -lift : lift);

      if (x === 0) {
        context.moveTo(x, y);
      } else {
        context.lineTo(x, y);
      }
      lastX = x;
    }

    if (lastX < width) {
      const sampleX = isMirrored ? xOffset : (width + xOffset);
      const waveA = Math.sin(sampleX * frequency + phaseA);
      const waveB = Math.sin(sampleX * frequency * 0.42 - phaseB);
      const lift = (waveA + waveB) * amplitude;
      context.lineTo(width, yBase + (invert ? -lift : lift));
    }

    context.strokeStyle = color;
    context.lineWidth = lineWidth;
    context.globalAlpha = clamp01(alpha);
    if (shadowRadius > 0) {
      applyOptimizedShadow(context, shadowColor, shadowRadius, performanceMode);
    } else {
      context.shadowBlur = 0;
      context.shadowColor = "transparent";
    }
    context.stroke();
    context.restore();
  }

  function drawAmbientWave(options) {
    const {
      context,
      width,
      height,
      time,
      smoothedLevel,
      latestSource,
      edgeGradient,
      settings,
      performanceMode = "balanced"
    } = options;

    const ambientTheme = getAmbientTonePalette(settings);
    const helperDriven = latestSource === "helper";
    const glowScale = getAmbientGlowScale(settings);
    const opacityScale = getAmbientOpacityScale(settings);
    const bothMode = settings.edgeMode === "both";
    const topGlowScale = glowScale;
    const bottomGlowScale = bothMode ? glowScale * 1.08 : glowScale;
    const bottomOpacityBoost = bothMode ? 1.08 : 1.0;
    const bottomLineWidthBoost = bothMode ? 1.05 : 1.0;
    const hazeAlphaScale = clamp01(0.75 * glowScale * (0.35 + 0.65 * opacityScale));

    const suppressed = settings.suppressedEdges || {};
    const drawTop = (settings.edgeMode === "top" || settings.edgeMode === "both") && !suppressed.top;
    const drawBottom = (settings.edgeMode === "bottom" || settings.edgeMode === "both") && !suppressed.bottom;

    if (!drawTop && !drawBottom) {
      return;
    }

    context.save();
    try {
      if (drawTop && drawBottom) {
        drawGlowBand(context, width, height, edgeGradient, hazeAlphaScale);
      } else if (drawTop) {
        drawGlowBand(context, width, height * 0.5, edgeGradient, hazeAlphaScale);
      } else {
        context.save();
        context.beginPath();
        context.rect(0, height * 0.5, width, height * 0.5);
        context.clip();
        drawGlowBand(context, width, height, edgeGradient, hazeAlphaScale);
        context.restore();
      }

      const topBase = 26 + smoothedLevel * 6;
      const bottomBase = height - 62 - smoothedLevel * 18;
      const primaryAmplitude = helperDriven ? 8 + smoothedLevel * 38 : 5 + smoothedLevel * 12;
      const secondaryAmplitude = helperDriven ? 3 + smoothedLevel * 16 : 2 + smoothedLevel * 6;
      const isMirrored = Boolean(settings.isMirrored);
      const xOffset = (settings.panoramic && typeof settings.panoramic.xOffset === "number")
        ? settings.panoramic.xOffset
        : (typeof settings.xOffset === "number" ? settings.xOffset : 0);

      if (drawTop) {
        drawSoftFill(context, {
          width,
          time,
          yBase: topBase,
          amplitude: primaryAmplitude * 0.6,
          frequency: 0.0064,
          speed: 0.28,
          color: ambientTheme.topGlow,
          thickness: 22,
          alphaScale: clamp01(0.65 * topGlowScale * opacityScale),
          invert: true,
          xOffset,
          isMirrored
        });
        // Soft contrast backing keeps light waves visible against bright wallpapers without muddying dark ones.
        drawAmbientWaveStroke(context, {
          width,
          time,
          yBase: topBase,
          amplitude: primaryAmplitude * 0.6,
          frequency: 0.0088,
          speed: 0.26,
          color: "rgba(6, 11, 24, 0.22)",
          lineWidth: 2.5,
          alpha: 0.28 * opacityScale,
          shadowRadius: 0,
          invert: true,
          xOffset,
          isMirrored,
          performanceMode
        });
        drawAmbientWaveStroke(context, {
          width,
          time,
          yBase: topBase,
          amplitude: primaryAmplitude * 0.6,
          frequency: 0.0088,
          speed: 0.26,
          color: ambientTheme.topLine,
          lineWidth: 1.35,
          alpha: 0.58 * opacityScale,
          shadowRadius: (7 + primaryAmplitude * 0.12) * topGlowScale,
          shadowColor: ambientTheme.topLine,
          invert: true,
          xOffset,
          isMirrored,
          performanceMode
        });
        drawAmbientWaveStroke(context, {
          width,
          time,
          yBase: topBase + 6,
          amplitude: secondaryAmplitude * 0.55,
          frequency: 0.0112,
          speed: 0.34,
          color: ambientTheme.topGlow,
          lineWidth: 0.9,
          alpha: 0.28 * (0.4 + 0.6 * topGlowScale) * opacityScale,
          shadowRadius: 0,
          invert: true,
          xOffset,
          isMirrored,
          performanceMode
        });
      }

      if (drawBottom) {
        drawSoftFill(context, {
          width,
          time,
          yBase: bottomBase,
          amplitude: primaryAmplitude * 0.9,
          frequency: 0.007,
          speed: 0.32,
          color: ambientTheme.bottomGlow,
          thickness: 32,
          alphaScale: clamp01(0.65 * bottomGlowScale * opacityScale),
          xOffset,
          isMirrored
        });
        drawAmbientWaveStroke(context, {
          width,
          time,
          yBase: bottomBase,
          amplitude: primaryAmplitude * 0.9,
          frequency: 0.0102,
          speed: 0.34,
          color: "rgba(6, 11, 24, 0.24)",
          lineWidth: 2.7 * bottomLineWidthBoost,
          alpha: 0.30 * opacityScale,
          shadowRadius: 0,
          xOffset,
          isMirrored,
          performanceMode
        });
        drawAmbientWaveStroke(context, {
          width,
          time,
          yBase: bottomBase,
          amplitude: primaryAmplitude * 0.9,
          frequency: 0.0102,
          speed: 0.34,
          color: ambientTheme.bottomLine,
          lineWidth: 1.55 * bottomLineWidthBoost,
          alpha: 0.64 * bottomOpacityBoost * opacityScale,
          shadowRadius: (8 + primaryAmplitude * 0.14) * bottomGlowScale,
          shadowColor: ambientTheme.bottomLine,
          xOffset,
          isMirrored,
          performanceMode
        });
        drawAmbientWaveStroke(context, {
          width,
          time,
          yBase: bottomBase - 8,
          amplitude: secondaryAmplitude,
          frequency: 0.013,
          speed: 0.48,
          color: ambientTheme.bottomGlow,
          lineWidth: 1.0 * bottomLineWidthBoost,
          alpha: 0.32 * (0.4 + 0.6 * bottomGlowScale) * opacityScale,
          shadowRadius: 0,
          xOffset,
          isMirrored,
          performanceMode
        });
      }
    } finally {
      context.shadowBlur = 0;
      context.shadowColor = "transparent";
      context.globalAlpha = 1;
      context.restore();
    }
  }

  window.ParalineAmbientWave = {
    getAmbientTonePalette,
    getAmbientSensitivityMultiplier,
    getAmbientGlowScale,
    getAmbientOpacityScale,
    drawAmbientWave
  };
})();
