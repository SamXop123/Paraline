(() => {
  const {
    getGlowMultiplier,
    drawWave,
    drawGlowBand,
    drawSoftFill,
    hexToRgb
  } = window.ParalineShared;

  const AMBIENT_TONES = {
    blue: {
      topLine: "rgba(145, 220, 255, 0.34)",
      topGlow: "rgba(120, 205, 255, 0.12)",
      bottomLine: "rgba(168, 232, 255, 0.22)",
      bottomGlow: "rgba(120, 205, 255, 0.08)",
      hazeTop: "rgba(115, 200, 255, 0.10)",
      hazeBottom: "rgba(115, 200, 255, 0.06)"
    },
    purple: {
      topLine: "rgba(202, 168, 255, 0.32)",
      topGlow: "rgba(180, 140, 255, 0.12)",
      bottomLine: "rgba(232, 196, 255, 0.20)",
      bottomGlow: "rgba(180, 140, 255, 0.08)",
      hazeTop: "rgba(186, 146, 255, 0.10)",
      hazeBottom: "rgba(186, 146, 255, 0.06)"
    },
    warm: {
      topLine: "rgba(255, 208, 156, 0.32)",
      topGlow: "rgba(255, 188, 128, 0.12)",
      bottomLine: "rgba(255, 224, 196, 0.20)",
      bottomGlow: "rgba(255, 188, 128, 0.08)",
      hazeTop: "rgba(255, 190, 124, 0.10)",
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
        topLine: str(c2, 0.34),
        topGlow: str(c2, 0.12),
        bottomLine: str(c1, 0.22),
        bottomGlow: str(c1, 0.08),
        hazeTop: str(c3, 0.10),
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
      performanceMode = 'balanced'
    } = options;

    const ambientTheme = getAmbientTonePalette(settings);
    const helperDriven = latestSource === "helper";
    const glowScale = getGlowMultiplier(settings.glowStrength) * 1.18;
    const bothMode = settings.edgeMode === "both";
    const strongBothMode = bothMode && settings.glowStrength === "strong";
    const topGlowScale = strongBothMode ? glowScale * 0.94 : glowScale;
    const bottomPresenceBoost = strongBothMode
      ? 1.55
      : bothMode
        ? 1.28
        : 1;
    const bottomGlowScale = glowScale * bottomPresenceBoost;
    const bottomOpacityBoost = strongBothMode
      ? 1.36
      : bothMode
        ? 1.18
        : 1;
    const bottomLineWidthBoost = strongBothMode
      ? 1.16
      : bothMode
        ? 1.08
        : 1;

    const suppressed = settings.suppressedEdges || {};
    const drawTop = (settings.edgeMode === "top" || settings.edgeMode === "both") && !suppressed.top;
    const drawBottom = (settings.edgeMode === "bottom" || settings.edgeMode === "both") && !suppressed.bottom;

    if (!drawTop && !drawBottom) {
      return;
    }

    context.save();
    try {
      if (drawTop && drawBottom) {
        drawGlowBand(context, width, height, edgeGradient, glowScale);
      } else if (drawTop) {
        drawGlowBand(context, width, height * 0.5, edgeGradient, topGlowScale);
      } else {
        context.save();
        context.beginPath();
        context.rect(0, height * 0.5, width, height * 0.5);
        context.clip();
        drawGlowBand(context, width, height, edgeGradient, bottomGlowScale);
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
        thickness: 28,
        alphaScale: topGlowScale,
        invert: true,
        xOffset,
        isMirrored
      });
      drawWave(context, {
        width,
        time,
        yBase: topBase,
        amplitude: primaryAmplitude * 0.6,
        frequency: 0.0088,
        speed: 0.26,
        color: ambientTheme.topLine,
        lineWidth: 1.05,
        opacity: 0.56,
        glowScale: topGlowScale,
        invert: true,
        xOffset,
        isMirrored,
        performanceMode
      });
      drawWave(context, {
        width,
        time,
        yBase: topBase + 6,
        amplitude: secondaryAmplitude * 0.55,
        frequency: 0.0112,
        speed: 0.34,
        color: ambientTheme.topGlow,
        lineWidth: 0.8,
        opacity: 0.18,
        glowScale: topGlowScale,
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
        thickness: 40,
        alphaScale: bottomGlowScale,
        xOffset,
        isMirrored
      });
      drawWave(context, {
        width,
        time,
        yBase: bottomBase,
        amplitude: primaryAmplitude * 0.9,
        frequency: 0.0102,
        speed: 0.34,
        color: ambientTheme.bottomLine,
        lineWidth: 1.25 * bottomLineWidthBoost,
        opacity: 0.68 * bottomOpacityBoost,
        glowScale: bottomGlowScale,
        xOffset,
        isMirrored,
        performanceMode
      });
      drawWave(context, {
        width,
        time,
        yBase: bottomBase - 8,
        amplitude: secondaryAmplitude,
        frequency: 0.013,
        speed: 0.48,
        color: ambientTheme.bottomGlow,
        lineWidth: 0.9 * bottomLineWidthBoost,
        opacity: 0.28 * bottomOpacityBoost,
        glowScale: bottomGlowScale,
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
    drawAmbientWave
  };
})();
