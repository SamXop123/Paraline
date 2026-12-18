(() => {
  const {
    clamp01,
    getGlowMultiplier,
    hexToRgb,
    applyOptimizedShadow,
    getOptimizedBlur,
    getPerformanceMultiplier
  } = window.ParalineShared;

  const PARTICLE_COLORS = [
    [42, 84, 220],
    [24, 44, 150],
    [226, 34, 76],
    [255, 64, 104],
    [100, 112, 255]
  ];

  let particles = [];
  let particleKey = "";
  let lastTime = 0;
  let lastLevel = 0.24;
  let lastSwitchAt = -10;
  let globalDirection = 1;
  let beatPulse = 0;
  let runningAverage = 0.15; // Running average level for dynamic beat detection threshold
  let frozenEnergy = 0.24;
  const HEX_COLOR_PATTERN = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

  function normalizeHexColor(color) {
    if (typeof color !== "string" || !HEX_COLOR_PATTERN.test(color)) {
      return null;
    }

    if (color.length === 4) {
      return `#${color.slice(1).split("").map((channel) => channel + channel).join("")}`;
    }

    return color;
  }

  function toRgbColor(color, fallback) {
    const normalized = normalizeHexColor(color);

    if (!normalized) {
      return fallback;
    }

    try {
      return hexToRgb(normalized);
    } catch (_error) {
      return fallback;
    }
  }

  function getDotParticlesAudioMultiplier(settings = {}) {
    let base = 3.1;
    if (settings.motionStyle === "calm") base = 2.4;
    if (settings.motionStyle === "energetic") base = 4;

    if (settings.motionStyle === "custom" && typeof settings.customSensitivity === "number") {
      return base * (settings.customSensitivity / 30);
    }
    return base;
  }

  function getDensityCount(settings, width, height) {
    const perimeter = Math.max(1, 2 * (width + height));

    if (settings.density === "custom" && typeof settings.customGap === "number") {
      const factor = settings.customGap * 2;
      return Math.min(300, Math.max(20, Math.round(perimeter / factor)));
    }

    if (settings.density === "low") {
      return Math.min(130, Math.max(56, Math.round(perimeter / 58)));
    }

    if (settings.density === "high") {
      return Math.min(220, Math.max(110, Math.round(perimeter / 30)));
    }

    return Math.min(170, Math.max(82, Math.round(perimeter / 42)));
  }

  function getMotionProfile(settings = {}) {
    if (settings.motionStyle === "custom" && typeof settings.customSpeed === "number") {
      const scale = settings.customSpeed / 30;
      return {
        baseSpeed: 30 * scale,
        audioBoost: 120 * scale,
        jitter: 2.5 * scale
      };
    }

    if (settings.motionStyle === "calm") {
      return {
        baseSpeed: 18,
        audioBoost: 70,
        jitter: 1.6
      };
    }

    if (settings.motionStyle === "energetic") {
      return {
        baseSpeed: 46,
        audioBoost: 190,
        jitter: 3.8
      };
    }

    return {
      baseSpeed: 30,
      audioBoost: 120,
      jitter: 2.5
    };
  }

  function seededRandom(seed) {
    const value = Math.sin(seed * 12.9898) * 43758.5453;
    return value - Math.floor(value);
  }

  function createParticle(index, count, perimeter) {
    const spacing = perimeter / Math.max(1, count);
    const offsetSeed = seededRandom(index + 1.7);

    return {
      distance: index * spacing + (offsetSeed - 0.5) * spacing * 0.34,
      speedSeed: 0.72 + seededRandom(index + 8.1) * 0.56,
      sizeSeed: seededRandom(index + 12.4),
      phase: seededRandom(index + 18.7) * Math.PI * 2,
      jitterSpeed: 1.8 + seededRandom(index + 25.3) * 2.6,
      counterFlow: seededRandom(index + 31.9) > 0.88,
      colorIndex: index % PARTICLE_COLORS.length,
      direction: 1
    };
  }

  function ensureParticles(width, height, settings) {
    const count = getDensityCount(settings, width, height);
    const nextKey = `${Math.round(width)}:${Math.round(height)}:${settings.density}:${count}`;

    if (particleKey === nextKey) {
      return;
    }

    const perimeter = Math.max(1, 2 * (width + height));
    particles = Array.from({ length: count }, (_item, index) => createParticle(index, count, perimeter));
    particleKey = nextKey;
  }

  function getPerimeterPoint(distance, width, height) {
    const edgeOffset = 2.5;
    const perimeter = Math.max(1, 2 * (width + height));
    let wrappedDistance = distance % perimeter;

    if (wrappedDistance < 0) {
      wrappedDistance += perimeter;
    }

    if (wrappedDistance <= width) {
      return {
        x: wrappedDistance,
        y: edgeOffset,
        normalX: 0,
        normalY: 1
      };
    }

    if (wrappedDistance <= width + height) {
      return {
        x: width - edgeOffset,
        y: wrappedDistance - width,
        normalX: -1,
        normalY: 0
      };
    }

    if (wrappedDistance <= width * 2 + height) {
      return {
        x: width - (wrappedDistance - width - height),
        y: height - edgeOffset,
        normalX: 0,
        normalY: -1
      };
    }

    return {
      x: edgeOffset,
      y: height - (wrappedDistance - width * 2 - height),
      normalX: 1,
      normalY: 0
    };
  }

  function updateDirectionController(settings, time, smoothedLevel) {
    // Update the running average dynamically (Exponential Moving Average)
    runningAverage += (smoothedLevel - runningAverage) * 0.02;
    runningAverage = Math.max(0.04, Math.min(0.6, runningAverage));

    const isBeatReactive = settings.directionBehavior === "beatReactive";

    // Custom beat sensitivity: default 50 (1x multiplier). Range 1..100 maps to 0.1x .. 2.5x
    // Higher sensitivity means lower required threshold (triggers reversal on lighter beats).
    const beatSens = (isBeatReactive && typeof settings.customBeatSensitivity === "number")
      ? settings.customBeatSensitivity
      : 50;
    const sensFactor = Math.max(0.1, beatSens / 50);

    // Dynamic thresholds adapting to running average and custom beat sensitivity
    const dynamicThreshold = Math.max(0.02, (runningAverage * 1.3) / sensFactor);
    const riseThreshold = Math.max(0.001, (runningAverage * 0.08) / sensFactor);

    const levelRise = smoothedLevel - lastLevel;
    const strongBeat = smoothedLevel > dynamicThreshold && levelRise > riseThreshold;

    // Custom switch cooldown: default 50 (1.6s). Range 1..100 maps to 3.0s down to 0.2s
    const cooldownSetting = (isBeatReactive && typeof settings.customSwitchCooldown === "number")
      ? settings.customSwitchCooldown
      : 50;
    const minCooldown = Math.max(0.2, 3.0 - (cooldownSetting / 100) * 2.8);
    const canSwitch = time - lastSwitchAt > minCooldown;

    if (strongBeat) {
      beatPulse = 1;
    }

    if (settings.directionBehavior === "mostlyClockwise") {
      globalDirection = 1;
    } else if (settings.directionBehavior === "mostlyAnticlockwise") {
      globalDirection = -1;
    } else if (strongBeat && canSwitch) {
      globalDirection *= -1;
      lastSwitchAt = time;
    }

    lastLevel = smoothedLevel;
  }

  function getParticleDirection(particle, settings) {
    if (settings.directionBehavior === "mostlyClockwise") {
      return particle.counterFlow ? -1 : 1;
    }

    if (settings.directionBehavior === "mostlyAnticlockwise") {
      return particle.counterFlow ? 1 : -1;
    }

    return particle.counterFlow ? -globalDirection : globalDirection;
  }

  function getParticleColors(settings = {}) {
    if (Array.isArray(settings.customColors) && settings.customColors.length) {
      const colors = settings.customColors
        .filter((color) => typeof color === "string")
        .filter((color) => HEX_COLOR_PATTERN.test(color))
        .map((color, index) => toRgbColor(color, PARTICLE_COLORS[index % PARTICLE_COLORS.length]));

      if (colors.length) {
        return colors;
      }
    }

    return PARTICLE_COLORS;
  }

  // --- Glow sprite cache ---
  // A dot's shadowBlur glow is pre-rendered once per (color, radius, blur) into a
  // small offscreen canvas using the same native shadow, then stamped with
  // drawImage. Native shadows have alpha = fill alpha x shadowColor alpha, so the
  // sprite (both alphas 1) is drawn at globalAlpha = opacity^2, and the crisp
  // core is filled on top exactly as before.
  const GLOW_SPRITE_LIMIT = 600;
  const GLOW_RADIUS_STEP = 0.25; // CSS px
  const GLOW_BLUR_STEP = 1;      // device px (shadowBlur ignores the transform)
  const glowSprites = new Map();

  function getGlowSprite(rgb, radius, blur, scale) {
    const radiusQ = Math.max(GLOW_RADIUS_STEP, Math.round(radius / GLOW_RADIUS_STEP) * GLOW_RADIUS_STEP);
    const blurQ = Math.max(GLOW_BLUR_STEP, Math.round(blur / GLOW_BLUR_STEP) * GLOW_BLUR_STEP);
    const key = `${rgb[0]},${rgb[1]},${rgb[2]}:${radiusQ}:${blurQ}:${scale}`;

    let sprite = glowSprites.get(key);
    if (sprite) {
      glowSprites.delete(key);
      glowSprites.set(key, sprite);
      return sprite;
    }

    const deviceRadius = radiusQ * scale;
    const extent = Math.ceil(deviceRadius + blurQ * 1.5 + 2);
    const size = extent * 2;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const spriteContext = canvas.getContext("2d");
    if (!spriteContext) {
      return null;
    }

    // Draw the disc off-canvas and offset its shadow back in, leaving only the glow.
    const offset = size * 2;
    spriteContext.shadowColor = `rgb(${rgb[0]}, ${rgb[1]}, ${rgb[2]})`;
    spriteContext.shadowBlur = blurQ;
    spriteContext.shadowOffsetX = offset;
    spriteContext.fillStyle = "#000";
    spriteContext.beginPath();
    spriteContext.arc(extent - offset, extent, deviceRadius, 0, Math.PI * 2);
    spriteContext.fill();

    sprite = { canvas, half: extent / scale, size: size / scale };
    glowSprites.set(key, sprite);
    if (glowSprites.size > GLOW_SPRITE_LIMIT) {
      glowSprites.delete(glowSprites.keys().next().value);
    }
    return sprite;
  }

  function canUseGlowSprites() {
    return typeof document !== "undefined" && typeof document.createElement === "function";
  }

  function getContextScale(context) {
    if (typeof context.getTransform !== "function") {
      return 1;
    }
    const scale = context.getTransform().a;
    return Number.isFinite(scale) && scale > 0 ? Math.round(scale * 100) / 100 : 1;
  }

  function drawSpriteDot(context, x, y, radius, color, opacity, blur, scale) {
    const [r, g, b] = color;
    const sprite = blur > 0 ? getGlowSprite(color, radius, blur, scale) : null;

    if (sprite) {
      context.globalAlpha = opacity * opacity;
      context.drawImage(sprite.canvas, x - sprite.half, y - sprite.half, sprite.size, sprite.size);
      context.globalAlpha = 1;
    }

    context.beginPath();
    context.arc(x, y, radius, 0, Math.PI * 2);
    context.fillStyle = `rgba(${r}, ${g}, ${b}, ${opacity})`;
    context.fill();
  }

  function drawDot(context, x, y, radius, color, opacity, glowBlur, performanceMode = 'balanced') {
    const [r, g, b] = color;
    const fillColor = `rgba(${r}, ${g}, ${b}, ${opacity})`;

    context.beginPath();
    context.arc(x, y, radius, 0, Math.PI * 2);
    context.fillStyle = fillColor;
    
    // Apply optimized shadow
    applyOptimizedShadow(context, fillColor, glowBlur, performanceMode);
    
    context.fill();
  }

  function drawDotParticles(options) {
    const {
      context,
      width,
      height,
      time,
      smoothedLevel,
      settings,
      performanceMode = 'balanced'
    } = options;

    ensureParticles(width, height, settings);

    let delta = 1 / 48;
    if (lastTime !== 0) {
      const rawDelta = time - lastTime;
      if (rawDelta === 0) {
        delta = 0;
      } else if (rawDelta < 0) {
        delta = 1 / 48;
      } else {
        delta = Math.min(0.05, Math.max(0.001, rawDelta));
      }
    }
    lastTime = time;

    if (delta > 0) {
      beatPulse *= Math.pow(0.14, delta);
      frozenEnergy = clamp01(Number.isFinite(smoothedLevel) ? smoothedLevel : 0);
      updateDirectionController(settings, time, frozenEnergy);
    }

    const profile = getMotionProfile(settings);
    const glowScale = getGlowMultiplier(settings.glowStrength);
    const perimeter = Math.max(1, 2 * (width + height));
    const energy = frozenEnergy;
    const isBeatReactive = settings.directionBehavior === "beatReactive";
    const reverseStrength = (isBeatReactive && typeof settings.customReverseStrength === "number")
      ? settings.customReverseStrength
      : 50;
    const reverseKickMultiplier = Math.max(0.05, reverseStrength / 50);
    const speed = profile.baseSpeed + energy * profile.audioBoost + beatPulse * (36 * reverseKickMultiplier);
    const jitterAmount = profile.jitter * (0.46 + energy * 1.18 + beatPulse * 0.55);
    const baseOpacity = 0.42 + energy * 0.32 + beatPulse * 0.14;
    const glowBlur = (3.5 + energy * 6.5 + beatPulse * 3.5) * glowScale * getPerformanceMultiplier(performanceMode);
    const particleColors = getParticleColors(settings);

    context.save();
    try {
      context.globalAlpha = 1;
      context.shadowBlur = 0;
      context.shadowColor = "transparent";

      const useSprites = canUseGlowSprites();
      const spriteBlur = useSprites ? getOptimizedBlur(glowBlur, performanceMode) : 0;
      const spriteScale = useSprites ? getContextScale(context) : 1;

      const suppressed = settings.suppressedEdges || {};
      const mirrorFactor = settings.isMirrored ? -1 : 1;

      for (const particle of particles) {
        particle.direction = getParticleDirection(particle, settings) * mirrorFactor;
        if (delta > 0) {
          particle.distance += delta * speed * particle.speedSeed * particle.direction;
        }

        particle.distance = ((particle.distance % perimeter) + perimeter) % perimeter;

        const point = getPerimeterPoint(particle.distance, width, height);
        if (
          (suppressed.top && point.normalY === 1) ||
          (suppressed.right && point.normalX === -1) ||
          (suppressed.bottom && point.normalY === -1) ||
          (suppressed.left && point.normalX === 1)
        ) {
          continue;
        }

        const jitter = (
          Math.sin(time * particle.jitterSpeed + particle.phase) * 0.72 +
          Math.sin(time * particle.jitterSpeed * 0.47 + particle.phase * 1.9) * 0.28
        ) * jitterAmount;
        const radius = 1.15 + particle.sizeSeed * 0.95 + energy * 0.45 + beatPulse * 0.3;
        const opacity = clamp01(baseOpacity * (0.82 + particle.sizeSeed * 0.28));
        const x = point.x + point.normalX * jitter;
        const y = point.y + point.normalY * jitter;

        const color = particleColors[particle.colorIndex % particleColors.length];
        if (useSprites) {
          drawSpriteDot(context, x, y, radius, color, opacity, spriteBlur, spriteScale);
        } else {
          drawDot(context, x, y, radius, color, opacity, glowBlur, performanceMode);
        }
      }

    } finally {
      context.shadowBlur = 0;
      context.shadowColor = "transparent";
      context.globalAlpha = 1;
      context.restore();
    }
  }

  window.ParalineDotParticles = {
    getDotParticlesAudioMultiplier,
    drawDotParticles
  };
})();
