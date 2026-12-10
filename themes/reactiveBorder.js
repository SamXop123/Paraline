(() => {
  const { getGlowMultiplier, hexToRgb } = window.ParalineShared;

  // Gradient stop spacing along each edge (px). Matches the landing preview.
  const SEGMENT_LENGTH = 64;
  const PERFORMANCE_SEGMENT_LENGTH = 96;
  const MAX_STOPS = 257;

  const DEFAULT_FRAME_DELTA = 1 / 60;
  const MAX_FRAME_DELTA = 0.05;
  const MIN_FRAME_DELTA = 0.001;

  const BACKING_STROKE = "rgba(255, 255, 255, 0.05)";

  const REACTIVE_BORDER_STYLES = {
    rainbow: { mode: "rainbow", saturation: 92, lightness: 64 },
    neonBlue: { mode: "range", hueA: 192, hueB: 220, saturation: 98, lightness: 66 },
    neonPurple: { mode: "range", hueA: 270, hueB: 304, saturation: 98, lightness: 70 },
    warmGlow: { mode: "range", hueA: 22, hueB: 48, saturation: 96, lightness: 68 }
  };

  // Layered vector glow recipes. `width` is a multiple of the core thickness and
  // `alpha` a multiple of the current opacity. The core pass is never scaled by
  // glow strength so the border line itself stays crisp.
  // quality mirrors ReactiveBorderPreview.tsx exactly; balanced trims the outer
  // halo slightly; performance keeps a single halo plus the core.
  const GLOW_PASSES = {
    quality: [
      { width: 6.0, alpha: 0.12, halo: true },
      { width: 3.0, alpha: 0.32, halo: true },
      { width: 1.0, alpha: 1.0, halo: false }
    ],
    balanced: [
      { width: 5.6, alpha: 0.115, halo: true },
      { width: 3.0, alpha: 0.32, halo: true },
      { width: 1.0, alpha: 1.0, halo: false }
    ],
    performance: [
      { width: 3.6, alpha: 0.22, halo: true },
      { width: 1.0, alpha: 1.0, halo: false }
    ]
  };

  // Hue flow is integrated frame-by-frame so audio-driven speed changes only
  // ever accelerate the flow; they never rescale the total elapsed time.
  let lastTime = null;
  let hueOffset = 0;

  let paletteCacheKey = null;
  let paletteCacheValue = null;

  const edgeBuffer = [
    { x1: 0, y1: 0, x2: 0, y2: 0, startDistance: 0, gradient: null },
    { x1: 0, y1: 0, x2: 0, y2: 0, startDistance: 0, gradient: null },
    { x1: 0, y1: 0, x2: 0, y2: 0, startDistance: 0, gradient: null },
    { x1: 0, y1: 0, x2: 0, y2: 0, startDistance: 0, gradient: null }
  ];

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function fract(value) {
    return value - Math.floor(value);
  }

  function getCustomPalette(customColors) {
    if (!Array.isArray(customColors)) {
      return null;
    }

    const key = JSON.stringify(customColors);
    if (key === paletteCacheKey) {
      return paletteCacheValue;
    }

    const parsed = [];
    for (const color of customColors) {
      const rgb = hexToRgb(color);
      if (rgb) {
        parsed.push(rgb);
      }
    }

    paletteCacheKey = key;
    paletteCacheValue = parsed.length > 0 ? parsed : null;
    return paletteCacheValue;
  }

  function getReactiveColorStyle(settings, colorModulation, dynamicHue) {
    if (colorModulation && colorModulation.enabled && Number.isFinite(dynamicHue)) {
      return { mode: "single", hue: dynamicHue, saturation: 95, lightness: 60 };
    }

    if (settings.colorStyle === "custom") {
      const palette = getCustomPalette(settings.customColors);
      if (palette) {
        return { mode: "palette", colors: palette };
      }
      return REACTIVE_BORDER_STYLES.rainbow;
    }

    return REACTIVE_BORDER_STYLES[settings.colorStyle] || REACTIVE_BORDER_STYLES.rainbow;
  }

  // `position` is the normalized place on the color loop in [0, 1).
  function resolveReactiveColor(style, position, alpha) {
    if (style.mode === "rainbow") {
      return `hsla(${(position * 360).toFixed(1)}, ${style.saturation}%, ${style.lightness}%, ${alpha})`;
    }

    if (style.mode === "single") {
      return `hsla(${style.hue.toFixed(1)}, ${style.saturation}%, ${style.lightness}%, ${alpha})`;
    }

    if (style.mode === "palette") {
      const colors = style.colors;
      const count = colors.length;
      if (count === 1) {
        const [r, g, b] = colors[0];
        return `rgba(${r}, ${g}, ${b}, ${alpha})`;
      }

      // Cyclic interpolation a -> b -> c -> a so the loop closes seamlessly.
      const scaled = position * count;
      const index = Math.floor(scaled) % count;
      const linear = scaled - Math.floor(scaled);
      const mix = linear * linear * (3 - 2 * linear);
      const from = colors[index];
      const to = colors[(index + 1) % count];
      const r = Math.round(from[0] + (to[0] - from[0]) * mix);
      const g = Math.round(from[1] + (to[1] - from[1]) * mix);
      const b = Math.round(from[2] + (to[2] - from[2]) * mix);
      return `rgba(${r}, ${g}, ${b}, ${alpha})`;
    }

    const blend = Math.sin(position * Math.PI * 2) * 0.5 + 0.5;
    const hue = style.hueA + (style.hueB - style.hueA) * blend;
    return `hsla(${hue.toFixed(1)}, ${style.saturation}%, ${style.lightness}%, ${alpha})`;
  }

  function getReactiveIntensityMultiplier(settings) {
    if (settings.intensity === "low") {
      return 0.82;
    }

    if (settings.intensity === "high") {
      return 1.26;
    }

    return 1;
  }

  function getReactiveInputMultiplier(settings = {}) {
    let base = 2.4;
    if (settings.intensity === "low") base = 1.6;
    if (settings.intensity === "high") base = 3.4;

    if (settings.intensity === "custom" && typeof settings.customSensitivity === "number") {
      return base * (settings.customSensitivity / 30);
    }
    return base;
  }

  function getReactiveThicknessBase(settings) {
    const custom = Number.isFinite(settings.customThickness)
      ? clamp(settings.customThickness, 1, 20)
      : null;

    if (settings.borderThickness === "thin") return 2.15;
    if (settings.borderThickness === "medium") return 3;
    if (settings.borderThickness === "thick") return 4.25;

    // "custom" (or an unrecognized value) uses the custom slider when present.
    return custom !== null ? custom : 2.15;
  }

  // 1.0 = medium. Custom slider value 30 (shown as 3.0 in settings) equals medium.
  function getReactiveGlowMultiplier(settings) {
    if (settings.glowStrength === "custom") {
      const raw = Number.isFinite(settings.customGlowStrength)
        ? settings.customGlowStrength
        : (Number.isFinite(settings.customGlow) ? settings.customGlow : 30);
      return clamp(raw / 30, 0.2, 3.4);
    }

    return getGlowMultiplier(settings.glowStrength);
  }

  function advanceHueOffset(time, speed) {
    if (!Number.isFinite(time)) {
      return hueOffset;
    }

    let delta;
    if (lastTime === null) {
      delta = DEFAULT_FRAME_DELTA;
    } else {
      const raw = time - lastTime;
      if (raw === 0) {
        // Paused, or redrawn without the clock advancing: hold the flow still.
        delta = 0;
      } else if (raw < 0) {
        // Clock reset: resync and keep flowing from the current offset.
        delta = DEFAULT_FRAME_DELTA;
      } else {
        delta = Math.min(MAX_FRAME_DELTA, Math.max(MIN_FRAME_DELTA, raw));
      }
    }
    lastTime = time;

    if (Number.isFinite(speed)) {
      hueOffset = ((hueOffset + delta * speed) % 360 + 360) % 360;
    }
    return hueOffset;
  }

  function buildReactiveEdgeGradient(context, edge, perimeter, phase, style, alpha, segmentLength) {
    const edgeLength = Math.hypot(edge.x2 - edge.x1, edge.y2 - edge.y1);
    const segmentCount = Math.max(1, Math.ceil(edgeLength / segmentLength));
    const stopCount = Math.min(segmentCount + 1, MAX_STOPS);
    const stopDivisor = Math.max(1, stopCount - 1);
    const gradient = context.createLinearGradient(edge.x1, edge.y1, edge.x2, edge.y2);

    for (let index = 0; index < stopCount; index++) {
      const t = index / stopDivisor;
      const normalizedDistance = (edge.startDistance + edgeLength * t) / perimeter;
      gradient.addColorStop(t, resolveReactiveColor(style, fract(normalizedDistance + phase), alpha));
    }

    return gradient;
  }

  function getStartDistance(edgeInfo, fallback) {
    return edgeInfo && Number.isFinite(edgeInfo.startDistance) ? edgeInfo.startDistance : fallback;
  }

  function drawReactiveBorder(options) {
    const {
      context,
      width,
      height,
      time,
      smoothedLevel,
      settings = {},
      performanceMode = "balanced",
      colorModulation,
      dynamicHue
    } = options;

    if (!context || !(width > 0) || !(height > 0)) {
      return;
    }

    const level = Number.isFinite(smoothedLevel) ? clamp(smoothedLevel, 0, 1.5) : 0;
    const intensityMultiplier = getReactiveIntensityMultiplier(settings);
    const glowMultiplier = getReactiveGlowMultiplier(settings);
    const style = getReactiveColorStyle(settings, colorModulation, dynamicHue);

    const panoramic = settings.panoramic;
    const isPanoramicActive = Boolean(panoramic && Number.isFinite(panoramic.perimeter) && panoramic.perimeter > 0 && panoramic.edges);
    const suppressed = settings.suppressedEdges || {};

    // Audio-reactive physics (medium intensity == landing preview values).
    const thickness = getReactiveThicknessBase(settings) + level * 1.6 * intensityMultiplier;
    const opacity = clamp(0.54 + level * 0.22 * intensityMultiplier, 0, 1);
    const direction = (!isPanoramicActive && settings.isMirrored) ? -1 : 1;
    const speed = (40 + level * 140 * intensityMultiplier) * direction;
    const phase = advanceHueOffset(time, speed) / 360;

    const activeTop = !suppressed.top && (!isPanoramicActive || Boolean(panoramic.edges.top));
    const activeRight = !suppressed.right && (!isPanoramicActive || Boolean(panoramic.edges.right));
    const activeBottom = !suppressed.bottom && (!isPanoramicActive || Boolean(panoramic.edges.bottom));
    const activeLeft = !suppressed.left && (!isPanoramicActive || Boolean(panoramic.edges.left));

    if (!activeTop && !activeRight && !activeBottom && !activeLeft) {
      return;
    }

    // Inset only the edges that are drawn so halos stay on-screen. Edges facing a
    // neighboring display run flush to the canvas so borders meet across the seam.
    const edgeOffset = Math.max(1, thickness * 0.5) + 1.5;
    const left = activeLeft ? edgeOffset : 0;
    const top = activeTop ? edgeOffset : 0;
    const right = Math.max(left + 1, activeRight ? width - edgeOffset : width);
    const bottom = Math.max(top + 1, activeBottom ? height - edgeOffset : height);

    // Distances are measured in canvas coordinates from each edge's canvas corner,
    // matching the panoramic startDistance convention in multiMonitorHelper.js.
    const perimeter = isPanoramicActive ? panoramic.perimeter : 2 * (width + height);
    const edgesInfo = isPanoramicActive ? panoramic.edges : null;
    const topStart = getStartDistance(edgesInfo && edgesInfo.top, 0);
    const rightStart = getStartDistance(edgesInfo && edgesInfo.right, width);
    const bottomStart = getStartDistance(edgesInfo && edgesInfo.bottom, width + height);
    const leftStart = getStartDistance(edgesInfo && edgesInfo.left, width * 2 + height);

    let edgeCount = 0;
    function pushEdge(x1, y1, x2, y2, startDistance) {
      const edge = edgeBuffer[edgeCount++];
      edge.x1 = x1;
      edge.y1 = y1;
      edge.x2 = x2;
      edge.y2 = y2;
      edge.startDistance = startDistance;
    }

    if (activeTop) pushEdge(left, top, right, top, topStart + left);
    if (activeRight) pushEdge(right, top, right, bottom, rightStart + top);
    if (activeBottom) pushEdge(right, bottom, left, bottom, bottomStart + (width - right));
    if (activeLeft) pushEdge(left, bottom, left, top, leftStart + (height - bottom));

    const passes = GLOW_PASSES[performanceMode] || GLOW_PASSES.balanced;
    const segmentLength = performanceMode === "performance" ? PERFORMANCE_SEGMENT_LENGTH : SEGMENT_LENGTH;
    const haloWidthScale = 0.75 + 0.25 * glowMultiplier;
    const haloAlphaScale = Math.pow(glowMultiplier, 0.8);
    const stopAlpha = opacity.toFixed(3);

    for (let index = 0; index < edgeCount; index++) {
      const edge = edgeBuffer[index];
      edge.gradient = buildReactiveEdgeGradient(context, edge, perimeter, phase, style, stopAlpha, segmentLength);
    }

    // Always assign absolute globalAlpha values (never read-modify-write) so the
    // dual-theme layerContext proxy can scale each assignment by layer opacity.
    context.save();
    context.shadowBlur = 0;
    context.shadowColor = "transparent";
    context.lineCap = "round";
    context.lineJoin = "round";

    // Subtle inner backing line
    context.globalAlpha = 1;
    context.strokeStyle = BACKING_STROKE;
    context.lineWidth = thickness + 0.8;
    context.beginPath();
    if (activeTop && activeRight && activeBottom && activeLeft) {
      context.rect(left, top, right - left, bottom - top);
    } else {
      for (let index = 0; index < edgeCount; index++) {
        const edge = edgeBuffer[index];
        context.moveTo(edge.x1, edge.y1);
        context.lineTo(edge.x2, edge.y2);
      }
    }
    context.stroke();

    // Layered vector glow: every halo pass for all edges first, then the cores,
    // so a neighbor's halo never dulls a crisp core line at the corners.
    for (const pass of passes) {
      if (pass.halo) {
        context.lineWidth = thickness * Math.max(1, pass.width * haloWidthScale);
        context.globalAlpha = clamp(opacity * pass.alpha * haloAlphaScale, 0, 1);
      } else {
        context.lineWidth = thickness * pass.width;
        context.globalAlpha = clamp(opacity * pass.alpha, 0, 1);
      }

      for (let index = 0; index < edgeCount; index++) {
        const edge = edgeBuffer[index];
        context.strokeStyle = edge.gradient;
        context.beginPath();
        context.moveTo(edge.x1, edge.y1);
        context.lineTo(edge.x2, edge.y2);
        context.stroke();
      }
    }

    for (let index = 0; index < edgeCount; index++) {
      edgeBuffer[index].gradient = null;
    }

    context.globalAlpha = 1;
    context.shadowBlur = 0;
    context.restore();
  }

  window.ParalineReactiveBorder = {
    getReactiveInputMultiplier,
    drawReactiveBorder
  };
})();
