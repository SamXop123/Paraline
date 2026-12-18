(() => {
  const {
    clamp01,
    computeWrappedDistance,
    getGlowMultiplier,
    getCachedColor,
    buildEdgeGradient,
    hexToHsl,
    applyOptimizedShadow,
    getPerformanceMultiplier
  } = window.ParalineShared;

  const FLOW_BORDER_STYLES = {
    rainbow: { mode: "rainbow", saturation: 96, lightness: 64 },
    cool: { mode: "range", hueA: 190, hueB: 228, saturation: 92, lightness: 66 },
    warm: { mode: "range", hueA: 20, hueB: 52, saturation: 94, lightness: 68 }
  };

  function getFlowBorderStyle(settings, colorModulation, dynamicHue) {
    if (colorModulation && colorModulation.enabled && typeof dynamicHue === "number") {
      return { mode: "single", hue: dynamicHue, saturation: 95, lightness: 60 };
    }
    if (settings.colorStyle === "custom" && settings.customColors && settings.customColors.length >= 2) {
      const hsl1 = hexToHsl(settings.customColors[0]);
      const hsl2 = hexToHsl(settings.customColors[1]);
      return { mode: "range", hueA: hsl1.h, hueB: hsl2.h, saturation: hsl1.s, lightness: hsl1.l };
    }
    return FLOW_BORDER_STYLES[settings.colorStyle] || FLOW_BORDER_STYLES.rainbow;
  }

  function getFlowAudioMultiplier(settings) {
    let base = 1.5;
    if (settings.speedMode === "calm") base = 1.2;
    if (settings.speedMode === "energetic") base = 1.8;

    if (settings.speedMode === "custom" && typeof settings.customSensitivity === "number") {
      return base * (settings.customSensitivity / 30);
    }
    return base;
  }

  function getFlowDirectionValue(settings = {}) {
    const base = settings.direction === "anticlockwise" ? -1 : 1;
    const isPanoramicActive = Boolean(settings.panoramic && settings.panoramic.perimeter);
    return (!isPanoramicActive && settings.isMirrored) ? -base : base;
  }

  function clampRange(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  // Gradient stop spacing (px). "custom" reads the Segment Length slider
  // (customGap, 2-30) so it never shares a value with Border Width.
  // 2.5 px per step keeps the slider default (7) at ~medium (17.5 px).
  const FLOW_SEGMENT_PX_PER_GAP = 2.5;
  const FLOW_SEGMENT_MIN_PX = 8;
  const FLOW_SEGMENT_MAX_PX = 75;

  function getFlowSegmentLength(settings) {
    if (settings.segmentLength === "custom") {
      const gap = Number.isFinite(settings.customGap) ? settings.customGap : 7;
      return clampRange(gap * FLOW_SEGMENT_PX_PER_GAP, FLOW_SEGMENT_MIN_PX, FLOW_SEGMENT_MAX_PX);
    }

    if (settings.segmentLength === "short") {
      return 14;
    }

    if (settings.segmentLength === "long") {
      return 28;
    }

    return 18;
  }

  // Border Width slider (customThickness 1-20) to base stroke width in px:
  // 1 -> 1.0 (hairline), 4 -> 2.8 (between medium and thick), 20 -> 12.4 (bold).
  function getCustomFlowWidth(customThickness) {
    const slider = clampRange(customThickness, 1, 20);
    return 1 + (slider - 1) * 0.6;
  }

  function getFlowBorderThickness(settings = {}) {
    if (settings.borderThickness === "custom") {
      return getCustomFlowWidth(Number.isFinite(settings.customThickness) ? settings.customThickness : 4);
    }
    if (settings.borderThickness === "thin") return 1.5;
    if (settings.borderThickness === "thick") return 3.5;
    return 2.2;
  }

  // 1.0 = medium. Custom slider value 30 (shown as 3.0 in settings) equals medium.
  function getFlowGlowMultiplier(settings = {}) {
    if (settings.glowStrength === "custom") {
      const raw = Number.isFinite(settings.customGlowStrength)
        ? settings.customGlowStrength
        : (Number.isFinite(settings.customGlow) ? settings.customGlow : 30);
      return clampRange(raw / 30, 0.2, 3.4);
    }
    return getGlowMultiplier(settings.glowStrength);
  }

  function getFlowSpeedProfile(settings) {
    if (settings.speedMode === "custom" && typeof settings.customSpeed === "number") {
      const scale = settings.customSpeed / 30;
      return { base: 220 * scale, boost: 620 * scale };
    }

    if (settings.speedMode === "calm") {
      return { base: 150, boost: 460 };
    }

    if (settings.speedMode === "energetic") {
      return { base: 300, boost: 860 };
    }

    return { base: 220, boost: 620 };
  }

  // --- Pre-allocated reusable buffer for color stops ---
  // Eliminates per-frame array/object allocations in the hot render loop.
  // Sized for the maximum realistic segment count per edge.
  const MAX_FLOW_STOPS = 257;
  const flowColorStops = Array.from({ length: MAX_FLOW_STOPS }, () => ({ position: 0, color: "" }));

  // Optimized: Batch all segments into a single stroke per edge using CanvasGradient.
  // The trail/shimmer intensity variations are encoded as gradient stop opacity and
  // lightness changes, preserving the flowing animation while reducing draw calls
  // from O(segments) to O(1) per edge.
  //
  // Tradeoff: Canvas does not support per-segment lineWidth within a single stroke.
  // The original code varied width per segment (~0.7-0.9px boost on trail segments).
  // We use the weighted-average trail strength for the edge's lineWidth, which closely
  // approximates the visual weight. The trail effect is primarily conveyed through
  // the color/opacity gradient, which IS fully preserved.
  function drawFlowBorderEdge(context, options) {
    const {
      x1,
      y1,
      x2,
      y2,
      startDistance,
      perimeter,
      travelDistance,
      direction,
      thickness,
      glowBlur,
      glowMultiplier,
      segmentLength,
      colorStyle,
      performanceMode = 'balanced'
    } = options;

    const edgeLength = Math.hypot(x2 - x1, y2 - y1);
    const segmentCount = Math.max(1, Math.ceil(edgeLength / segmentLength));
    const stopCount = Math.min(segmentCount + 1, MAX_FLOW_STOPS);
    const stopDivisor = Math.max(1, stopCount - 1);
    const leadDistance = travelDistance;
    const oppositeLeadDistance = (leadDistance + perimeter * 0.5) % perimeter;
    const emphasisLength = perimeter * 0.3;
    const perfMultiplier = getPerformanceMultiplier(performanceMode);

    // Build color stops into pre-allocated buffer and accumulate trail strength
    let totalTrailStrength = 0;
    let peakTrailStrength = 0;
    let peakColor = null;

    for (let index = 0; index < stopCount; index++) {
      const t = index / stopDivisor;
      const segmentDistance = startDistance + edgeLength * t;
      const normalizedDistance = ((segmentDistance % perimeter) + perimeter) % perimeter / perimeter;
      const wrappedDistanceA = computeWrappedDistance(leadDistance, segmentDistance, perimeter, direction);
      const wrappedDistanceB = computeWrappedDistance(oppositeLeadDistance, segmentDistance, perimeter, direction);
      const bandStrengthA = clamp01(1 - wrappedDistanceA / emphasisLength);
      const bandStrengthB = clamp01(1 - wrappedDistanceB / emphasisLength);
      const trailStrength = Math.max(bandStrengthA * bandStrengthA, bandStrengthB * bandStrengthB);
      const shimmerPhase = normalizedDistance * Math.PI * 2 - (travelDistance / perimeter) * 4.8;
      const shimmer = Math.sin(shimmerPhase * 2.1 - 0.8) * 0.5 + 0.5;
      const intensity = 0.22 + trailStrength * 0.62 + shimmer * 0.08;
      const opacity = Math.min(0.92, (0.2 + intensity * 0.5) * (0.88 + glowMultiplier * 0.18));
      const color = getCachedColor(colorStyle, normalizedDistance, travelDistance * 0.62, opacity, intensity * 10);

      // Reuse pre-allocated stop object
      flowColorStops[index].position = t;
      flowColorStops[index].color = color;

      totalTrailStrength += trailStrength;
      if (trailStrength > peakTrailStrength) {
        peakTrailStrength = trailStrength;
        peakColor = color;
      }
    }

    // Create gradient along the edge and draw with a single stroke
    const gradient = buildEdgeGradient(context, x1, y1, x2, y2, flowColorStops, stopCount);

    context.beginPath();
    context.moveTo(x1, y1);
    context.lineTo(x2, y2);
    context.strokeStyle = gradient;

    // Use weighted-average trail strength for lineWidth (not peak — avoids bloating entire edge)
    const avgTrailStrength = totalTrailStrength / stopCount;
    context.lineWidth = thickness + avgTrailStrength * (0.7 + glowMultiplier * 0.2);

    // Apply shadow once per edge using the peak trail color for glow
    const optimizedBlur = glowBlur * (0.45 + peakTrailStrength * (0.85 + glowMultiplier * 0.2)) * perfMultiplier;
    applyOptimizedShadow(context, peakColor || "transparent", optimizedBlur, performanceMode);

    context.stroke();
  }

  function drawFlowBorder(options) {
    const {
      context,
      width,
      height,
      smoothedLevel,
      flowTravelDistance,
      settings,
      performanceMode = 'balanced',
      colorModulation,
      dynamicHue
    } = options;

    const colorStyle = getFlowBorderStyle(settings, colorModulation, dynamicHue);
    const glowMultiplier = getFlowGlowMultiplier(settings);
    const thickness = getFlowBorderThickness(settings) + smoothedLevel * (0.95 + glowMultiplier * 0.18);

    const panoramic = settings.panoramic;
    const isPanoramicActive = Boolean(panoramic && panoramic.perimeter && panoramic.edges);
    const suppressed = settings.suppressedEdges || {};

    const activeTop = !suppressed.top && (!isPanoramicActive || Boolean(panoramic.edges.top));
    const activeRight = !suppressed.right && (!isPanoramicActive || Boolean(panoramic.edges.right));
    const activeBottom = !suppressed.bottom && (!isPanoramicActive || Boolean(panoramic.edges.bottom));
    const activeLeft = !suppressed.left && (!isPanoramicActive || Boolean(panoramic.edges.left));

    // Inset only the edges that are drawn so the full stroke stays on-screen, even
    // at the widest custom width. Edges facing a neighboring display run flush to
    // the canvas so borders meet across the seam. The +1.5 margin also covers the
    // per-edge trail boost (at most ~0.7 px each side) added in drawFlowBorderEdge.
    const edgeOffset = Math.max(1, thickness * 0.5) + 1.5;
    const left = activeLeft ? edgeOffset : 0;
    const top = activeTop ? edgeOffset : 0;
    const right = Math.max(left + 1, activeRight ? width - edgeOffset : width);
    const bottom = Math.max(top + 1, activeBottom ? height - edgeOffset : height);

    // Distances are measured in canvas coordinates from each edge's canvas corner,
    // matching the panoramic startDistance convention in multiMonitorHelper.js.
    // The single-display perimeter no longer depends on the audio-driven inset, so
    // travelDistance does not jump when the border width pulses.
    const perimeter = isPanoramicActive ? panoramic.perimeter : 2 * (width + height);

    const direction = getFlowDirectionValue(settings);
    const travelDistance = (((flowTravelDistance * direction) % perimeter) + perimeter) % perimeter;
    const segmentLength = getFlowSegmentLength(settings);
    const glowBlur = (8 + smoothedLevel * 12) * glowMultiplier;

    context.save();
    try {
      context.globalAlpha = 1;
      context.lineCap = "round";
      context.lineJoin = "round";

      const edgesInfo = isPanoramicActive ? panoramic.edges : null;
      const topStart = edgesInfo && edgesInfo.top ? edgesInfo.top.startDistance : 0;
      const rightStart = edgesInfo && edgesInfo.right ? edgesInfo.right.startDistance : width;
      const bottomStart = edgesInfo && edgesInfo.bottom ? edgesInfo.bottom.startDistance : width + height;
      const leftStart = edgesInfo && edgesInfo.left ? edgesInfo.left.startDistance : width * 2 + height;

      if (activeTop) {
        drawFlowBorderEdge(context, { x1: left, y1: top, x2: right, y2: top, startDistance: topStart + left, perimeter, travelDistance, direction, thickness, glowBlur, glowMultiplier, segmentLength, colorStyle, performanceMode });
      }
      if (activeRight) {
        drawFlowBorderEdge(context, { x1: right, y1: top, x2: right, y2: bottom, startDistance: rightStart + top, perimeter, travelDistance, direction, thickness, glowBlur, glowMultiplier, segmentLength, colorStyle, performanceMode });
      }
      if (activeBottom) {
        drawFlowBorderEdge(context, { x1: right, y1: bottom, x2: left, y2: bottom, startDistance: bottomStart + (width - right), perimeter, travelDistance, direction, thickness, glowBlur, glowMultiplier, segmentLength, colorStyle, performanceMode });
      }
      if (activeLeft) {
        drawFlowBorderEdge(context, { x1: left, y1: bottom, x2: left, y2: top, startDistance: leftStart + (height - bottom), perimeter, travelDistance, direction, thickness, glowBlur, glowMultiplier, segmentLength, colorStyle, performanceMode });
      }
    } finally {
      context.shadowBlur = 0;
      context.shadowColor = "transparent";
      context.globalAlpha = 1;
      context.restore();
    }
  }

  window.ParalineFlowBorder = {
    getFlowAudioMultiplier,
    getFlowDirectionValue,
    getFlowSpeedProfile,
    getFlowBorderThickness,
    getFlowSegmentLength,
    drawFlowBorder
  };
})();
