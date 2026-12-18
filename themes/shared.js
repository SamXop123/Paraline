(() => {
  const TRANSPARENT_HAZE = {
    hazeTop: "rgba(0, 0, 0, 0)",
    hazeBottom: "rgba(0, 0, 0, 0)"
  };

  function clamp01(value) {
    return Math.max(0, Math.min(1, value));
  }

  function getGlowMultiplier(strength) {
    if (strength === "soft") {
      return 0.75;
    }

    if (strength === "strong") {
      return 2.0;
    }

    return 1;
  }

  function resolveAnimatedColor(style, normalizedDistance, animationOffset, opacity, lightnessBoost = 0) {
    if (style.mode === "rainbow") {
      return `hsla(${normalizedDistance * 360 + animationOffset}, ${style.saturation}%, ${style.lightness + lightnessBoost}%, ${opacity})`;
    }
    if (style.mode === "single") {
      return `hsla(${style.hue}, ${style.saturation}%, ${style.lightness + lightnessBoost}%, ${opacity})`;
    }

    const hueBlend = Math.sin(normalizedDistance * Math.PI * 2 + animationOffset * 0.025) * 0.5 + 0.5;
    const hue = style.hueA + (style.hueB - style.hueA) * hueBlend;
    return `hsla(${hue}, ${style.saturation}%, ${style.lightness + lightnessBoost}%, ${opacity})`;
  }

  function drawWave(context, options) {
    const {
      width,
      time,
      yBase,
      amplitude,
      frequency,
      speed,
      color,
      lineWidth,
      opacity,
      glowScale = 1,
      invert = false,
      xOffset = 0,
      isMirrored = false,
      performanceMode = "balanced"
    } = options;

    if (!Number.isFinite(width) || width <= 0) {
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
    context.globalAlpha = clamp01(opacity * glowScale);
    if (opacity > 0.5) {
      applyOptimizedShadow(context, color, (12 + amplitude * 0.22) * glowScale, performanceMode);
    } else {
      context.shadowBlur = 0;
    }
    context.stroke();
    context.restore();
  }

  function drawGlowBand(context, width, height, edgeGradient, glowScale = 1) {
    context.save();
    context.globalAlpha = clamp01(glowScale);
    context.shadowBlur = 0;
    context.fillStyle = edgeGradient;
    context.fillRect(0, 0, width, height);
    context.restore();
  }

  function drawSoftFill(context, options) {
    const {
      width,
      time,
      yBase,
      amplitude,
      frequency,
      speed,
      color,
      thickness,
      alphaScale = 1,
      invert = false,
      xOffset = 0,
      isMirrored = false
    } = options;

    if (!Number.isFinite(width) || width <= 0) {
      return;
    }

    const step = 24;
    const phaseA = time * speed;
    const phaseB = time * speed * 0.45;

    context.save();
    context.beginPath();
    context.moveTo(0, yBase);

    let lastX = 0;
    for (let x = 0; x <= width; x += step) {
      const sampleX = isMirrored ? (width - x + xOffset) : (x + xOffset);
      const waveA = Math.sin(sampleX * frequency + phaseA);
      const waveB = Math.sin(sampleX * frequency * 0.35 - phaseB);
      const lift = (waveA + waveB) * amplitude;
      context.lineTo(x, yBase + (invert ? -lift : lift));
      lastX = x;
    }

    if (lastX < width) {
      const sampleX = isMirrored ? xOffset : (width + xOffset);
      const waveA = Math.sin(sampleX * frequency + phaseA);
      const waveB = Math.sin(sampleX * frequency * 0.35 - phaseB);
      const lift = (waveA + waveB) * amplitude;
      context.lineTo(width, yBase + (invert ? -lift : lift));
    }

    context.lineTo(width, yBase + (invert ? -thickness : thickness));
    context.lineTo(0, yBase + (invert ? -thickness : thickness));
    context.closePath();

    context.globalAlpha = clamp01(alphaScale);
    context.shadowBlur = 0;
    context.fillStyle = color;
    context.fill();
    context.restore();
  }

  function computeWrappedDistance(leadDistance, segmentDistance, perimeter, direction) {
    if (direction >= 0) {
      return ((leadDistance - segmentDistance) % perimeter + perimeter) % perimeter;
    }

    return ((segmentDistance - leadDistance) % perimeter + perimeter) % perimeter;
  }

  function hexToRgb(hex) {
    if (typeof hex !== "string") {
      return null;
    }
    const cleanHex = hex.replace(/^#/, '');
    if (!/^[0-9a-fA-F]{3,8}$/.test(cleanHex)) {
      return null;
    }
    const fullHex = cleanHex.length === 3
      ? cleanHex.split('').map(c => c + c).join('')
      : cleanHex.slice(0, 6);
    const bigint = parseInt(fullHex, 16);
    return [
      (bigint >> 16) & 255,
      (bigint >> 8) & 255,
      bigint & 255
    ];
  }

  function hexToHsl(hex) {
    const rgb = hexToRgb(hex);
    if (!rgb) return { h: 0, s: 0, l: 0 };
    let [ r, g, b ] = rgb;
    r /= 255; g /= 255; b /= 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    let h, s, l = (max + min) / 2;

    if (max === min) {
      h = s = 0;
    } else {
      const d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      switch (max) {
        case r: h = (g - b) / d + (g < b ? 6 : 0); break;
        case g: h = (b - r) / d + 2; break;
        case b: h = (r - g) / d + 4; break;
      }
      h /= 6;
    }
    return { h: h * 360, s: s * 100, l: l * 100 };
  }

  // Largest native blur used in balanced mode. Skia blur cost grows with the
  // kernel size, so very wide glows are capped there.
  const BALANCED_MAX_SHADOW_BLUR = 14;

  // The shadowBlur applyOptimizedShadow() would set for a requested radius.
  function getOptimizedBlur(blurRadius, performanceMode = 'balanced') {
    if (performanceMode === 'performance' || !(blurRadius > 0)) {
      return 0;
    }
    if (performanceMode === 'quality') {
      return blurRadius;
    }
    return Math.min(blurRadius * 0.5, BALANCED_MAX_SHADOW_BLUR);
  }

  function applyOptimizedShadow(context, color, blurRadius, performanceMode = 'balanced') {
    const blur = getOptimizedBlur(blurRadius, performanceMode);
    if (blur === 0) {
      context.shadowBlur = 0;
      context.shadowColor = 'transparent';
      return;
    }
    context.shadowBlur = blur;
    context.shadowColor = color;
  }

  function getPerformanceMultiplier(performanceMode) {
    switch (performanceMode) {
      case 'performance': return 0.4;
      case 'balanced': return 0.7;
      case 'quality': return 1.0;
      default: return 1.0;
    }
  }

  // --- Color Cache ---
  // Avoids per-frame hsla() string allocations by caching results
  // keyed on quantized inputs. Fixed-size to prevent memory growth.
  // Key includes style identity (hueA/hueB/saturation/lightness) to prevent
  // stale colors when switching between color styles (e.g. neonBlue → neonPurple).
  const COLOR_CACHE_MAX_SIZE = 512;
  const colorCacheMap = new Map();

  function getCachedColor(style, normalizedDistance, animationOffset, opacity, lightnessBoost) {
    // Quantize inputs to reduce unique keys while preserving visual fidelity
    const qDist = (normalizedDistance * 100) | 0;
    const qOffset = (animationOffset * 10) | 0;
    const qOpacity = (opacity * 100) | 0;
    const qBoost = (lightnessBoost * 10) | 0;

    // Include style identity in key — prevents cross-style cache collisions
    let key;
    if (style.mode === "rainbow") {
      key = `r:${style.saturation}:${style.lightness}:${qDist}:${qOffset}:${qOpacity}:${qBoost}`;
    } else if (style.mode === "single") {
      const qHue = Number.isFinite(style.hue) ? (style.hue | 0) : "u";
      key = `s:${qHue}:${style.saturation}:${style.lightness}:${qOpacity}:${qBoost}`;
    } else {
      const qHueA = Number.isFinite(style.hueA) ? (style.hueA | 0) : "u";
      const qHueB = Number.isFinite(style.hueB) ? (style.hueB | 0) : "u";
      key = `g:${qHueA}:${qHueB}:${style.saturation}:${style.lightness}:${qDist}:${qOffset}:${qOpacity}:${qBoost}`;
    }

    const cached = colorCacheMap.get(key);
    if (cached !== undefined) {
      return cached;
    }

    const color = resolveAnimatedColor(style, normalizedDistance, animationOffset, opacity, lightnessBoost);

    // Evict oldest entries when cache is full
    if (colorCacheMap.size >= COLOR_CACHE_MAX_SIZE) {
      const firstKey = colorCacheMap.keys().next().value;
      colorCacheMap.delete(firstKey);
    }

    colorCacheMap.set(key, color);
    return color;
  }

  // --- Gradient Builder ---
  // Creates a CanvasLinearGradient from an array of color stops for batched edge rendering.
  // This enables drawing an entire edge with a single stroke() call while preserving
  // the per-segment color gradient effect.
  // Accepts an optional `count` parameter for pre-allocated reusable arrays — callers
  // can pass a larger buffer and specify how many stops to actually use.
  function buildEdgeGradient(context, x1, y1, x2, y2, colorStops, count) {
    const gradient = context.createLinearGradient(x1, y1, x2, y2);
    const len = count !== undefined ? count : colorStops.length;
    for (let i = 0; i < len; i++) {
      gradient.addColorStop(colorStops[i].position, colorStops[i].color);
    }
    return gradient;
  }

  // --- Border Geometry Cache ---
  // Stores precomputed border coordinates to avoid recalculation every frame.
  // Invalidated on resize or settings change.
  let cachedBorderGeometry = null;

  function computeBorderGeometry(width, height, edgeOffset) {
    const left = 0;
    const top = 0;
    const right = Math.max(left + 1, width - edgeOffset);
    const bottom = Math.max(top + 1, height - edgeOffset);
    const horizontal = right - left;
    const vertical = bottom - top;
    const perimeter = horizontal * 2 + vertical * 2;

    return { left, top, right, bottom, horizontal, vertical, perimeter };
  }

  function getCachedBorderGeometry(width, height, edgeOffset) {
    if (
      cachedBorderGeometry &&
      cachedBorderGeometry.width === width &&
      cachedBorderGeometry.height === height &&
      cachedBorderGeometry.edgeOffset === edgeOffset
    ) {
      return cachedBorderGeometry.geometry;
    }

    const geometry = computeBorderGeometry(width, height, edgeOffset);
    cachedBorderGeometry = { width, height, edgeOffset, geometry };
    return geometry;
  }

  window.ParalineShared = {
    TRANSPARENT_HAZE,
    clamp01,
    getGlowMultiplier,
    resolveAnimatedColor,
    getCachedColor,
    buildEdgeGradient,
    getCachedBorderGeometry,
    drawWave,
    drawGlowBand,
    drawSoftFill,
    computeWrappedDistance,
    hexToRgb,
    hexToHsl,
    applyOptimizedShadow,
    getOptimizedBlur,
    getPerformanceMultiplier
  };
})();
