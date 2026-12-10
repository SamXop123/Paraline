(() => {
  const { clamp01, hexToRgb } = window.ParalineShared;

  // --- Palettes -----------------------------------------------------------
  // `primary` / `echo` are [center, mid, edge] RGB stops. Pulses radiate from
  // the center, so each line's gradient is mirrored about the center point.
  const CYAN = [34, 211, 238];
  const PURPLE = [168, 85, 247];

  const RIPPLE_PALETTES = {
    blue: {
      primary: [CYAN, CYAN, CYAN],
      echo: [PURPLE, PURPLE, PURPLE],
      glow: [CYAN, PURPLE]
    },
    multicolor: {
      primary: [CYAN, [84, 144, 255], [255, 72, 168]],
      echo: [PURPLE, [214, 96, 255], [255, 110, 232]],
      glow: [CYAN, PURPLE],
      echoAlphaScale: 0.78
    },
    red: {
      primary: [[255, 56, 96], [255, 56, 96], [255, 56, 96]],
      echo: [[255, 140, 66], [255, 140, 66], [255, 140, 66]],
      glow: [[255, 56, 96], [255, 140, 66]]
    },
    white: {
      primary: [[245, 248, 255], [245, 248, 255], [245, 248, 255]],
      echo: [[150, 200, 255], [150, 200, 255], [150, 200, 255]],
      glow: [[245, 248, 255], [150, 200, 255]]
    }
  };

  // --- Glow passes --------------------------------------------------------
  // Absolute globalAlpha per pass (the color itself carries the profile alpha).
  // quality mirrors PulseLinesPreview.tsx exactly.
  const GLOW_PASSES = {
    quality: [
      { width: 7.5, alpha: 0.1, maxWidth: 60, halo: true },
      { width: 3.2, alpha: 0.3, maxWidth: 26, halo: true },
      { width: 1.0, alpha: 1.0 }
    ],
    balanced: [
      { width: 6.6, alpha: 0.1, maxWidth: 52, halo: true },
      { width: 3.0, alpha: 0.3, maxWidth: 24, halo: true },
      { width: 1.0, alpha: 1.0 }
    ],
    performance: [
      { width: 3.6, alpha: 0.24, maxWidth: 28, halo: true },
      { width: 1.0, alpha: 1.0 }
    ]
  };

  const SAMPLE_STEP = { quality: 4, balanced: 4, performance: 6 };

  // --- Motion -------------------------------------------------------------
  // Pulses are launched by detected beats and travel outward from the center.
  // Travel is measured in "half-span units" (1.0 = center to edge), so a pulse
  // takes the same time to reach the edge on any resolution or orientation.
  // Sweep time = 1 / rate seconds, where the rate grows with beat strength:
  // calm 2.5 s (soft beat) -> 1.67 s (heaviest), balanced 2.0 -> 1.33 s,
  // energetic 1.6 -> 1.2 s.
  const SPEED_PROFILES = {
    calm: { base: 0.4, audioBoost: 0.2 },
    balanced: { base: 0.5, audioBoost: 0.25 },
    energetic: { base: 0.62, audioBoost: 0.21 }
  };

  const DEFAULT_FRAME_DELTA = 1 / 60;
  const MAX_FRAME_DELTA = 0.05;
  const MIN_FRAME_DELTA = 0.001;
  // Linear level normalization (no sqrt), so loud passages stay louder than quiet ones.
  const MAX_AUDIO_LEVEL = 0.72;
  const ENERGY_ATTACK_RATE = 14;
  const ENERGY_RELEASE_RATE = 4.5;

  // Two tiers of reaction, so the main beats keep their drama:
  //
  // 1. Main beats (the full wave, glow flash, and line thump): the level jumps
  //    well above its rolling average and is rising fast.
  const AVERAGE_RATE = 1.4;          // rolling-average follow rate (1/s, ~0.7 s memory)
  const BEAT_THRESHOLD_SCALE = 1.22; // level must exceed average x this ...
  const BEAT_THRESHOLD_OFFSET = 0.035; // ... plus this
  const BEAT_MIN_RISE_RATE = 0.9;    // level rise per second (ignores slow swells)
  const BEAT_COOLDOWN = 0.18;        // seconds between beats
  // A new pulse keeps absorbing the rising level briefly, so its strength
  // reflects the peak of the hit, not the first frame over the threshold.
  const PULSE_ATTACK_WINDOW = 0.12;
  const BEAT_GLOW_DECAY_RATE = 6;    // beat glow half-life ~0.12 s
  //
  // 2. Ripples (everything in between): smaller onsets that stand out from the
  //    music's own typical variation. They launch faint, low ripples with no
  //    flash, so the line stays alive without competing with the main beats.
  const DEVIATION_RATE = 1.0;        // typical |level - average| follow rate (1/s)
  const RIPPLE_FLOOR = 0.022;        // minimum onset (normalized level)
  // The onset must exceed this many typical deviations. It relaxes from FRESH to
  // RELAXED as time passes without any beat or ripple.
  const RIPPLE_DEV_SCALE_FRESH = 1.3;
  const RIPPLE_DEV_SCALE_RELAXED = 0.7;
  const RIPPLE_RELAX_START = 0.5;    // seconds
  const RIPPLE_RELAX_END = 2.0;
  const RIPPLE_MIN_RISE_RATE = 0.5;  // level rise per second
  // Ripple height as a fraction of the base wave: 12% to 30%, versus 25% to
  // 150% for main beats.
  const RIPPLE_GAIN_MIN = 0.12;
  const RIPPLE_GAIN_MAX = 0.3;

  // Fixed pools of in-flight waves (no per-frame allocation). Ripples never
  // take a main beat's slot.
  const MAX_PULSES = 5;
  const MAX_RIPPLES = 6;
  // A pulse is retired once its crest and trailing bounce are this many front
  // widths past the edge (the envelope is below ~1% there).
  const EXIT_FRONT_WIDTHS = 3;

  // Between beats the line keeps a shimmer (fraction of beat amplitude) that
  // grows with loudness and with how busy the music is, and travels outward
  // faster as the music gets louder.
  const IDLE_GAIN_MIN = 0.08;
  const IDLE_GAIN_MAX = 0.15;
  const TEXTURE_GAIN = 0.45;         // extra gain at full texture (deviation x 8)
  const IDLE_GAIN_CAP = 0.22;
  const SHIMMER_SPEED = 1.8;         // rad/s at silence
  const SHIMMER_SPEED_BOOST = 4.5;   // extra rad/s at full level

  // Preview reference: ~200 px from center to edge.
  const PREVIEW_HALF_SPAN = 200;
  const BASELINE_STROKE = "rgba(255, 255, 255, 0.05)";

  let lastTime = null;
  let simTime = 0;
  let localAudioLevel = 0;
  let runningAverage = null;
  let deviation = 0;
  let lastLevel = 0;
  let lastBeatAt = -Infinity;
  let lastRippleAt = -Infinity;
  let beatGlow = 0;
  let lastSpawnRate = 0;
  let shimmerPhase = 0;

  function createWave() {
    return { active: false, travel: 0, strength: 0, rate: 0, age: 0 };
  }

  const pulses = Array.from({ length: MAX_PULSES }, createWave);
  const ripples = Array.from({ length: MAX_RIPPLES }, createWave);

  // Per-frame wave parameters for the sampler (preview units / px).
  const MAX_WAVES = MAX_PULSES + MAX_RIPPLES;
  const pulseFront = new Float64Array(MAX_WAVES);
  const pulseWidth = new Float64Array(MAX_WAVES);
  const pulseAmp = new Float64Array(MAX_WAVES);

  let paletteCacheKey = null;
  let paletteCacheValue = null;

  let pointBuffer = new Float32Array(1024);

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function smoothstep(edge0, edge1, value) {
    const t = clamp01((value - edge0) / (edge1 - edge0));
    return t * t * (3 - 2 * t);
  }

  function getFlatRipplesAudioMultiplier(settings = {}) {
    let base = 2.3;
    if (settings.speed === "energetic") base = 3.5;
    if (settings.speed === "balanced") base = 2.9;
    if (settings.speed === "custom" && typeof settings.customSpeed === "number") {
      base = 2.9 * (settings.customSpeed / 30);
    }

    if (settings.intensity === "custom" && typeof settings.customSensitivity === "number") {
      return base * (settings.customSensitivity / 30);
    }
    return base;
  }

  function normalizeLevel(value) {
    return clamp01((Number.isFinite(value) ? value : 0) / MAX_AUDIO_LEVEL);
  }

  // Values are in preview units (px at PREVIEW_HALF_SPAN) and scaled per display.
  function getRippleProfile(settings = {}) {
    let profile;
    if (settings.intensity === "custom" && Number.isFinite(settings.customSensitivity)) {
      const scale = clamp(settings.customSensitivity / 30, 0.3, 2.5);
      profile = {
        amplitude: 16 * scale,
        trailGap: 20,
        lineWidth: 2,
        frontWidth: 50 * clamp(scale, 0.7, 1.4),
        alpha: clamp(0.8 * scale, 0.35, 1),
        speedFactor: 1
      };
    } else if (settings.intensity === "low") {
      profile = { amplitude: 11, trailGap: 22, lineWidth: 1.7, frontWidth: 44, alpha: 0.72, speedFactor: 0.92 };
    } else if (settings.intensity === "high") {
      profile = { amplitude: 22, trailGap: 18, lineWidth: 2.3, frontWidth: 58, alpha: 0.9, speedFactor: 1.08 };
    } else {
      profile = { amplitude: 16, trailGap: 20, lineWidth: 2, frontWidth: 50, alpha: 0.8, speedFactor: 1 };
    }

    // A numeric customThickness overrides the core line width (px), as before.
    if (Number.isFinite(settings.customThickness)) {
      profile.lineWidth = clamp(settings.customThickness, 1, 20);
    }

    return profile;
  }

  function getSpeedProfile(settings = {}) {
    if (settings.speed === "custom" && Number.isFinite(settings.customSpeed)) {
      // customSpeed 30 == balanced. Clamped so the sweep stays between ~4 s and ~1 s.
      const scale = clamp(settings.customSpeed / 30, 0.5, 1.5);
      return {
        base: SPEED_PROFILES.balanced.base * scale,
        audioBoost: SPEED_PROFILES.balanced.audioBoost * scale
      };
    }
    return SPEED_PROFILES[settings.speed] || SPEED_PROFILES.calm;
  }

  // Seconds for a pulse to travel from the center to the edge, for a beat of
  // normalized strength `level` (0 = softest, 1 = heaviest).
  function getPulseSweepSeconds(settings = {}, level = 0) {
    const speed = getSpeedProfile(settings);
    const profile = getRippleProfile(settings);
    return 1 / ((speed.base + clamp01(level) * speed.audioBoost) * profile.speedFactor);
  }

  // --- Colors -------------------------------------------------------------

  function getCustomPalette(customColors) {
    if (!Array.isArray(customColors)) {
      return null;
    }

    const key = JSON.stringify(customColors);
    if (key === paletteCacheKey) {
      return paletteCacheValue;
    }

    const colors = [];
    for (const value of customColors) {
      const rgb = hexToRgb(value);
      if (rgb) {
        colors.push(rgb);
      }
    }

    let palette = null;
    if (colors.length > 0) {
      const primary = colors[0];
      const echo = colors[1] || colors[0];
      const edge = colors[2] || primary;
      palette = {
        primary: [primary, mixRgb(primary, edge, 0.5), edge],
        echo: [echo, echo, echo],
        glow: [primary, echo]
      };
    }

    paletteCacheKey = key;
    paletteCacheValue = palette;
    return palette;
  }

  function getRipplePalette(settings) {
    if (settings.colorStyle === "custom") {
      return getCustomPalette(settings.customColors) || RIPPLE_PALETTES.blue;
    }
    return RIPPLE_PALETTES[settings.colorStyle] || RIPPLE_PALETTES.blue;
  }

  function mixRgb(a, b, t) {
    return [
      Math.round(a[0] + (b[0] - a[0]) * t),
      Math.round(a[1] + (b[1] - a[1]) * t),
      Math.round(a[2] + (b[2] - a[2]) * t)
    ];
  }

  function rgba(rgb, alpha) {
    return `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${alpha})`;
  }

  function isSolid(stops) {
    const [a, b, c] = stops;
    return a[0] === b[0] && a[1] === b[1] && a[2] === b[2] &&
      a[0] === c[0] && a[1] === c[1] && a[2] === c[2];
  }

  // Mirrored edge -> center -> edge gradient along the line.
  function buildLineStyle(context, stops, alpha, x1, y1, x2, y2) {
    if (isSolid(stops)) {
      return rgba(stops[0], alpha);
    }
    const [center, mid, edge] = stops;
    const gradient = context.createLinearGradient(x1, y1, x2, y2);
    gradient.addColorStop(0, rgba(edge, alpha));
    gradient.addColorStop(0.25, rgba(mid, alpha));
    gradient.addColorStop(0.5, rgba(center, alpha));
    gradient.addColorStop(0.75, rgba(mid, alpha));
    gradient.addColorStop(1, rgba(edge, alpha));
    return gradient;
  }

  // --- Motion state -------------------------------------------------------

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
        delta = 0; // paused or redrawn without the clock advancing
      } else if (raw < 0) {
        delta = DEFAULT_FRAME_DELTA; // clock reset: resync, keep current position
      } else {
        delta = Math.min(MAX_FRAME_DELTA, Math.max(MIN_FRAME_DELTA, raw));
      }
    }
    lastTime = time;
    return delta;
  }

  function getPulseRate(speedProfile, profile, strength) {
    return (speedProfile.base + clamp01(strength) * speedProfile.audioBoost) * profile.speedFactor;
  }

  // Main beat strength 0..1: how far the level jumps above the rolling average
  // (relative to that average), plus a share of the absolute level so a loud
  // drop hits harder than the same jump in a quiet verse.
  function getBeatStrength(level, average) {
    const excess = Math.max(0, level - average);
    const relative = clamp01(excess / (0.25 + average * 0.75));
    return clamp01(relative * 0.7 + level * 0.3);
  }

  function getBeatGlow(strength) {
    return 0.35 + 0.65 * strength;
  }

  // Ripple strength 0..1: the onset relative to the music's own variation.
  function getRippleStrength(onset, typicalDeviation) {
    return clamp01(onset / (0.06 + typicalDeviation * 3));
  }

  // Onset needed for a ripple right now: a multiple of the typical deviation
  // that relaxes the longer the line has gone without any beat or ripple.
  function getRippleThreshold(typicalDeviation, sinceLastReaction) {
    const relax = clamp01((sinceLastReaction - RIPPLE_RELAX_START) / (RIPPLE_RELAX_END - RIPPLE_RELAX_START));
    const scale = RIPPLE_DEV_SCALE_FRESH + (RIPPLE_DEV_SCALE_RELAXED - RIPPLE_DEV_SCALE_FRESH) * relax;
    return Math.max(RIPPLE_FLOOR, typicalDeviation * scale);
  }

  // Takes a free slot, or recycles the wave closest to leaving the screen.
  function takeSlot(pool) {
    for (const wave of pool) {
      if (!wave.active) return wave;
    }
    let slot = pool[0];
    for (const wave of pool) {
      if (wave.travel > slot.travel) slot = wave;
    }
    return slot;
  }

  function launchWave(pool, strength, rate) {
    const slot = takeSlot(pool);
    slot.active = true;
    slot.travel = 0;
    slot.strength = strength;
    slot.rate = rate;
    slot.age = 0;
  }

  function spawnPulse(strength, rate) {
    launchWave(pulses, strength, rate);
    lastSpawnRate = rate;
  }

  function retireNewest(pool) {
    let newest = null;
    for (const wave of pool) {
      if (wave.active && (!newest || wave.age < newest.age)) newest = wave;
    }
    if (newest) newest.active = false;
  }

  function getNewestPulse() {
    let newest = null;
    for (const pulse of pulses) {
      if (pulse.active && (!newest || pulse.age < newest.age)) newest = pulse;
    }
    return newest;
  }

  // Advances beat detection and the pulse pool. Does nothing while paused.
  function updateMotionState(time, rawLevel, speedProfile, profile, exitTravel) {
    const delta = getFrameDelta(time);
    if (delta <= 0) {
      return;
    }

    const level = normalizeLevel(rawLevel);
    simTime += delta;

    if (runningAverage === null) {
      // First frame: start from the current level so startup is not a "beat".
      runningAverage = level;
      lastLevel = level;
    }

    const energyRate = level > localAudioLevel ? ENERGY_ATTACK_RATE : ENERGY_RELEASE_RATE;
    localAudioLevel += (level - localAudioLevel) * (1 - Math.exp(-energyRate * delta));

    beatGlow *= Math.exp(-BEAT_GLOW_DECAY_RATE * delta);
    if (beatGlow < 1e-4) beatGlow = 0;

    // Waves only move outward; retire them once fully past the edge.
    for (const pool of [pulses, ripples]) {
      for (const wave of pool) {
        if (!wave.active) continue;
        wave.age += delta;
        wave.travel += delta * wave.rate;
        if (wave.travel > exitTravel) wave.active = false;
      }
    }

    const strength = getBeatStrength(level, runningAverage);

    // The newest pulse keeps growing while the hit is still rising.
    const newest = getNewestPulse();
    if (newest && newest.age < PULSE_ATTACK_WINDOW && strength > newest.strength) {
      newest.strength = strength;
      newest.rate = getPulseRate(speedProfile, profile, strength);
      beatGlow = Math.max(beatGlow, getBeatGlow(strength));
    }

    const onset = level - runningAverage;
    const riseRate = (level - lastLevel) / delta;
    const mainThreshold = runningAverage * BEAT_THRESHOLD_SCALE + BEAT_THRESHOLD_OFFSET;
    const sinceBeat = simTime - lastBeatAt;
    const sinceReaction = Math.min(sinceBeat, simTime - lastRippleAt);

    // Main beats have their own cooldown, so a ripple can never block one.
    if (sinceBeat >= BEAT_COOLDOWN && level > mainThreshold && riseRate > BEAT_MIN_RISE_RATE) {
      lastBeatAt = simTime;
      // A ripple launched by the first frames of this same hit is replaced by the main wave.
      if (simTime - lastRippleAt < PULSE_ATTACK_WINDOW) {
        retireNewest(ripples);
      }
      spawnPulse(strength, getPulseRate(speedProfile, profile, strength));
      beatGlow = Math.max(beatGlow, getBeatGlow(strength));
    } else if (
      sinceReaction >= BEAT_COOLDOWN &&
      onset > getRippleThreshold(deviation, sinceReaction) &&
      riseRate > RIPPLE_MIN_RISE_RATE
    ) {
      // Smaller hit: a faint ripple, no flash.
      lastRippleAt = simTime;
      launchWave(ripples, getRippleStrength(onset, deviation), getPulseRate(speedProfile, profile, 0));
    }

    // Shimmer travels outward faster when the music is louder.
    shimmerPhase = (shimmerPhase + delta * (SHIMMER_SPEED + SHIMMER_SPEED_BOOST * localAudioLevel)) % (Math.PI * 2000);

    runningAverage += (level - runningAverage) * (1 - Math.exp(-AVERAGE_RATE * delta));
    deviation += (Math.abs(level - runningAverage) - deviation) * (1 - Math.exp(-DEVIATION_RATE * delta));
    lastLevel = level;
  }

  // Fills the pulse parameter buffers for one wave layer; returns the count.
  // `lagPx` trails the layer behind each pulse (used by the echo line).
  function preparePulses(halfSpan, scale, baseAmplitude, frontWidth, lagPx, ampScale) {
    let count = 0;
    for (const pulse of pulses) {
      if (!pulse.active) continue;
      const frontPx = pulse.travel * halfSpan - lagPx;
      if (frontPx <= 0) continue;
      const front = frontPx / scale;
      // Heavier beats: taller and sharper (narrower) crests.
      const width = frontWidth * (1.15 - 0.3 * pulse.strength);
      const birth = smoothstep(0, width * 1.5, front);
      const spreadFade = 1 - 0.35 * Math.min(1, pulse.travel);
      pulseFront[count] = front;
      pulseWidth[count] = width;
      // Squared strength keeps soft hits modest and lets heavy drops tower over them.
      const strengthGain = 0.25 + 1.25 * pulse.strength * pulse.strength;
      pulseAmp[count] = baseAmplitude * ampScale * strengthGain * birth * spreadFade;
      count += 1;
    }
    for (const ripple of ripples) {
      if (!ripple.active) continue;
      const frontPx = ripple.travel * halfSpan - lagPx;
      if (frontPx <= 0) continue;
      const front = frontPx / scale;
      // Ripples: low and slightly narrower than a soft main beat.
      const width = frontWidth * 0.9;
      const birth = smoothstep(0, width * 1.5, front);
      const spreadFade = 1 - 0.5 * Math.min(1, ripple.travel);
      const rippleGain = RIPPLE_GAIN_MIN + (RIPPLE_GAIN_MAX - RIPPLE_GAIN_MIN) * ripple.strength;
      pulseFront[count] = front;
      pulseWidth[count] = width;
      pulseAmp[count] = baseAmplitude * ampScale * rippleGain * birth * spreadFade;
      count += 1;
    }
    return count;
  }

  // --- Geometry -----------------------------------------------------------

  // Desktop scale relative to the ~200 px preview span. sqrt keeps crests crisp
  // on wide screens instead of stretching them into long, flat swells.
  function getDisplayScale(halfSpan) {
    return clamp(Math.sqrt(Math.max(1, halfSpan) / PREVIEW_HALF_SPAN), 1, 2.4);
  }

  function ensurePointBuffer(count) {
    if (pointBuffer.length < count) {
      pointBuffer = new Float32Array(Math.ceil(count * 1.5));
    }
    return pointBuffer;
  }

  function gaussian(delta, width) {
    return Math.exp(-(delta * delta) / (2 * width * width));
  }

  // Samples the displacement along a line of `length` px: every in-flight pulse
  // (from the pulse buffers) plus a faint idle shimmer. Overlapping pulses are
  // softly limited with tanh. Returns the number of (position, displacement)
  // pairs written to pointBuffer.
  function sampleWave(length, wave, step) {
    const center = length * 0.5;
    const scale = wave.scale;
    const trailGap = wave.trailGap;
    const pulseCount = wave.pulseCount;
    const maxDisplacement = wave.maxDisplacement;
    const count = Math.floor(length / step) + 2;
    const buffer = ensurePointBuffer(count * 2);

    let written = 0;
    for (let index = 0; index < count; index++) {
      const position = Math.min(length, index * step);
      const distance = Math.abs(position - center) / scale;
      let displacement = 0;

      for (let k = 0; k < pulseCount; k++) {
        const front = pulseFront[k];
        const width = pulseWidth[k];
        const frontDelta = distance - front;
        const tailDelta = distance - Math.max(0, front - trailGap);
        if (Math.abs(frontDelta) > width * 4 && Math.abs(tailDelta) > width * 4.72) {
          continue; // envelope is effectively zero here
        }
        const envelope = clamp01(gaussian(frontDelta, width) + gaussian(tailDelta, width * 1.18) * 0.44);
        const mainWave = Math.sin(distance * 0.12 - front * 0.08);
        const supportWave = Math.sin(distance * 0.065 - front * 0.045) * 0.4;
        displacement += pulseAmp[k] * (mainWave + supportWave) * envelope;
      }

      displacement += wave.idleAmplitude * (
        Math.sin(distance * 0.06 - wave.shimmerPhase) * 0.6 +
        Math.sin((position / scale) * 0.024 + wave.time * 3.2) * 0.4
      );

      if (maxDisplacement > 0) {
        displacement = maxDisplacement * Math.tanh(displacement / maxDisplacement);
      }

      buffer[written * 2] = position;
      buffer[written * 2 + 1] = displacement;
      written += 1;
    }
    return written;
  }

  // Builds the sampled path for one edge. `axis` describes how a (position,
  // displacement) pair maps to canvas coordinates.
  function traceEdgePath(context, axis, count) {
    context.beginPath();
    for (let index = 0; index < count; index++) {
      const position = pointBuffer[index * 2];
      const displacement = pointBuffer[index * 2 + 1];
      const x = axis.vertical ? axis.base + axis.inward * displacement : position;
      const y = axis.vertical ? position : axis.base + axis.inward * displacement;
      if (index === 0) {
        context.moveTo(x, y);
      } else {
        context.lineTo(x, y);
      }
    }
  }

  // `haloBoost` brightens the halo passes on a beat (the core stays at its alpha).
  function strokeLayered(context, axis, count, style, lineWidth, passes, haloBoost) {
    context.strokeStyle = style;
    for (const pass of passes) {
      const passWidth = lineWidth * pass.width;
      context.lineWidth = pass.maxWidth ? Math.min(pass.maxWidth, passWidth) : passWidth;
      context.globalAlpha = pass.halo ? Math.min(0.6, pass.alpha * haloBoost) : pass.alpha;
      traceEdgePath(context, axis, count);
      context.stroke();
    }
  }

  function drawEdgeBacking(context, axis, length, palette, glowRadius, bandDepth, glowBoost) {
    const centerPos = length * 0.5;
    const cx = axis.vertical ? axis.base : centerPos;
    const cy = axis.vertical ? centerPos : axis.base;
    const gradient = context.createRadialGradient(cx, cy, 0, cx, cy, glowRadius);
    gradient.addColorStop(0, rgba(palette.glow[0], (0.08 * glowBoost).toFixed(4)));
    gradient.addColorStop(0.5, rgba(palette.glow[1], (0.03 * glowBoost).toFixed(4)));
    gradient.addColorStop(1, "rgba(0, 0, 0, 0)");

    // Band from the screen edge inward, spanning the full edge.
    const edgeCoord = axis.inward > 0 ? axis.base - axis.offset : axis.base + axis.offset;
    const bandStart = axis.inward > 0 ? edgeCoord : edgeCoord - bandDepth;
    context.globalAlpha = 1;
    context.fillStyle = gradient;
    context.beginPath();
    if (axis.vertical) {
      context.rect(bandStart, 0, bandDepth, length);
    } else {
      context.rect(0, bandStart, length, bandDepth);
    }
    context.fill();

    // 1px baseline track
    context.strokeStyle = BASELINE_STROKE;
    context.lineWidth = 1;
    context.beginPath();
    if (axis.vertical) {
      context.moveTo(axis.base, 0);
      context.lineTo(axis.base, length);
    } else {
      context.moveTo(0, axis.base);
      context.lineTo(length, axis.base);
    }
    context.stroke();
  }

  // --- Main draw ----------------------------------------------------------

  function drawFlatRipples(options) {
    const {
      context,
      width,
      height,
      time,
      smoothedLevel,
      settings = {},
      performanceMode = "balanced"
    } = options;

    if (!context || !(width > 0) || !(height > 0)) {
      return;
    }

    const isFlat = settings.mode === "flatRipples";
    const suppressed = settings.suppressedEdges || {};
    const length = isFlat ? width : height;
    const halfSpan = length * 0.5;

    const profile = getRippleProfile(settings);
    const speedProfile = getSpeedProfile(settings);
    const scale = getDisplayScale(halfSpan);
    // Widest possible crest (softest beat) plus its trailing bounce must clear the edge.
    const exitPx = profile.frontWidth * 1.15 * scale * EXIT_FRONT_WIDTHS + profile.trailGap * scale;
    const exitTravel = 1 + exitPx / halfSpan;

    // Motion advances even when every edge is suppressed so displays stay in step.
    updateMotionState(time, smoothedLevel, speedProfile, profile, exitTravel);

    const edges = [];
    if (isFlat) {
      if (!suppressed.bottom) edges.push("bottom");
    } else {
      if (!suppressed.left) edges.push("left");
      if (!suppressed.right) edges.push("right");
    }
    if (edges.length === 0) {
      return;
    }

    const passes = GLOW_PASSES[performanceMode] || GLOW_PASSES.balanced;
    const step = SAMPLE_STEP[performanceMode] || SAMPLE_STEP.balanced;
    const palette = getRipplePalette(settings);
    const level = localAudioLevel;

    // Beat amplitude: preview shape at desktop scale. A pulse launched by the
    // heaviest beat is 1.5x this; overlapping pulses are limited to maxDisplacement.
    const amplitudeScale = 0.5 + 0.5 * scale;
    const maxAmplitude = Math.min(width, height) * 0.06;
    const baseAmplitude = Math.min(maxAmplitude, profile.amplitude * amplitudeScale);
    const maxDisplacement = maxAmplitude * 1.4;
    // Between beats: louder and busier music keeps the line visibly alive.
    const texture = clamp01(deviation * 8);
    const idleGain = Math.min(
      IDLE_GAIN_CAP,
      IDLE_GAIN_MIN + (IDLE_GAIN_MAX - IDLE_GAIN_MIN) * level + TEXTURE_GAIN * texture
    );

    // Beat thump: the core line swells and the halos and backing glow flare.
    const lineWidth = profile.lineWidth * (1 + 0.55 * beatGlow);
    const haloBoost = 1 + 1.1 * beatGlow;
    const glowBoost = 0.55 + level * 0.35 + beatGlow * 1.6;
    const inset = Math.max(4, profile.lineWidth);

    const glowRadius = 120 * scale * 1.4;
    const bandDepth = clamp(baseAmplitude * 3, 48, 140);

    const primaryAlpha = Math.min(1, profile.alpha * 1.06).toFixed(3);
    const echoAlpha = Math.min(1, profile.alpha * (palette.echoAlphaScale || 0.65)).toFixed(3);

    const primaryWave = {
      scale,
      trailGap: profile.trailGap,
      pulseCount: 0,
      idleAmplitude: baseAmplitude * idleGain,
      shimmerPhase,
      maxDisplacement,
      time
    };
    const echoWave = {
      scale,
      trailGap: profile.trailGap,
      pulseCount: 0,
      idleAmplitude: baseAmplitude * idleGain * 0.7,
      shimmerPhase: shimmerPhase + 1.1,
      maxDisplacement,
      time: Number.isFinite(time) ? time - 0.12 : 0
    };
    const echoLag = profile.trailGap * 0.72 * scale;
    const echoLineWidth = Math.max(1, lineWidth * 0.72);

    context.save();
    context.shadowBlur = 0;
    context.shadowColor = "transparent";
    context.lineCap = "round";
    context.lineJoin = "round";

    for (const edge of edges) {
      const axis = edge === "bottom"
        ? { vertical: false, base: height - inset, inward: -1, offset: inset }
        : edge === "left"
          ? { vertical: true, base: inset, inward: 1, offset: inset }
          : { vertical: true, base: width - inset, inward: -1, offset: inset };

      const x1 = axis.vertical ? axis.base : 0;
      const y1 = axis.vertical ? 0 : axis.base;
      const x2 = axis.vertical ? axis.base : length;
      const y2 = axis.vertical ? length : axis.base;

      drawEdgeBacking(context, axis, length, palette, glowRadius, bandDepth, glowBoost);

      // Echo first so the primary sits on top.
      echoWave.pulseCount = preparePulses(halfSpan, scale, baseAmplitude, profile.frontWidth * 0.82, echoLag, 0.7);
      const echoCount = sampleWave(length, echoWave, step);
      strokeLayered(context, axis, echoCount, buildLineStyle(context, palette.echo, echoAlpha, x1, y1, x2, y2), echoLineWidth, passes, haloBoost);

      primaryWave.pulseCount = preparePulses(halfSpan, scale, baseAmplitude, profile.frontWidth, 0, 1);
      const primaryCount = sampleWave(length, primaryWave, step);
      strokeLayered(context, axis, primaryCount, buildLineStyle(context, palette.primary, primaryAlpha, x1, y1, x2, y2), lineWidth, passes, haloBoost);
    }

    context.globalAlpha = 1;
    context.shadowBlur = 0;
    context.restore();
  }

  // Read-only motion diagnostics (used by tests).
  // `travel` is the leading in-flight pulse (0 when none); `speed` is the rate of
  // the most recently launched pulse.
  function getMotionSnapshot() {
    const active = pulses.filter((pulse) => pulse.active);
    const activeRipples = ripples.filter((ripple) => ripple.active);
    return {
      activeRipples: activeRipples.length,
      ripples: activeRipples.map((ripple) => ({ travel: ripple.travel, strength: ripple.strength })),
      level: localAudioLevel,
      runningAverage: runningAverage === null ? 0 : runningAverage,
      deviation,
      beatGlow,
      activePulses: active.length,
      pulses: active.map((pulse) => ({ travel: pulse.travel, strength: pulse.strength, rate: pulse.rate })),
      travel: active.reduce((max, pulse) => Math.max(max, pulse.travel), 0),
      speed: lastSpawnRate
    };
  }

  window.ParalineFlatRipples = {
    getFlatRipplesAudioMultiplier,
    getPulseSweepSeconds,
    getMotionSnapshot,
    drawFlatRipples
  };
})();
