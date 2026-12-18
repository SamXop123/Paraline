(() => {
  const {
    clamp01,
    getGlowMultiplier,
    applyOptimizedShadow,
    getPerformanceMultiplier
  } = window.ParalineShared;

  // ─── Crimson Dusk Palette ───────────────────────────────────────────────────
  // Inspired by desert sunsets, ember glows, and vintage film aesthetics.
  // Deep charcoals with warm amber and crimson accents.

  const CRIMSON_COLORS = {
    emberOrange:  [255, 107,  53],   // #FF6B35 — primary glow
    deepCrimson:  [192,  57,  43],   // #C0392B — secondary glow
    warmAmber:    [243, 156,  18],   // #F39C12 — accent
    dustRed:      [220,  80,  20],   // ember mid-tone
    glowGold:     [255, 180,  60],   // bright peak
  };

  // ─── Settings helpers ───────────────────────────────────────────────────────

  function getCrimsonInputMultiplier(settings = {}) {
    let base = 3.2;
    if (settings.sensitivity === "low")  base = 2.2;
    if (settings.sensitivity === "high") base = 4.5;
    if (settings.sensitivity === "custom" && typeof settings.customSensitivity === "number") {
      return base * (settings.customSensitivity / 30);
    }
    return base;
  }

  // ─── Shared color resolver ──────────────────────────────────────────────────

  function resolveEmberColor(normalizedPos, time, opacity) {
    // Cycle through ember palette: orange → amber → crimson → amber → orange
    const palette = [
      CRIMSON_COLORS.emberOrange,
      CRIMSON_COLORS.glowGold,
      CRIMSON_COLORS.warmAmber,
      CRIMSON_COLORS.deepCrimson,
      CRIMSON_COLORS.dustRed,
    ];
    const travel  = (((normalizedPos + time * 0.04) % 1) + 1) % 1;
    const scaled  = travel * palette.length;
    const indexA  = Math.floor(scaled) % palette.length;
    const indexB  = (indexA + 1) % palette.length;
    const blend   = scaled - Math.floor(scaled);
    const cA = palette[indexA];
    const cB = palette[indexB];
    const r = Math.round(cA[0] + (cB[0] - cA[0]) * blend);
    const g = Math.round(cA[1] + (cB[1] - cA[1]) * blend);
    const b = Math.round(cA[2] + (cB[2] - cA[2]) * blend);
    return `rgba(${r},${g},${b},${opacity.toFixed(3)})`;
  }

  // ─── Bar gradient cache ─────────────────────────────────────────────────────
  // Each bar is filled with a vertical gold → crimson gradient spanning its own
  // height. A vertical gradient does not depend on x, and moving the bar opacity
  // from the stop colors into globalAlpha gives the same fill and shadow alpha
  // (both scale linearly), so gradients can be reused across bars and frames,
  // keyed by bar height in 0.25 px steps.
  const BAR_HEIGHT_STEP = 0.25;
  const BAR_GRADIENT_TOP = `rgba(${CRIMSON_COLORS.glowGold.join(",")},1)`;
  const BAR_GRADIENT_BOTTOM = `rgba(${CRIMSON_COLORS.deepCrimson.join(",")},0.4)`;
  const barGradients = new Map();
  let barGradientBaseY = null;

  function getBarGradient(context, baseY, barH) {
    if (barGradientBaseY !== baseY) {
      barGradients.clear();
      barGradientBaseY = baseY;
    }
    const key = Math.round(barH / BAR_HEIGHT_STEP);
    let gradient = barGradients.get(key);
    if (!gradient) {
      gradient = context.createLinearGradient(0, baseY - key * BAR_HEIGHT_STEP, 0, baseY);
      gradient.addColorStop(0, BAR_GRADIENT_TOP);
      gradient.addColorStop(1, BAR_GRADIENT_BOTTOM);
      barGradients.set(key, gradient);
    }
    return gradient;
  }

  // ─── Bottom Waveform bars ───────────────────────────────────────────────────
  // A warm audio-reactive waveform strip along the bottom edge.
  // Center bars are tallest (musical emphasis), tapering to edges.


  // --- Ember Particle Drift ---
  // Slow-drifting ember particles, independent of the bar visuals.
  // Particles rise gently from the bottom/sides and fade as they age.

  let _crimsonParticles = [];
  let _particlesInitialized = false;
  let _particlesDensity = null;
  let _particlesWidth = null;
  let _particlesHeight = null;
  let _lastTime = 0;

  function getCrimsonDelta(time) {
    if (!Number.isFinite(time)) {
      return 0;
    }
    if (_lastTime === 0) {
      _lastTime = time;
      return 1 / 60;
    }
    const raw = time - _lastTime;
    _lastTime = time;
    if (raw === 0) {
      return 0;
    }
    if (raw < 0) {
      return 1 / 60;
    }
    return Math.min(0.05, Math.max(0.001, raw));
  }

  function initCrimsonParticles(width, height, density) {
    const count = density === "dense" ? 60 : density === "sparse" ? 20 : 36;
    _crimsonParticles = [];
    for (let i = 0; i < count; i++) {
      _crimsonParticles.push(createEmberParticle(width, height, true));
    }
    _particlesInitialized = true;
  }

  function createEmberParticle(width, height, randomY = false) {
    return {
      x: Math.random() * width,
      y: randomY ? Math.random() * height : height + Math.random() * 30,
      size: 1 + Math.random() * 2.5,
      speed: 0.15 + Math.random() * 0.35,
      drift: (Math.random() - 0.5) * 0.3,
      life: Math.random(),
      maxLife: 0.6 + Math.random() * 0.8,
      colorPos: Math.random(),
    };
  }

  function drawCrimsonEmberParticles(options) {
    const {
      context,
      width,
      height,
      time,
      smoothedLevel,
      settings,
      performanceMode = "balanced"
    } = options;

    const density = settings.barCount || "medium";
    const needsReinit = !_particlesInitialized
      || density !== _particlesDensity
      || width !== _particlesWidth
      || height !== _particlesHeight;
    if (needsReinit) {
      initCrimsonParticles(width, height, density);
      _particlesDensity = density;
      _particlesWidth = width;
      _particlesHeight = height;
    }

    const perfMultiplier = getPerformanceMultiplier(performanceMode);
    const motionScale = options.reducedMotion ? 0.15 : 1;
    const speedBoost = (1 + smoothedLevel * 0.8) * motionScale;
    const frameScale = (options.delta || 0) * 60;

    context.globalAlpha = 1;
    context.shadowBlur = 0;

    for (let i = 0; i < _crimsonParticles.length; i++) {
      const p = _crimsonParticles[i];

      if (frameScale > 0) {
        p.y -= p.speed * speedBoost * perfMultiplier * frameScale;
        p.x += p.drift * motionScale * frameScale;
        p.life += 0.004 * speedBoost * frameScale;

        if (p.life >= p.maxLife || p.y < -20) {
          _crimsonParticles[i] = createEmberParticle(width, height, false);
          continue;
        }
      }

      const lifeRatio = p.life / p.maxLife;
      const fadeIn = Math.min(1, lifeRatio * 6);
      const fadeOut = Math.min(1, (1 - lifeRatio) * 3);
      const opacity = Math.max(0, Math.min(1, Math.min(fadeIn, fadeOut) * 0.55));

      const color = resolveEmberColor(p.colorPos, time * 0.3, opacity);

      context.beginPath();
      context.fillStyle = color;
      context.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawCrimsonDuskBottom(options) {
    const {
      context,
      width,
      height,
      time,
      smoothedLevel,
      settings,
      performanceMode = 'balanced'
    } = options;

    const glowMultiplier  = getGlowMultiplier(settings.glowStrength);
    const perfMultiplier  = getPerformanceMultiplier(performanceMode);
    const barCount        = settings.barCount === "dense"  ? 72
                          : settings.barCount === "sparse" ? 36
                          : 52;
    const barThickness    = settings.barThickness === "thin"   ? 2
                          : settings.barThickness === "thick"  ? 5
                          : settings.barThickness === "custom" && typeof settings.customThickness === "number" ? settings.customThickness
                          : 3.5;
    const gap             = 2;
    const step            = barThickness + gap;
    const totalWidth      = barCount * step;
    const startX          = (width - totalWidth) * 0.5;
    const baseY           = height;
    const maxBarHeight    = 18 + smoothedLevel * 48;
    const glowBlur        = (6 + smoothedLevel * 10) * glowMultiplier * perfMultiplier;

    context.globalAlpha = 1;
    context.shadowBlur  = 0;

    const isMirrored = Boolean(settings.isMirrored);
    const panXOffset = (settings.panoramic && typeof settings.panoramic.xOffset === "number") ? settings.panoramic.xOffset : 0;
    const panSpanWidth = (settings.panoramic && typeof settings.panoramic.spanWidth === "number" && settings.panoramic.spanWidth > 0)
      ? settings.panoramic.spanWidth
      : width;

    for (let i = 0; i < barCount; i++) {
      const rawNormalizedI = i / (barCount - 1);               // 0 -> 1
      const normalizedI   = isMirrored ? 1 - rawNormalizedI : rawNormalizedI;
      const distCenter    = Math.abs(normalizedI - 0.5) / 0.5; // 0=center, 1=edge
      const centerEnvelope = Math.pow(1 - distCenter, 1.2);
      const x = startX + i * step;
      const worldPhase = (panXOffset + (isMirrored ? (width - (x - startX)) : (x - startX))) / Math.max(1, step);

      // Organic noise per bar
      const noise = Math.sin(time * 3.2 + worldPhase * 0.42) * 0.4
                  + Math.sin(time * 1.9 + worldPhase * 0.71) * 0.3
                  + 0.3;

      const barH    = Math.max(1.5, maxBarHeight * noise * centerEnvelope);
      const opacity = clamp01(0.55 + smoothedLevel * 0.3 + centerEnvelope * 0.15);
      const color   = resolveEmberColor((panXOffset + i * step) / Math.max(1, panSpanWidth), time, opacity);

      const y = baseY - barH;

      // Gradient per bar height: bright top → deep bottom, opacity via globalAlpha
      context.fillStyle = getBarGradient(context, baseY, barH);
      context.globalAlpha = opacity;
      applyOptimizedShadow(context, color, glowBlur * (0.5 + centerEnvelope * 0.5), performanceMode);

      const radius = Math.min(barThickness * 0.5, 3);
      if (typeof context.roundRect === "function") {
        context.beginPath();
        context.roundRect(x, y, barThickness, barH, [radius, radius, 0, 0]);
        context.fill();
      } else {
        context.fillRect(x, y, barThickness, barH);
      }
    }

    context.globalAlpha = 1;
  }

  // ─── Side Ember bars ────────────────────────────────────────────────────────
  // Ember bars on left & right edges — distinct from Side Bars theme:
  //   • Crimson/amber palette (not multicolor)
  //   • Ember glow decay effect (bars fade outward from center vertically)
  //   • Subtle heat-shimmer horizontal offset on beat
  //   • Bars grow INWARD from edges (not fixed width)

  // --- Bottom Full-width bars ---
  // Edge-to-edge bars spanning the entire bottom width, more uniform height.
  // Distinct from "Bottom Compact" (centered, tapering envelope).

  function drawCrimsonDuskBottomFull(options) {
    const {
      context,
      width,
      height,
      time,
      smoothedLevel,
      settings,
      performanceMode = 'balanced'
    } = options;

    const glowMultiplier  = getGlowMultiplier(settings.glowStrength);
    const perfMultiplier  = getPerformanceMultiplier(performanceMode);
    const barCount        = settings.barCount === "dense"  ? 90
                          : settings.barCount === "sparse" ? 45
                          : 64;
    const barThickness    = settings.barThickness === "thin"   ? 2
                          : settings.barThickness === "thick"  ? 4
                          : settings.barThickness === "custom" && typeof settings.customThickness === "number" ? settings.customThickness
                          : 3;
    const step             = width / barCount;
    const barWidth          = Math.max(1, step - 1.5);
    const baseY            = height;
    const maxBarHeight     = 14 + smoothedLevel * 40;
    const glowBlur         = (5 + smoothedLevel * 9) * glowMultiplier * perfMultiplier;

    context.globalAlpha = 1;
    context.shadowBlur  = 0;

    const isMirrored = Boolean(settings.isMirrored);
    const panXOffset = (settings.panoramic && typeof settings.panoramic.xOffset === "number") ? settings.panoramic.xOffset : 0;
    const panSpanWidth = (settings.panoramic && typeof settings.panoramic.spanWidth === "number" && settings.panoramic.spanWidth > 0)
      ? settings.panoramic.spanWidth
      : width;

    for (let i = 0; i < barCount; i++) {
      const x = i * step;
      const worldX = panXOffset + (isMirrored ? (width - x) : x);
      const normalizedI = worldX / Math.max(1, panSpanWidth);
      const worldIdx = worldX / Math.max(1, step);

      const noise = Math.sin(time * 3.0 + worldIdx * 0.37) * 0.35
                  + Math.sin(time * 1.7 + worldIdx * 0.63) * 0.35
                  + 0.3;

      const barH    = Math.max(1.5, maxBarHeight * Math.max(0.15, noise));
      const opacity = clamp01(0.5 + smoothedLevel * 0.32);
      const color   = resolveEmberColor(normalizedI, time, opacity);

      const y = baseY - barH;

      context.fillStyle = getBarGradient(context, baseY, barH);
      context.globalAlpha = opacity;
      applyOptimizedShadow(context, color, glowBlur, performanceMode);

      const radius = Math.min(barThickness, 2);
      if (typeof context.roundRect === "function") {
        context.beginPath();
        context.roundRect(x, y, barWidth, barH, [radius, radius, 0, 0]);
        context.fill();
      } else {
        context.fillRect(x, y, barWidth, barH);
      }
    }

    context.globalAlpha = 1;
  }


  function drawCrimsonDuskSide(options) {
    const {
      context,
      width,
      height,
      time,
      smoothedLevel,
      settings,
      performanceMode = 'balanced'
    } = options;

    const glowMultiplier = getGlowMultiplier(settings.glowStrength);
    const perfMultiplier = getPerformanceMultiplier(performanceMode);
    const barHeight      = settings.barThickness === "thin"  ? 2
                         : settings.barThickness === "thick" ? 5
                         : settings.barThickness === "custom" && typeof settings.customThickness === "number" ? settings.customThickness
                         : 3.5;
    const gap            = settings.barCount === "dense"  ? 4
                         : settings.barCount === "sparse" ? 12
                         : 7;
    const step           = barHeight + gap;
    const edgeOverscan   = 8;
    const usableH        = height + edgeOverscan * 2;
    const count          = Math.max(10, Math.ceil(usableH / step) + 1);
    const maxBarLength   = 8 + smoothedLevel * 46;
    const glowBlur       = (4 + smoothedLevel * 10) * glowMultiplier * perfMultiplier;
    const sideInset      = 3;

    // Heat shimmer — subtle horizontal offset on strong beats (disabled for reduced motion)
    const shimmer = (!options.reducedMotion && smoothedLevel > 0.6)
      ? Math.sin(time * 18) * smoothedLevel * 2.5
      : 0;

    context.globalAlpha = 1;
    context.shadowBlur  = 0;

    for (let i = 0; i < count; i++) {
      const normalizedY    = count <= 1 ? 0.5 : i / (count - 1);
      const distCenter     = Math.abs(normalizedY - 0.5) / 0.5;
      const centerEnvelope = Math.pow(1 - distCenter, 1.5);  // tall center, fade toward top/bottom

      const motion     = Math.sin(time * 2.8 + normalizedY * 9.2) * 0.45 + 0.55;
      const barLength  = Math.max(1.5, maxBarLength * motion * (0.3 + centerEnvelope * 0.85));
      const opacity    = clamp01(0.38 + smoothedLevel * 0.28 + centerEnvelope * 0.2);
      const color      = resolveEmberColor(normalizedY, time, opacity);

      const y       = -edgeOverscan + i * step;
      const leftX   = sideInset + shimmer;
      const rightX  = width - sideInset - barLength - shimmer;

      context.fillStyle = color;
      applyOptimizedShadow(context, color, glowBlur * (0.35 + centerEnvelope * 0.6), performanceMode);

      const radius = Math.min(barHeight * 0.5, 3);

      const suppressed = settings.suppressedEdges || {};

      if (typeof context.roundRect === "function") {
        if (!suppressed.left) {
          context.beginPath();
          context.roundRect(leftX,  y, barLength, barHeight, radius);
          context.fill();
        }
        if (!suppressed.right) {
          context.beginPath();
          context.roundRect(rightX, y, barLength, barHeight, radius);
          context.fill();
        }
      } else {
        if (!suppressed.left) context.fillRect(leftX,  y, barLength, barHeight);
        if (!suppressed.right) context.fillRect(rightX, y, barLength, barHeight);
      }
    }
  }

  // ─── Edge glow vignette ─────────────────────────────────────────────────────
  // Soft crimson/amber glow along all screen edges — atmospheric, ambient.
  // Always rendered regardless of barMode, gives Crimson Dusk its warmth.

  // The four edge gradients only depend on the canvas size. Their audio-driven
  // intensity is applied through globalAlpha (stop alpha scales linearly and the
  // transparent stop's RGB is unchanged), so they are rebuilt only on resize.
  let edgeGlowGradients = null;
  let edgeGlowKey = "";

  function getEdgeGlowGradients(context, width, height) {
    const key = `${width}:${height}`;
    if (edgeGlowGradients && edgeGlowKey === key) {
      return edgeGlowGradients;
    }

    const bottom = context.createLinearGradient(0, height - 60, 0, height);
    bottom.addColorStop(0, "rgba(0,0,0,0)");
    bottom.addColorStop(1, "rgba(192,57,43,1)");

    const left = context.createLinearGradient(0, 0, 55, 0);
    left.addColorStop(0, "rgba(192,57,43,1)");
    left.addColorStop(1, "rgba(0,0,0,0)");

    const right = context.createLinearGradient(width - 55, 0, width, 0);
    right.addColorStop(0, "rgba(0,0,0,0)");
    right.addColorStop(1, "rgba(192,57,43,1)");

    const top = context.createLinearGradient(0, 0, 0, 35);
    top.addColorStop(0, "rgba(160,40,8,1)");
    top.addColorStop(1, "rgba(0,0,0,0)");

    edgeGlowGradients = { bottom, left, right, top };
    edgeGlowKey = key;
    return edgeGlowGradients;
  }

  function drawCrimsonEdgeGlow(context, width, height, smoothedLevel, glowMultiplier, suppressed = {}) {
    const intensity = (0.06 + smoothedLevel * 0.08) * glowMultiplier;
    const gradients = getEdgeGlowGradients(context, width, height);

    // Bottom
    if (!suppressed.bottom) {
      context.globalAlpha = Math.min(1, intensity * 2.2);
      context.fillStyle = gradients.bottom;
      context.fillRect(0, height - 60, width, 60);
    }

    // Left
    if (!suppressed.left) {
      context.globalAlpha = Math.min(1, intensity * 1.6);
      context.fillStyle = gradients.left;
      context.fillRect(0, 0, 55, height);
    }

    // Right
    if (!suppressed.right) {
      context.globalAlpha = Math.min(1, intensity * 1.6);
      context.fillStyle = gradients.right;
      context.fillRect(width - 55, 0, 55, height);
    }

    // Top (subtle)
    if (!suppressed.top) {
      context.globalAlpha = Math.min(1, intensity * 0.9);
      context.fillStyle = gradients.top;
      context.fillRect(0, 0, width, 35);
    }

    context.globalAlpha = 1;
  }

  // ─── Main draw entry ────────────────────────────────────────────────────────


  // --- Film Grain Overlay (optional) ---
  // Subtle noise texture over the visualizer area for a vintage film feel.
  // Only renders when settings.filmGrain === "on".

  // Grain is a 256x256 noise tile repeated with a pattern instead of a
  // full-screen ImageData rebuilt every few frames (~2M pixels at 1080p).
  const GRAIN_TILE_SIZE = 256;
  let _grainCanvas = null;
  let _grainCtx = null;
  let _grainImage = null;
  let _grainPattern = null;

  function buildGrainTexture(context) {
    if (!_grainCanvas) {
      _grainCanvas = document.createElement("canvas");
      _grainCanvas.width = GRAIN_TILE_SIZE;
      _grainCanvas.height = GRAIN_TILE_SIZE;
      _grainCtx = _grainCanvas.getContext("2d");
      _grainImage = _grainCtx.createImageData(GRAIN_TILE_SIZE, GRAIN_TILE_SIZE);
    }
    const data = _grainImage.data;
    for (let i = 0; i < data.length; i += 4) {
      const v = Math.floor(Math.random() * 255);
      data[i] = v;
      data[i + 1] = v;
      data[i + 2] = v;
      data[i + 3] = 14;
    }
    _grainCtx.putImageData(_grainImage, 0, 0);
    // Patterns snapshot their source, so rebuild it after new noise.
    _grainPattern = context.createPattern(_grainCanvas, "repeat");
  }

  function drawCrimsonFilmGrain(context, width, height, reducedMotion, delta = 1 / 60) {
    if (typeof context.createPattern !== "function") {
      return;
    }
    if (!_grainPattern || (delta > 0 && !reducedMotion && Math.random() < 0.3)) {
      buildGrainTexture(context);
    }
    if (!_grainPattern) {
      return;
    }
    context.save();
    context.globalAlpha = 0.05;
    context.globalCompositeOperation = "overlay";
    context.fillStyle = _grainPattern;
    context.fillRect(0, 0, width, height);
    context.restore();
  }

  // matchMedia is queried once and kept current with a change listener.
  let _reducedMotion = false;
  if (typeof window.matchMedia === "function") {
    const reducedMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    _reducedMotion = Boolean(reducedMotionQuery && reducedMotionQuery.matches);
    const onReducedMotionChange = (event) => {
      _reducedMotion = Boolean(event.matches);
    };
    if (reducedMotionQuery && typeof reducedMotionQuery.addEventListener === "function") {
      reducedMotionQuery.addEventListener("change", onReducedMotionChange);
    } else if (reducedMotionQuery && typeof reducedMotionQuery.addListener === "function") {
      reducedMotionQuery.addListener(onReducedMotionChange);
    }
  }

  function prefersReducedMotion() {
    return _reducedMotion;
  }

  function drawCrimsonDusk(options) {
    const {
      context,
      width,
      height,
      time,
      settings = {},
      smoothedLevel,
    } = options;

    const reducedMotion = prefersReducedMotion();
    const delta = getCrimsonDelta(time);
    const drawOptions = {
      ...options,
      settings,
      reducedMotion,
      delta
    };

    const glowMultiplier = getGlowMultiplier(settings.glowStrength);
    const suppressed = settings.suppressedEdges || {};

    context.save();
    try {
      // Always: ambient edge glow
      drawCrimsonEdgeGlow(context, width, height, smoothedLevel, glowMultiplier, suppressed);

      // Always: drifting ember particles
      drawCrimsonEmberParticles(drawOptions);

      // Bar mode: bottom (default) or side
      const barMode = settings.barMode || "bottom";

      if (barMode === "bottom") {
        if (!suppressed.bottom) drawCrimsonDuskBottomFull(drawOptions);
      } else if (barMode === "bottomCompact") {
        if (!suppressed.bottom) drawCrimsonDuskBottom(drawOptions);
      } else if (barMode === "side") {
        drawCrimsonDuskSide(drawOptions);
      } else if (barMode === "both") {
        if (!suppressed.bottom) drawCrimsonDuskBottomFull(drawOptions);
        drawCrimsonDuskSide(drawOptions);
      }

      // Optional: film grain overlay
      if (settings.filmGrain === "on") {
        drawCrimsonFilmGrain(context, width, height, reducedMotion, delta);
      }
    } finally {
      context.shadowBlur = 0;
      context.shadowColor = "transparent";
      context.globalAlpha = 1;
      context.restore();
    }
  }

  // ─── Export ─────────────────────────────────────────────────────────────────

  window.ParalineCrimsonDusk = {
    getCrimsonInputMultiplier,
    drawCrimsonDusk
  };
})();
