const fs = require("fs");
const path = require("path");

// Validates that a value is a CSS hex color string (#RRGGBB).
function isValidHex(val) {
  return typeof val === "string" && /^#[0-9a-fA-F]{6}$/.test(val);
}

// Returns input.customColors if it is an array of exactly 3 valid hex strings;
// otherwise returns the provided fallback. Used by all sanitize functions that
// expose a customColors field so corrupted settings cannot reach the renderer.
function sanitizeCustomColors(input, fallback) {
  if (Array.isArray(input) && input.length === 3 && input.every(isValidHex)) {
    return [...input];
  }
  return Array.isArray(fallback) ? [...fallback] : fallback;
}

const DEFAULT_SETTINGS = Object.freeze({
  onboardingSeen: false,
  launchOnStartup: false,
  alwaysOnTop: true,
  selectedTheme: "ambientWave",
  colorMode: "manual",
  customColors: Object.freeze(["#00f2fe", "#4facfe", "#8ee2ff"]),
  themeAutomation: Object.freeze({
    enabled: false,
    checkIntervalMinutes: 30, 
    mode: "dayNight",         
    dayTheme: "ambientWave", 
    nightTheme: "reactiveBorder",
    dayStartHour: 6,
    nightStartHour: 18
  }),
  shortcuts: Object.freeze({
    togglePause: "Ctrl+Alt+P",
    toggleHide: "Ctrl+Alt+H",
    cycleTheme: "Ctrl+Alt+T",
    toggleLyrics: "Ctrl+Alt+L"
  }),
  performanceMode: "balanced",
  fpsLimit: "default",
  ambientWave: Object.freeze({
    tone: "blue",
    sensitivity: "medium",
    edgeMode: "bottom",
    glowStrength: "medium",
    opacity: "medium",
    customColors: Object.freeze(["#00f2fe", "#4facfe", "#8ee2ff"]),
    customSensitivity: 30,
    customGlowStrength: 30,
    customOpacity: 60
  }),
  reactiveBorder: Object.freeze({
    colorStyle: "rainbow",
    intensity: "medium",
    borderThickness: "thin",
    glowStrength: "medium"
  }),
  flowBorder: Object.freeze({
    direction: "clockwise",
    speedMode: "balanced",
    segmentLength: "medium",
    borderThickness: "medium",
    glowStrength: "medium",
    colorStyle: "rainbow"
  }),
  sideBars: Object.freeze({
    colorStyle: "multicolor",
    barThickness: "thick",
    sensitivity: "medium",
    barDensity: "medium",
    customColors: Object.freeze(["#00f2fe", "#4facfe", "#8ee2ff"]),
    customThickness: 4,
    customGap: 7,
    customSensitivity: 30
  }),
  crimsonDusk: Object.freeze({
    barMode: "bottom",
    barThickness: "medium",
    barCount: "medium",
    glowStrength: "medium",
    sensitivity: "medium",
    filmGrain: "off",
    customThickness: 4,
    customGap: 7,
    customSensitivity: 30
  }),
  flatRipples: Object.freeze({
    mode: "sideRipples",
    intensity: "medium",
    colorStyle: "blue",
    speed: "calm"
  }),
  dotParticles: Object.freeze({
    density: "medium",
    motionStyle: "balanced",
    directionBehavior: "beatReactive",
    glowStrength: "medium",
    customBeatSensitivity: 50,
    customReverseStrength: 50,
    customSwitchCooldown: 50
  }),
  rippleFlow: Object.freeze({
    mode: "sideRipples",
    intensity: "medium",
    sensitivity: "medium",
    colorStyle: "blue"
  }),
  snowBubbleParticles: Object.freeze({
    fallArea: "middle",
    density: "medium",
    motionStyle: "balanced",
    glowStrength: "medium",
    particleSize: "medium"
  }),
  edgeCrystals: Object.freeze({
    flutterStyle: "balanced",
    density: "medium",
    glowStrength: "medium",
    colorStyle: "blue",
    edgeMode: "both"
  }),
  sideBraids: Object.freeze({
    braidDensity: "medium",
    motionStyle: "balanced",
    glowStrength: "medium",
    braidWidth: "medium",
    colorStyle: "cyanPink",
    flowDirection: "topDown",
    customColors: Object.freeze(["#00e5ff", "#ff2d7b", "#8ee2ff"]),
    customThickness: 4,
    customGap: 7,
    customSensitivity: 30,
    customSpeed: 30
  }),
  focusMode: Object.freeze({
    enabled: false,
    dimOpacity: 0.1,
    idleTimeout: 5,
    transitionDuration: 1.5
  }),
  dualTheme: Object.freeze({
    enabled: false,
    secondaryTheme: "none",
    opacity: 0.7
  }),
  desktopLyrics: Object.freeze({
    enabled: false,
    style: "kineticPop",
    fontStyle: "default",
    position: "center",
    colorMode: "matchTheme",
    customColor: "#ffffff",
    displayMode: "primary",
    fontScale: 1.0,
    opacity: 0.92,
    audioReactive: true,
    showTrackInfo: false,
    timingOffsetMs: 0,
    pauseHideSeconds: 12
  }),
  multiMonitor: Object.freeze({
    targetMode: "all",
    customDisplayIds: Object.freeze([]),
    mirrorMode: false,
    seamSuppression: false,
    splitTheme: false
  }),
  colorModulation: Object.freeze({
    enabled: false,
    mode: "amplitude",
    sensitivity: 1.3,
    transitionSpeed: 0.1
  }),
  auroraDrift: Object.freeze({
    // Standard settings
    auroraStyle: "cinematic",
    intensity: "balanced",
    height: "medium",
    glowStrength: "medium",
    motionSpeed: "balanced",
    colorPalette: "cyanViolet",
    audioReactivity: "balanced",
    softness: "smooth",
    layerDensity: "balanced",

    // Advanced Custom settings
    gradientStops: Object.freeze([
      { pos: 0.0, color: "#00e5ff" },
      { pos: 0.35, color: "#0077ff" },
      { pos: 0.7, color: "#7f00ff" },
      { pos: 1.0, color: "#ff007f" }
    ]),
    baseGlowRadius: 1.0,
    peakGlowRadius: 1.0,
    crestBrightness: 1.0,
    bloomStrength: 1.0,
    glowFalloff: 1.0,
    primaryFrequency: 1.0,
    secondaryFrequency: 1.0,
    turbulenceComplexity: 1.0,
    motionSmoothness: 1.0,
    driftSpeed: 1.0,
    bassInfluence: 1.0,
    midInfluence: 1.0,
    highShimmer: 1.0,
    audioSmoothing: 1.0,
    peakSensitivity: 1.0,
    ribbonHeight: 1.0,
    ribbonWidth: 1.0,
    edgeSoftness: 1.0,
    layerSeparation: 1.0,
    crestSharpness: 1.0,
    layerCount: 5,
    backgroundHaze: 1.0,
    foregroundHighlight: 1.0,
    parallaxDepth: 1.0,
    ambientOpacity: 1.0,
    colorSaturation: 1.0,
    atmosphericFade: 1.0,
    edgeFeathering: 1.0
  }),
  synthwaveHorizon: Object.freeze({
    colorStyle: "outrun",
    speed: "balanced",
    horizonHeight: "medium",
    sunPulse: "on",
    glowStrength: "medium",
    customThickness: 4,
    customGlowStrength: 30,
    customSpeed: 30,
    customColors: Object.freeze(["#ff007f", "#00f2fe", "#ffe600"])
  }),
  patronusMist: Object.freeze({
    colorStyle: "silver",
    edgeMode: "bottom",
    density: "medium",
    sensitivity: "medium",
    motionStyle: "balanced",
    glowStrength: "medium",
    customColors: Object.freeze(["#f8fbff", "#bae6fd", "#60a5fa"]),
    customGap: 7,
    customSensitivity: 30,
    customSpeed: 30,
    customGlowStrength: 30
  }),
  bloodlines: Object.freeze({
    colorStyle: "bloodline",
    edgeMode: "bottom",
    density: "medium",
    motionStyle: "balanced",
    sensitivity: "medium",
    glowStrength: "medium",
    customColors: Object.freeze(["#580c17", "#be123c", "#f59e0b"]),
    customGap: 7,
    customSensitivity: 30,
    customSpeed: 30,
    customGlowStrength: 30
  }),
  polaris: Object.freeze({
    colorStyle: "polar",
    intensity: "medium",
    density: "medium",
    motionStyle: "balanced",
    frostParticles: "subtle",
    customColors: Object.freeze(["#1e3a8a", "#38bdf8", "#e0f2fe"]),
    customGap: 7,
    customSensitivity: 30,
    customSpeed: 30
  }),
  frostbite: Object.freeze({
    colorStyle: "glacier",
    density: "medium",
    expansion: "balanced",
    reach: "medium",
    glowStrength: "medium",
    sensitivity: "medium",
    customColors: Object.freeze(["#4f8fc6", "#8fd0f5", "#eef9ff"]),
    customGap: 7,
    customSensitivity: 30,
    customGlowStrength: 30
  }),
  eventHorizon: Object.freeze({
    colorStyle: "gargantua",
    edgeMode: "bottom",
    horizonScale: "medium",
    sensitivity: "medium",
    motionStyle: "balanced",
    glowStrength: "medium",
    customColors: Object.freeze(["#fff7ed", "#f59e0b", "#ea580c"]),
    customSensitivity: 30,
    customSpeed: 30,
    customGlowStrength: 30
  }),
  liquidChrome: Object.freeze({
    colorStyle: "iridescent",
    edgeMode: "bottom",
    borderThickness: "medium",
    motionStyle: "balanced",
    sensitivity: "medium",
    glowStrength: "medium",
    bodyOpacity: "soft",
    customColors: Object.freeze(["#f8fafc", "#67e8f9", "#c084fc"]),
    customThickness: 4,
    customSensitivity: 30,
    customSpeed: 30,
    customGlowStrength: 30,
    customBodyOpacity: 30
  }),
  bioluminescence: Object.freeze({
    colorStyle: "abyssal",
    edgeMode: "bottom",
    density: "medium",
    motionStyle: "balanced",
    sensitivity: "medium",
    glowStrength: "medium",
    customColors: Object.freeze(["#ecfeff", "#2dd4bf", "#4f46e5"]),
    customGap: 7,
    customSensitivity: 30,
    customSpeed: 30,
    customGlowStrength: 30
  })
});

const VALID_MAIN_THEMES = new Set(["polaris", "frostbite", "eventHorizon", "ambientWave", "reactiveBorder", "flowBorder", "sideBars", "crimsonDusk", "flatRipples", "dotParticles", "rippleFlow", "snowBubbleParticles", "edgeCrystals", "sideBraids", "auroraDrift", "synthwaveHorizon", "patronusMist", "bloodlines", "liquidChrome", "bioluminescence"]);
const VALID_SECONDARY_THEMES = new Set(["none", "polaris", "frostbite", "eventHorizon", "ambientWave", "reactiveBorder", "flowBorder", "sideBars", "crimsonDusk", "flatRipples", "dotParticles", "rippleFlow", "snowBubbleParticles", "edgeCrystals", "sideBraids", "auroraDrift", "synthwaveHorizon", "patronusMist", "bloodlines", "liquidChrome", "bioluminescence"]);
const VALID_PATRONUS_COLOR_STYLES = new Set(["silver", "iceBlue", "moonlight", "twilight", "custom"]);
const VALID_PATRONUS_EDGE_MODES = new Set(["bottom", "top", "both", "sides"]);
const VALID_PATRONUS_MOTION_STYLES = new Set(["calm", "balanced", "energetic", "custom"]);
const VALID_BLOODLINES_COLOR_STYLES = new Set(["bloodline", "winterBlood", "wildfire", "obsidianGold", "custom"]);
const VALID_BLOODLINES_EDGE_MODES = new Set(["bottom", "sides", "perimeter"]);
const VALID_BLOODLINES_MOTION_STYLES = new Set(["calm", "balanced", "energetic", "custom"]);
const VALID_POLARIS_COLOR_STYLES = new Set(["polar", "glacial", "twilight", "custom"]);
const VALID_POLARIS_MOTION_STYLES = new Set(["calm", "balanced", "energetic", "custom"]);
const VALID_POLARIS_FROST = new Set(["off", "subtle", "medium", "rich"]);
const VALID_FROSTBITE_COLOR_STYLES = new Set(["glacier", "silver", "midnight", "custom"]);
const VALID_FROSTBITE_EXPANSION = new Set(["subtle", "balanced", "bold"]);
const VALID_FROSTBITE_REACH = new Set(["subtle", "medium", "deep"]);
const VALID_EVENT_HORIZON_COLOR_STYLES = new Set(["gargantua", "singularity", "crimsonNova", "monolith", "custom"]);
const VALID_EVENT_HORIZON_EDGE_MODES = new Set(["bottom", "top", "both"]);
const VALID_EVENT_HORIZON_SCALES = new Set(["subtle", "medium", "grand"]);
const VALID_EVENT_HORIZON_MOTION_STYLES = new Set(["calm", "balanced", "energetic", "custom"]);
const VALID_LIQUID_CHROME_COLOR_STYLES = new Set(["iridescent", "mercury", "obsidianChrome", "roseTitanium", "custom"]);
const VALID_LIQUID_CHROME_BODY_OPACITY = new Set(["clear", "soft", "medium", "solid", "custom"]);
const VALID_LIQUID_CHROME_EDGE_MODES = new Set(["bottom", "top", "both", "sides"]);
const VALID_LIQUID_CHROME_MOTION_STYLES = new Set(["calm", "balanced", "energetic", "custom"]);
const VALID_BIOLUMINESCENCE_COLOR_STYLES = new Set(["abyssal", "seafoam", "coralViolet", "moonJelly", "custom"]);
const VALID_BIOLUMINESCENCE_EDGE_MODES = new Set(["bottom", "top", "both", "sides"]);
const VALID_BIOLUMINESCENCE_MOTION_STYLES = new Set(["calm", "balanced", "energetic", "custom"]);
const VALID_AMBIENT_OPACITY = new Set(["subtle", "medium", "high", "custom"]);
const VALID_COLOR_MODES = new Set(["manual", "adaptive", "wallpaper"]);
const VALID_DESKTOP_LYRICS_STYLES = new Set([
  "kineticPop", "posterPunch", "depth3d", "frostedEditorial", "beatGlow",
  "liquidSweep", "minimalRail", "inkDrift"
]);
const VALID_DESKTOP_LYRICS_FONT_STYLES = new Set(["default", "serif", "condensed", "handwritten", "cursive", "cyber"]);
const VALID_DESKTOP_LYRICS_POSITIONS = new Set(["center", "bottom", "top", "topLeft", "bottomLeft"]);
const VALID_DESKTOP_LYRICS_COLOR_MODES = new Set(["matchTheme", "white", "warmGold", "cyan", "custom"]);
const VALID_DESKTOP_LYRICS_DISPLAY_MODES = new Set(["primary", "all"]);
const VALID_PERFORMANCE_MODES = new Set(["performance", "balanced", "quality"]);
const VALID_FPS_LIMITS = new Set(["default", "battery", "unlocked"]);
const VALID_AMBIENT_TONES = new Set(["blue", "purple", "warm", "custom"]);
const VALID_LEVELS = new Set(["low", "medium", "high", "custom"]);
const VALID_EDGE_MODES = new Set(["top", "bottom", "both"]);
const VALID_GLOW_STRENGTHS = new Set(["soft", "medium", "strong", "custom"]);
const VALID_REACTIVE_COLOR_STYLES = new Set(["rainbow", "neonBlue", "neonPurple", "warmGlow", "custom"]);
const VALID_BORDER_THICKNESS = new Set(["thin", "medium", "thick", "custom"]);
const VALID_FLOW_DIRECTIONS = new Set(["clockwise", "anticlockwise"]);
const VALID_FLOW_SPEEDS = new Set(["calm", "balanced", "energetic", "custom"]);
const VALID_FLOW_SEGMENTS = new Set(["short", "medium", "long", "custom"]);
const VALID_FLOW_COLOR_STYLES = new Set(["rainbow", "cool", "warm", "custom"]);
const VALID_SIDE_BARS_COLOR_STYLES = new Set(["white", "yellow", "aqua", "multicolor", "custom"]);
const VALID_SIDE_BARS_THICKNESS = new Set(["thin", "medium", "thick", "custom"]);
const VALID_SIDE_BARS_DENSITY = new Set(["low", "medium", "high", "custom"]);
const VALID_FLAT_RIPPLES_MODES = new Set(["sideRipples", "flatRipples"]);
const VALID_FLAT_RIPPLES_COLORS = new Set(["red", "blue", "white", "multicolor", "custom"]);
const VALID_FLAT_RIPPLES_SPEEDS = new Set(["calm", "balanced", "energetic", "custom"]);
const VALID_DOT_PARTICLES_MOTION_STYLES = new Set(["calm", "balanced", "energetic", "custom"]);
const VALID_DOT_PARTICLES_DIRECTIONS = new Set(["mostlyClockwise", "mostlyAnticlockwise", "beatReactive"]);
const VALID_RIPPLE_FLOW_MODES = new Set(["sideRipples", "flatRipples"]);
const VALID_RIPPLE_FLOW_COLORS = new Set(["red", "blue", "white", "custom"]);
const VALID_SNOW_FALL_AREAS = new Set(["middle", "fullWidth"]);
const VALID_PARTICLE_SIZES = new Set(["small", "medium", "large", "custom"]);
const VALID_EDGE_FLUTTER_STYLES = new Set(["soft", "balanced", "energetic", "custom"]);
const VALID_EDGE_FLUTTER_COLORS = new Set(["blue", "purple", "red", "white", "custom"]);
const VALID_EDGE_FLUTTER_MODES = new Set(["left", "right", "both"]);
const VALID_BRAID_DENSITY = new Set(["sparse", "medium", "dense", "custom"]);
const VALID_BRAID_WIDTH = new Set(["thin", "medium", "thick", "custom"]);
const VALID_BRAID_MOTION = new Set(["calm", "balanced", "energetic", "custom"]);
const VALID_BRAID_COLORS = new Set(["cyanPink", "bluePurple", "redBlue", "white", "custom"]);
const VALID_BRAID_DIRECTION = new Set(["topDown", "bottomUp"]);
const VALID_AURORA_STYLES = new Set(["ambient", "cinematic", "energetic"]);
const VALID_AURORA_INTENSITIES = new Set(["subtle", "balanced", "vivid"]);
const VALID_AURORA_HEIGHTS = new Set(["low", "medium", "tall"]);
const VALID_AURORA_GLOWS = new Set(["soft", "medium", "strong"]);
const VALID_AURORA_SPEEDS = new Set(["calm", "balanced", "fast"]);
const VALID_AURORA_PALETTES = new Set(["cyanViolet", "emeraldSky", "sunsetDream", "frozenBlue", "monochrome"]);
const VALID_AURORA_AUDIO = new Set(["subtle", "balanced", "responsive"]);
const VALID_AURORA_SOFTNESS = new Set(["misty", "smooth", "defined"]);
const VALID_AURORA_DENSITY = new Set(["light", "balanced", "rich"]);
const VALID_COLOR_MODULATION_MODES = new Set(["amplitude", "beat"]);
const VALID_THEME_AUTOMATION_MODES = new Set(["dayNight"]);
const VALID_SYNTHWAVE_COLOR_STYLES = new Set(["outrun", "sunset", "neonPink", "electricCyan", "custom"]);
const VALID_SYNTHWAVE_SPEEDS = new Set(["calm", "balanced", "energetic", "custom"]);
const VALID_SYNTHWAVE_HORIZON_HEIGHTS = new Set(["low", "medium", "tall"]);
const VALID_SYNTHWAVE_SUN_PULSE = new Set(["on", "off"]);
const VALID_MULTI_MONITOR_TARGET_MODES = new Set(["all", "primary", "secondary", "custom"]);

// Reserved / dangerous keys that must never be used as profile names, since
// they can shadow or pollute Object.prototype when profiles are later spread
// or assigned onto plain objects.
const RESERVED_PROFILE_NAMES = new Set(["__proto__", "constructor", "prototype"]);

// Profile names are restricted to a conservative safe character set
// (letters, numbers, spaces, underscores, hyphens, parentheses) with a 64-char cap,
// matching main.js profile validation (including duplicate "Name (Copy)" names).
const VALID_PROFILE_NAME_PATTERN = /^[A-Za-z0-9 _\-()À-ɏ]{1,64}$/;
const MAX_PROFILE_NAME_LENGTH = 64;

function createDefaultSettings() {
  return {
    onboardingSeen: DEFAULT_SETTINGS.onboardingSeen,
    launchOnStartup: DEFAULT_SETTINGS.launchOnStartup,
    alwaysOnTop: DEFAULT_SETTINGS.alwaysOnTop,
    selectedTheme: DEFAULT_SETTINGS.selectedTheme,
    colorMode: DEFAULT_SETTINGS.colorMode,
    customColors: [...DEFAULT_SETTINGS.customColors],
    themeAutomation: { ...DEFAULT_SETTINGS.themeAutomation },
    shortcuts: { ...DEFAULT_SETTINGS.shortcuts },
    performanceMode: DEFAULT_SETTINGS.performanceMode,
    focusMode: { ...DEFAULT_SETTINGS.focusMode },
    dualTheme: { ...DEFAULT_SETTINGS.dualTheme },
    desktopLyrics: { ...DEFAULT_SETTINGS.desktopLyrics },
    multiMonitor: {
      ...DEFAULT_SETTINGS.multiMonitor,
      customDisplayIds: [...DEFAULT_SETTINGS.multiMonitor.customDisplayIds]
    },
    colorModulation: { ...DEFAULT_SETTINGS.colorModulation },
    fpsLimit: DEFAULT_SETTINGS.fpsLimit,
    ambientWave: { ...DEFAULT_SETTINGS.ambientWave },
    reactiveBorder: { ...DEFAULT_SETTINGS.reactiveBorder },
    flowBorder: { ...DEFAULT_SETTINGS.flowBorder },
    sideBars: { ...DEFAULT_SETTINGS.sideBars, customColors: [...DEFAULT_SETTINGS.sideBars.customColors] },
    crimsonDusk: { ...DEFAULT_SETTINGS.crimsonDusk },
    flatRipples: { ...DEFAULT_SETTINGS.flatRipples },
    dotParticles: { ...DEFAULT_SETTINGS.dotParticles },
    rippleFlow: { ...DEFAULT_SETTINGS.rippleFlow },
    snowBubbleParticles: { ...DEFAULT_SETTINGS.snowBubbleParticles },
    edgeCrystals: { ...DEFAULT_SETTINGS.edgeCrystals },
    sideBraids: { ...DEFAULT_SETTINGS.sideBraids, customColors: [...DEFAULT_SETTINGS.sideBraids.customColors] },
    auroraDrift: {
      ...DEFAULT_SETTINGS.auroraDrift,
      gradientStops: DEFAULT_SETTINGS.auroraDrift.gradientStops.map((stop) => ({ ...stop }))
    },
    synthwaveHorizon: { ...DEFAULT_SETTINGS.synthwaveHorizon, customColors: [...DEFAULT_SETTINGS.synthwaveHorizon.customColors] },
    patronusMist: { ...DEFAULT_SETTINGS.patronusMist, customColors: [...DEFAULT_SETTINGS.patronusMist.customColors] },
    bloodlines: { ...DEFAULT_SETTINGS.bloodlines, customColors: [...DEFAULT_SETTINGS.bloodlines.customColors] },
    polaris: { ...DEFAULT_SETTINGS.polaris, customColors: [...DEFAULT_SETTINGS.polaris.customColors] },
    frostbite: { ...DEFAULT_SETTINGS.frostbite, customColors: [...DEFAULT_SETTINGS.frostbite.customColors] },
    eventHorizon: { ...DEFAULT_SETTINGS.eventHorizon, customColors: [...DEFAULT_SETTINGS.eventHorizon.customColors] },
    liquidChrome: { ...DEFAULT_SETTINGS.liquidChrome, customColors: [...DEFAULT_SETTINGS.liquidChrome.customColors] },
    bioluminescence: { ...DEFAULT_SETTINGS.bioluminescence, customColors: [...DEFAULT_SETTINGS.bioluminescence.customColors] }
  };
}

function createThemeDefaults() {
  return {
    ambientWave: { ...DEFAULT_SETTINGS.ambientWave },
    reactiveBorder: { ...DEFAULT_SETTINGS.reactiveBorder },
    flowBorder: { ...DEFAULT_SETTINGS.flowBorder },
    sideBars: { ...DEFAULT_SETTINGS.sideBars, customColors: [...DEFAULT_SETTINGS.sideBars.customColors] },
    crimsonDusk: { ...DEFAULT_SETTINGS.crimsonDusk },
    flatRipples: { ...DEFAULT_SETTINGS.flatRipples },
    dotParticles: { ...DEFAULT_SETTINGS.dotParticles },
    rippleFlow: { ...DEFAULT_SETTINGS.rippleFlow },
    snowBubbleParticles: { ...DEFAULT_SETTINGS.snowBubbleParticles },
    edgeCrystals: { ...DEFAULT_SETTINGS.edgeCrystals },
    sideBraids: { ...DEFAULT_SETTINGS.sideBraids, customColors: [...DEFAULT_SETTINGS.sideBraids.customColors] },
    auroraDrift: {
      ...DEFAULT_SETTINGS.auroraDrift,
      gradientStops: DEFAULT_SETTINGS.auroraDrift.gradientStops.map((stop) => ({ ...stop }))
    },
    synthwaveHorizon: { ...DEFAULT_SETTINGS.synthwaveHorizon, customColors: [...DEFAULT_SETTINGS.synthwaveHorizon.customColors] },
    patronusMist: { ...DEFAULT_SETTINGS.patronusMist, customColors: [...DEFAULT_SETTINGS.patronusMist.customColors] },
    bloodlines: { ...DEFAULT_SETTINGS.bloodlines, customColors: [...DEFAULT_SETTINGS.bloodlines.customColors] },
    polaris: { ...DEFAULT_SETTINGS.polaris, customColors: [...DEFAULT_SETTINGS.polaris.customColors] },
    frostbite: { ...DEFAULT_SETTINGS.frostbite, customColors: [...DEFAULT_SETTINGS.frostbite.customColors] },
    eventHorizon: { ...DEFAULT_SETTINGS.eventHorizon, customColors: [...DEFAULT_SETTINGS.eventHorizon.customColors] },
    liquidChrome: { ...DEFAULT_SETTINGS.liquidChrome, customColors: [...DEFAULT_SETTINGS.liquidChrome.customColors] },
    bioluminescence: { ...DEFAULT_SETTINGS.bioluminescence, customColors: [...DEFAULT_SETTINGS.bioluminescence.customColors] }
  };
}

function pick(value, validValues, fallback) {
  return validValues.has(value) ? value : fallback;
}

function legacySensitivityToLevel(value) {
  if (!Number.isFinite(value)) {
    return "medium";
  }

  if (value < 2.6) {
    return "low";
  }

  if (value < 4.2) {
    return "medium";
  }

  return "high";
}

// Validates and clamps a custom thickness value (range: 1 to 20, default: 4).
function sanitizeThickness(val, fallback = 4) {
  const num = typeof val === "number" ? val : parseInt(val, 10);
  return Number.isFinite(num) ? Math.max(1, Math.min(20, num)) : fallback;
}

// Validates and clamps a custom gap value (range: 2 to 30, default: 7).
function sanitizeGap(val, fallback = 7) {
  const num = typeof val === "number" ? val : parseInt(val, 10);
  return Number.isFinite(num) ? Math.max(2, Math.min(30, num)) : fallback;
}

// Validates and clamps a custom sensitivity value (range: 1 to 100, default: 30).
function sanitizeSensitivity(val, fallback = 30) {
  const num = typeof val === "number" ? val : parseInt(val, 10);
  return Number.isFinite(num) ? Math.max(1, Math.min(100, num)) : fallback;
}

// Validates and clamps a custom speed value (range: 1 to 100, default: 30).
function sanitizeSpeed(val, fallback = 30) {
  const num = typeof val === "number" ? val : parseInt(val, 10);
  return Number.isFinite(num) ? Math.max(1, Math.min(100, num)) : fallback;
}

// Validates and clamps a custom glow strength value (range: 1 to 100, default: 30).
function sanitizeCustomGlowStrength(val, fallback = 30) {
  const num = typeof val === "number" ? val : parseInt(val, 10);
  return Number.isFinite(num) ? Math.max(1, Math.min(100, num)) : fallback;
}

function sanitizeThemeAutomation(input = {}) {
  let dayStart = typeof input.dayStartHour === "number"
    ? input.dayStartHour
    : (input.dayStartHour !== undefined ? parseInt(input.dayStartHour, 10) : DEFAULT_SETTINGS.themeAutomation.dayStartHour);
  if (isNaN(dayStart) || dayStart < 0 || dayStart > 23) {
    dayStart = DEFAULT_SETTINGS.themeAutomation.dayStartHour;
  }

  let nightStart = typeof input.nightStartHour === "number"
    ? input.nightStartHour
    : (input.nightStartHour !== undefined ? parseInt(input.nightStartHour, 10) : DEFAULT_SETTINGS.themeAutomation.nightStartHour);
  if (isNaN(nightStart) || nightStart < 0 || nightStart > 23) {
    nightStart = DEFAULT_SETTINGS.themeAutomation.nightStartHour;
  }

  if (dayStart === nightStart) {
    dayStart = DEFAULT_SETTINGS.themeAutomation.dayStartHour;
    nightStart = DEFAULT_SETTINGS.themeAutomation.nightStartHour;
  }

  const interval = typeof input.checkIntervalMinutes === "number"
    ? input.checkIntervalMinutes
    : (typeof input.checkIntervalMinutes === "string" && input.checkIntervalMinutes.trim() !== ""
      ? Number(input.checkIntervalMinutes)
      : NaN);

  return {
    enabled: typeof input.enabled === "boolean" ? input.enabled : DEFAULT_SETTINGS.themeAutomation.enabled,
    checkIntervalMinutes: Number.isFinite(interval)
      ? Math.max(1, Math.min(120, interval))
      : DEFAULT_SETTINGS.themeAutomation.checkIntervalMinutes,
    mode: pick(input.mode, VALID_THEME_AUTOMATION_MODES, DEFAULT_SETTINGS.themeAutomation.mode),
    dayTheme: pick(input.dayTheme, VALID_MAIN_THEMES, DEFAULT_SETTINGS.themeAutomation.dayTheme),
    nightTheme: pick(input.nightTheme, VALID_MAIN_THEMES, DEFAULT_SETTINGS.themeAutomation.nightTheme),
    dayStartHour: dayStart,
    nightStartHour: nightStart
  };
}

function sanitizeAmbientWave(input = {}) {
  return {
    tone: pick(input.tone, VALID_AMBIENT_TONES, DEFAULT_SETTINGS.ambientWave.tone),
    sensitivity: pick(input.sensitivity, VALID_LEVELS, DEFAULT_SETTINGS.ambientWave.sensitivity),
    edgeMode: pick(input.edgeMode, VALID_EDGE_MODES, DEFAULT_SETTINGS.ambientWave.edgeMode),
    glowStrength: pick(input.glowStrength, VALID_GLOW_STRENGTHS, DEFAULT_SETTINGS.ambientWave.glowStrength),
    opacity: pick(input.opacity, VALID_AMBIENT_OPACITY, DEFAULT_SETTINGS.ambientWave.opacity),
    customColors: sanitizeCustomColors(input.customColors, DEFAULT_SETTINGS.customColors),
    customSensitivity: sanitizeSensitivity(input.customSensitivity, DEFAULT_SETTINGS.ambientWave.customSensitivity),
    customGlowStrength: sanitizeCustomGlowStrength(input.customGlowStrength ?? input.customGlow, DEFAULT_SETTINGS.ambientWave.customGlowStrength),
    customOpacity: sanitizeSensitivity(input.customOpacity, DEFAULT_SETTINGS.ambientWave.customOpacity)
  };
}

function sanitizeReactiveBorder(input = {}) {
  return {
    colorStyle: pick(input.colorStyle, VALID_REACTIVE_COLOR_STYLES, DEFAULT_SETTINGS.reactiveBorder.colorStyle),
    intensity: pick(input.intensity, VALID_LEVELS, DEFAULT_SETTINGS.reactiveBorder.intensity),
    borderThickness: pick(input.borderThickness, VALID_BORDER_THICKNESS, DEFAULT_SETTINGS.reactiveBorder.borderThickness),
    glowStrength: pick(input.glowStrength, VALID_GLOW_STRENGTHS, DEFAULT_SETTINGS.reactiveBorder.glowStrength),
    customColors: sanitizeCustomColors(input.customColors, DEFAULT_SETTINGS.customColors),
    customThickness: sanitizeThickness(input.customThickness),
    customSensitivity: sanitizeSensitivity(input.customSensitivity),
    customGlowStrength: sanitizeCustomGlowStrength(input.customGlowStrength ?? input.customGlow)
  };
}

// Older versions drove custom Flow Border segment length from customThickness
// (length = customThickness * 10 px). Segment length now reads customGap
// (length = customGap * 2.5 px), so customThickness * 4 preserves the old length.
function migrateLegacyFlowSegmentGap(input) {
  const hasGap = input.customGap !== undefined && input.customGap !== null;
  if (hasGap || input.segmentLength !== "custom") {
    return input.customGap;
  }
  const legacyThickness = typeof input.customThickness === "number"
    ? input.customThickness
    : parseInt(input.customThickness, 10);
  return Number.isFinite(legacyThickness) ? Math.round(legacyThickness * 4) : undefined;
}

function sanitizeFlowBorder(input = {}) {
  return {
    direction: pick(input.direction, VALID_FLOW_DIRECTIONS, DEFAULT_SETTINGS.flowBorder.direction),
    speedMode: pick(input.speedMode, VALID_FLOW_SPEEDS, DEFAULT_SETTINGS.flowBorder.speedMode),
    segmentLength: pick(input.segmentLength, VALID_FLOW_SEGMENTS, DEFAULT_SETTINGS.flowBorder.segmentLength),
    borderThickness: pick(input.borderThickness, VALID_BORDER_THICKNESS, DEFAULT_SETTINGS.flowBorder.borderThickness),
    glowStrength: pick(input.glowStrength, VALID_GLOW_STRENGTHS, DEFAULT_SETTINGS.flowBorder.glowStrength),
    colorStyle: pick(input.colorStyle, VALID_FLOW_COLOR_STYLES, DEFAULT_SETTINGS.flowBorder.colorStyle),
    customColors: sanitizeCustomColors(input.customColors, DEFAULT_SETTINGS.customColors),
    customThickness: sanitizeThickness(input.customThickness),
    customGap: sanitizeGap(migrateLegacyFlowSegmentGap(input)),
    customSensitivity: sanitizeSensitivity(input.customSensitivity),
    customSpeed: sanitizeSpeed(input.customSpeed),
    customGlowStrength: sanitizeCustomGlowStrength(input.customGlowStrength ?? input.customGlow)
  };
}

function sanitizeSideBars(input = {}) {
  const customColors = sanitizeCustomColors(input.customColors, DEFAULT_SETTINGS.sideBars.customColors);

  return {
    colorStyle: pick(input.colorStyle, VALID_SIDE_BARS_COLOR_STYLES, DEFAULT_SETTINGS.sideBars.colorStyle),
    barThickness: pick(input.barThickness, VALID_SIDE_BARS_THICKNESS, DEFAULT_SETTINGS.sideBars.barThickness),
    sensitivity: pick(input.sensitivity, VALID_LEVELS, DEFAULT_SETTINGS.sideBars.sensitivity),
    barDensity: pick(input.barDensity, VALID_SIDE_BARS_DENSITY, DEFAULT_SETTINGS.sideBars.barDensity),
    customColors,
    customThickness: sanitizeThickness(input.customThickness, DEFAULT_SETTINGS.sideBars.customThickness),
    customGap: sanitizeGap(input.customGap, DEFAULT_SETTINGS.sideBars.customGap),
    customSensitivity: sanitizeSensitivity(input.customSensitivity, DEFAULT_SETTINGS.sideBars.customSensitivity)
  };
}

function sanitizeCrimsonDusk(input = {}) {
  return {
    barMode: pick(input.barMode, new Set(["bottom", "bottomCompact", "side", "both"]), DEFAULT_SETTINGS.crimsonDusk.barMode),
    barThickness: pick(input.barThickness, new Set(["thin", "medium", "thick", "custom"]), DEFAULT_SETTINGS.crimsonDusk.barThickness),
    barCount: pick(input.barCount, new Set(["sparse", "medium", "dense"]), DEFAULT_SETTINGS.crimsonDusk.barCount),
    glowStrength: pick(input.glowStrength, VALID_GLOW_STRENGTHS, DEFAULT_SETTINGS.crimsonDusk.glowStrength),
    sensitivity: pick(input.sensitivity, VALID_LEVELS, DEFAULT_SETTINGS.crimsonDusk.sensitivity),
    filmGrain: pick(input.filmGrain, new Set(["off", "on"]), DEFAULT_SETTINGS.crimsonDusk.filmGrain),
    customThickness: sanitizeThickness(input.customThickness, DEFAULT_SETTINGS.crimsonDusk.customThickness),
    customGap: sanitizeGap(input.customGap, DEFAULT_SETTINGS.crimsonDusk.customGap),
    customSensitivity: sanitizeSensitivity(input.customSensitivity, DEFAULT_SETTINGS.crimsonDusk.customSensitivity)
  };
}

function sanitizeFlatRipples(input = {}) {
  return {
    mode: pick(input.mode, VALID_FLAT_RIPPLES_MODES, DEFAULT_SETTINGS.flatRipples.mode),
    intensity: pick(input.intensity, VALID_LEVELS, DEFAULT_SETTINGS.flatRipples.intensity),
    colorStyle: pick(input.colorStyle, VALID_FLAT_RIPPLES_COLORS, DEFAULT_SETTINGS.flatRipples.colorStyle),
    speed: pick(input.speed, VALID_FLAT_RIPPLES_SPEEDS, DEFAULT_SETTINGS.flatRipples.speed),
    customColors: sanitizeCustomColors(input.customColors, DEFAULT_SETTINGS.customColors),
    customSensitivity: sanitizeSensitivity(input.customSensitivity),
    customSpeed: sanitizeSpeed(input.customSpeed)
  };
}

function sanitizeDotParticles(input = {}) {
  return {
    density: pick(input.density, VALID_LEVELS, DEFAULT_SETTINGS.dotParticles.density),
    motionStyle: pick(input.motionStyle, VALID_DOT_PARTICLES_MOTION_STYLES, DEFAULT_SETTINGS.dotParticles.motionStyle),
    directionBehavior: pick(input.directionBehavior, VALID_DOT_PARTICLES_DIRECTIONS, DEFAULT_SETTINGS.dotParticles.directionBehavior),
    glowStrength: pick(input.glowStrength, VALID_GLOW_STRENGTHS, DEFAULT_SETTINGS.dotParticles.glowStrength),
    customGap: sanitizeGap(input.customGap),
    customSpeed: sanitizeSpeed(input.customSpeed),
    customBeatSensitivity: sanitizeSensitivity(input.customBeatSensitivity, DEFAULT_SETTINGS.dotParticles.customBeatSensitivity),
    customReverseStrength: sanitizeSensitivity(input.customReverseStrength, DEFAULT_SETTINGS.dotParticles.customReverseStrength),
    customSwitchCooldown: sanitizeSensitivity(input.customSwitchCooldown, DEFAULT_SETTINGS.dotParticles.customSwitchCooldown)
  };
}

function sanitizeRippleFlow(input = {}) {
  return {
    mode: pick(input.mode, VALID_RIPPLE_FLOW_MODES, DEFAULT_SETTINGS.rippleFlow.mode),
    intensity: pick(input.intensity, VALID_LEVELS, DEFAULT_SETTINGS.rippleFlow.intensity),
    sensitivity: pick(input.sensitivity, VALID_LEVELS, DEFAULT_SETTINGS.rippleFlow.sensitivity),
    colorStyle: pick(input.colorStyle, VALID_RIPPLE_FLOW_COLORS, DEFAULT_SETTINGS.rippleFlow.colorStyle),
    customColors: sanitizeCustomColors(input.customColors, DEFAULT_SETTINGS.customColors),
    customSensitivity: sanitizeSensitivity(input.customSensitivity)
  };
}

function sanitizeSnowBubbleParticles(input = {}) {
  return {
    fallArea: pick(input.fallArea, VALID_SNOW_FALL_AREAS, DEFAULT_SETTINGS.snowBubbleParticles.fallArea),
    density: pick(input.density, VALID_LEVELS, DEFAULT_SETTINGS.snowBubbleParticles.density),
    motionStyle: pick(input.motionStyle, VALID_DOT_PARTICLES_MOTION_STYLES, DEFAULT_SETTINGS.snowBubbleParticles.motionStyle),
    glowStrength: pick(input.glowStrength, VALID_GLOW_STRENGTHS, DEFAULT_SETTINGS.snowBubbleParticles.glowStrength),
    particleSize: pick(input.particleSize, VALID_PARTICLE_SIZES, DEFAULT_SETTINGS.snowBubbleParticles.particleSize),
    // Snow has no colorStyle option: valid customColors replace the winter palette,
    // and missing/invalid ones are omitted so the default cyan/rose palette applies.
    ...(sanitizeCustomColors(input.customColors, null) ? { customColors: input.customColors } : {}),
    customThickness: sanitizeThickness(input.customThickness),
    customGap: sanitizeGap(input.customGap),
    customSensitivity: sanitizeSensitivity(input.customSensitivity),
    customSpeed: sanitizeSpeed(input.customSpeed),
    customGlowStrength: sanitizeCustomGlowStrength(input.customGlowStrength ?? input.customGlow)
  };
}

function sanitizeEdgeCrystals(input = {}) {
  return {
    flutterStyle: pick(input.flutterStyle, VALID_EDGE_FLUTTER_STYLES, DEFAULT_SETTINGS.edgeCrystals.flutterStyle),
    density: pick(input.density, VALID_LEVELS, DEFAULT_SETTINGS.edgeCrystals.density),
    glowStrength: pick(input.glowStrength, VALID_GLOW_STRENGTHS, DEFAULT_SETTINGS.edgeCrystals.glowStrength),
    colorStyle: pick(input.colorStyle, VALID_EDGE_FLUTTER_COLORS, DEFAULT_SETTINGS.edgeCrystals.colorStyle),
    edgeMode: pick(input.edgeMode, VALID_EDGE_FLUTTER_MODES, DEFAULT_SETTINGS.edgeCrystals.edgeMode),
    customColors: sanitizeCustomColors(input.customColors, DEFAULT_SETTINGS.customColors),
    customGap: sanitizeGap(input.customGap),
    customSensitivity: sanitizeSensitivity(input.customSensitivity),
    customSpeed: sanitizeSpeed(input.customSpeed),
    customGlowStrength: sanitizeCustomGlowStrength(input.customGlowStrength ?? input.customGlow)
  };
}

function sanitizeSideBraids(input = {}) {
  return {
    braidDensity: pick(input.braidDensity, VALID_BRAID_DENSITY, DEFAULT_SETTINGS.sideBraids.braidDensity),
    motionStyle: pick(input.motionStyle, VALID_BRAID_MOTION, DEFAULT_SETTINGS.sideBraids.motionStyle),
    glowStrength: pick(input.glowStrength, VALID_GLOW_STRENGTHS, DEFAULT_SETTINGS.sideBraids.glowStrength),
    braidWidth: pick(input.braidWidth, VALID_BRAID_WIDTH, DEFAULT_SETTINGS.sideBraids.braidWidth),
    colorStyle: pick(input.colorStyle, VALID_BRAID_COLORS, DEFAULT_SETTINGS.sideBraids.colorStyle),
    flowDirection: pick(input.flowDirection, VALID_BRAID_DIRECTION, DEFAULT_SETTINGS.sideBraids.flowDirection),
    customColors: sanitizeCustomColors(input.customColors, DEFAULT_SETTINGS.sideBraids.customColors),
    customThickness: sanitizeThickness(input.customThickness, DEFAULT_SETTINGS.sideBraids.customThickness),
    customGap: sanitizeGap(input.customGap, DEFAULT_SETTINGS.sideBraids.customGap),
    customSensitivity: sanitizeSensitivity(input.customSensitivity, DEFAULT_SETTINGS.sideBraids.customSensitivity),
    customSpeed: sanitizeSpeed(input.customSpeed, DEFAULT_SETTINGS.sideBraids.customSpeed),
    customGlowStrength: sanitizeCustomGlowStrength(input.customGlowStrength ?? input.customGlow)
  };
}

function sanitizeAuroraDrift(input = {}) {
  function sanitizeNum(val, fallback, min = 0.0, max = 5.0) {
    const num = parseFloat(val);
    return Number.isFinite(num) ? Math.max(min, Math.min(max, num)) : fallback;
  }

  let stops = DEFAULT_SETTINGS.auroraDrift.gradientStops;
  if (Array.isArray(input.gradientStops)) {
    const parsedStops = input.gradientStops
      .map(stop => {
        const pos = Math.max(0.0, Math.min(1.0, parseFloat(stop?.pos)));
        const color = typeof stop?.color === "string" && /^#[0-9a-fA-F]{6}$/.test(stop.color)
          ? stop.color
          : "#ffffff";
        return { pos, color };
      })
      .filter(stop => Number.isFinite(stop.pos))
      .sort((a, b) => a.pos - b.pos);
    
    if (parsedStops.length >= 2 && parsedStops.length <= 6) {
      stops = parsedStops;
    }
  }

  return {
    auroraStyle: pick(input.auroraStyle, VALID_AURORA_STYLES, DEFAULT_SETTINGS.auroraDrift.auroraStyle),
    intensity: pick(input.intensity, VALID_AURORA_INTENSITIES, DEFAULT_SETTINGS.auroraDrift.intensity),
    height: pick(input.height, VALID_AURORA_HEIGHTS, DEFAULT_SETTINGS.auroraDrift.height),
    glowStrength: pick(input.glowStrength, VALID_AURORA_GLOWS, DEFAULT_SETTINGS.auroraDrift.glowStrength),
    motionSpeed: pick(input.motionSpeed, VALID_AURORA_SPEEDS, DEFAULT_SETTINGS.auroraDrift.motionSpeed),
    colorPalette: pick(input.colorPalette, VALID_AURORA_PALETTES, DEFAULT_SETTINGS.auroraDrift.colorPalette),
    audioReactivity: pick(input.audioReactivity, VALID_AURORA_AUDIO, DEFAULT_SETTINGS.auroraDrift.audioReactivity),
    softness: pick(input.softness, VALID_AURORA_SOFTNESS, DEFAULT_SETTINGS.auroraDrift.softness),
    layerDensity: pick(input.layerDensity, VALID_AURORA_DENSITY, DEFAULT_SETTINGS.auroraDrift.layerDensity),

    gradientStops: stops,
    baseGlowRadius: sanitizeNum(input.baseGlowRadius, DEFAULT_SETTINGS.auroraDrift.baseGlowRadius, 0.1, 3.0),
    peakGlowRadius: sanitizeNum(input.peakGlowRadius, DEFAULT_SETTINGS.auroraDrift.peakGlowRadius, 0.1, 3.0),
    crestBrightness: sanitizeNum(input.crestBrightness, DEFAULT_SETTINGS.auroraDrift.crestBrightness, 0.1, 3.0),
    bloomStrength: sanitizeNum(input.bloomStrength, DEFAULT_SETTINGS.auroraDrift.bloomStrength, 0.0, 3.0),
    glowFalloff: sanitizeNum(input.glowFalloff, DEFAULT_SETTINGS.auroraDrift.glowFalloff, 0.1, 3.0),
    primaryFrequency: sanitizeNum(input.primaryFrequency, DEFAULT_SETTINGS.auroraDrift.primaryFrequency, 0.1, 3.0),
    secondaryFrequency: sanitizeNum(input.secondaryFrequency, DEFAULT_SETTINGS.auroraDrift.secondaryFrequency, 0.1, 3.0),
    turbulenceComplexity: sanitizeNum(input.turbulenceComplexity, DEFAULT_SETTINGS.auroraDrift.turbulenceComplexity, 0.1, 3.0),
    motionSmoothness: sanitizeNum(input.motionSmoothness, DEFAULT_SETTINGS.auroraDrift.motionSmoothness, 0.1, 3.0),
    driftSpeed: sanitizeNum(input.driftSpeed, DEFAULT_SETTINGS.auroraDrift.driftSpeed, 0.0, 3.0),
    bassInfluence: sanitizeNum(input.bassInfluence, DEFAULT_SETTINGS.auroraDrift.bassInfluence, 0.0, 3.0),
    midInfluence: sanitizeNum(input.midInfluence, DEFAULT_SETTINGS.auroraDrift.midInfluence, 0.0, 3.0),
    highShimmer: sanitizeNum(input.highShimmer, DEFAULT_SETTINGS.auroraDrift.highShimmer, 0.0, 3.0),
    audioSmoothing: sanitizeNum(input.audioSmoothing, DEFAULT_SETTINGS.auroraDrift.audioSmoothing, 0.1, 3.0),
    peakSensitivity: sanitizeNum(input.peakSensitivity, DEFAULT_SETTINGS.auroraDrift.peakSensitivity, 0.1, 3.0),
    ribbonHeight: sanitizeNum(input.ribbonHeight, DEFAULT_SETTINGS.auroraDrift.ribbonHeight, 0.1, 3.0),
    ribbonWidth: sanitizeNum(input.ribbonWidth, DEFAULT_SETTINGS.auroraDrift.ribbonWidth, 0.1, 3.0),
    edgeSoftness: sanitizeNum(input.edgeSoftness, DEFAULT_SETTINGS.auroraDrift.edgeSoftness, 0.1, 3.0),
    layerSeparation: sanitizeNum(input.layerSeparation, DEFAULT_SETTINGS.auroraDrift.layerSeparation, 0.1, 3.0),
    crestSharpness: sanitizeNum(input.crestSharpness, DEFAULT_SETTINGS.auroraDrift.crestSharpness, 0.1, 3.0),
    layerCount: Math.round(sanitizeNum(input.layerCount, DEFAULT_SETTINGS.auroraDrift.layerCount, 1, 6)),
    backgroundHaze: sanitizeNum(input.backgroundHaze, DEFAULT_SETTINGS.auroraDrift.backgroundHaze, 0.0, 3.0),
    foregroundHighlight: sanitizeNum(input.foregroundHighlight, DEFAULT_SETTINGS.auroraDrift.foregroundHighlight, 0.0, 3.0),
    parallaxDepth: sanitizeNum(input.parallaxDepth, DEFAULT_SETTINGS.auroraDrift.parallaxDepth, 0.0, 3.0),
    ambientOpacity: sanitizeNum(input.ambientOpacity, DEFAULT_SETTINGS.auroraDrift.ambientOpacity, 0.0, 3.0),
    colorSaturation: sanitizeNum(input.colorSaturation, DEFAULT_SETTINGS.auroraDrift.colorSaturation, 0.0, 3.0),
    atmosphericFade: sanitizeNum(input.atmosphericFade, DEFAULT_SETTINGS.auroraDrift.atmosphericFade, 0.0, 3.0),
    edgeFeathering: sanitizeNum(input.edgeFeathering, DEFAULT_SETTINGS.auroraDrift.edgeFeathering, 0.0, 3.0)
  };
}

function sanitizeSynthwaveHorizon(input = {}) {
  return {
    colorStyle: pick(input.colorStyle, VALID_SYNTHWAVE_COLOR_STYLES, DEFAULT_SETTINGS.synthwaveHorizon.colorStyle),
    speed: pick(input.speed, VALID_SYNTHWAVE_SPEEDS, DEFAULT_SETTINGS.synthwaveHorizon.speed),
    horizonHeight: pick(input.horizonHeight, VALID_SYNTHWAVE_HORIZON_HEIGHTS, DEFAULT_SETTINGS.synthwaveHorizon.horizonHeight),
    sunPulse: pick(input.sunPulse, VALID_SYNTHWAVE_SUN_PULSE, DEFAULT_SETTINGS.synthwaveHorizon.sunPulse),
    glowStrength: pick(input.glowStrength, VALID_GLOW_STRENGTHS, DEFAULT_SETTINGS.synthwaveHorizon.glowStrength),
    customColors: sanitizeCustomColors(input.customColors, DEFAULT_SETTINGS.synthwaveHorizon.customColors),
    customThickness: sanitizeThickness(input.customThickness, DEFAULT_SETTINGS.synthwaveHorizon.customThickness),
    customGlowStrength: sanitizeCustomGlowStrength(input.customGlowStrength ?? input.customGlow, DEFAULT_SETTINGS.synthwaveHorizon.customGlowStrength),
    customSpeed: sanitizeSpeed(input.customSpeed, DEFAULT_SETTINGS.synthwaveHorizon.customSpeed)
  };
}

function sanitizePatronusMist(input = {}) {
  const defaults = DEFAULT_SETTINGS.patronusMist;
  return {
    colorStyle: pick(input.colorStyle, VALID_PATRONUS_COLOR_STYLES, defaults.colorStyle),
    edgeMode: pick(input.edgeMode, VALID_PATRONUS_EDGE_MODES, defaults.edgeMode),
    density: pick(input.density, VALID_LEVELS, defaults.density),
    sensitivity: pick(input.sensitivity, VALID_LEVELS, defaults.sensitivity),
    motionStyle: pick(input.motionStyle, VALID_PATRONUS_MOTION_STYLES, defaults.motionStyle),
    glowStrength: pick(input.glowStrength, VALID_GLOW_STRENGTHS, defaults.glowStrength),
    customColors: sanitizeCustomColors(input.customColors, [...defaults.customColors]),
    customGap: sanitizeGap(input.customGap, defaults.customGap),
    customSensitivity: sanitizeSensitivity(input.customSensitivity, defaults.customSensitivity),
    customSpeed: sanitizeSpeed(input.customSpeed, defaults.customSpeed),
    customGlowStrength: sanitizeCustomGlowStrength(input.customGlowStrength ?? input.customGlow, defaults.customGlowStrength)
  };
}

function sanitizeBloodlines(input = {}) {
  const defaults = DEFAULT_SETTINGS.bloodlines;
  return {
    colorStyle: pick(input.colorStyle, VALID_BLOODLINES_COLOR_STYLES, defaults.colorStyle),
    edgeMode: pick(input.edgeMode, VALID_BLOODLINES_EDGE_MODES, defaults.edgeMode),
    density: pick(input.density, VALID_LEVELS, defaults.density),
    motionStyle: pick(input.motionStyle, VALID_BLOODLINES_MOTION_STYLES, defaults.motionStyle),
    sensitivity: pick(input.sensitivity, VALID_LEVELS, defaults.sensitivity),
    glowStrength: pick(input.glowStrength, VALID_GLOW_STRENGTHS, defaults.glowStrength),
    customColors: sanitizeCustomColors(input.customColors, [...defaults.customColors]),
    customGap: sanitizeGap(input.customGap, defaults.customGap),
    customSensitivity: sanitizeSensitivity(input.customSensitivity, defaults.customSensitivity),
    customSpeed: sanitizeSpeed(input.customSpeed, defaults.customSpeed),
    customGlowStrength: sanitizeCustomGlowStrength(input.customGlowStrength ?? input.customGlow, defaults.customGlowStrength)
  };
}

// Polaris: Ambient Intensity uses the shared Intensity slider (customSensitivity),
// Mist Density the Density Gap slider (customGap), Movement Speed customSpeed.
function sanitizePolaris(input = {}) {
  const defaults = DEFAULT_SETTINGS.polaris;
  return {
    colorStyle: pick(input.colorStyle, VALID_POLARIS_COLOR_STYLES, defaults.colorStyle),
    intensity: pick(input.intensity, VALID_LEVELS, defaults.intensity),
    density: pick(input.density, VALID_LEVELS, defaults.density),
    motionStyle: pick(input.motionStyle, VALID_POLARIS_MOTION_STYLES, defaults.motionStyle),
    frostParticles: pick(input.frostParticles, VALID_POLARIS_FROST, defaults.frostParticles),
    customColors: sanitizeCustomColors(input.customColors, [...defaults.customColors]),
    customGap: sanitizeGap(input.customGap, defaults.customGap),
    customSensitivity: sanitizeSensitivity(input.customSensitivity, defaults.customSensitivity),
    customSpeed: sanitizeSpeed(input.customSpeed, defaults.customSpeed)
  };
}

// Frostbite: Frost Density -> Density Gap (customGap), Ice Glow ->
// customGlowStrength, Audio Sensitivity -> customSensitivity. Expansion
// Intensity and Maximum Inward Reach are presets only.
function sanitizeFrostbite(input = {}) {
  const defaults = DEFAULT_SETTINGS.frostbite;
  return {
    colorStyle: pick(input.colorStyle, VALID_FROSTBITE_COLOR_STYLES, defaults.colorStyle),
    density: pick(input.density, VALID_LEVELS, defaults.density),
    expansion: pick(input.expansion, VALID_FROSTBITE_EXPANSION, defaults.expansion),
    reach: pick(input.reach, VALID_FROSTBITE_REACH, defaults.reach),
    glowStrength: pick(input.glowStrength, VALID_GLOW_STRENGTHS, defaults.glowStrength),
    sensitivity: pick(input.sensitivity, VALID_LEVELS, defaults.sensitivity),
    customColors: sanitizeCustomColors(input.customColors, [...defaults.customColors]),
    customGap: sanitizeGap(input.customGap, defaults.customGap),
    customSensitivity: sanitizeSensitivity(input.customSensitivity, defaults.customSensitivity),
    customGlowStrength: sanitizeCustomGlowStrength(input.customGlowStrength ?? input.customGlow, defaults.customGlowStrength)
  };
}

// Event Horizon: Sensitivity -> customSensitivity, Motion Style -> customSpeed,
// Glow Strength -> customGlowStrength. Edge Mode and Horizon Scale are presets.
function sanitizeEventHorizon(input = {}) {
  const defaults = DEFAULT_SETTINGS.eventHorizon;
  return {
    colorStyle: pick(input.colorStyle, VALID_EVENT_HORIZON_COLOR_STYLES, defaults.colorStyle),
    edgeMode: pick(input.edgeMode, VALID_EVENT_HORIZON_EDGE_MODES, defaults.edgeMode),
    horizonScale: pick(input.horizonScale, VALID_EVENT_HORIZON_SCALES, defaults.horizonScale),
    sensitivity: pick(input.sensitivity, VALID_LEVELS, defaults.sensitivity),
    motionStyle: pick(input.motionStyle, VALID_EVENT_HORIZON_MOTION_STYLES, defaults.motionStyle),
    glowStrength: pick(input.glowStrength, VALID_GLOW_STRENGTHS, defaults.glowStrength),
    customColors: sanitizeCustomColors(input.customColors, [...defaults.customColors]),
    customSensitivity: sanitizeSensitivity(input.customSensitivity, defaults.customSensitivity),
    customSpeed: sanitizeSpeed(input.customSpeed, defaults.customSpeed),
    customGlowStrength: sanitizeCustomGlowStrength(input.customGlowStrength ?? input.customGlow, defaults.customGlowStrength)
  };
}
// Liquid Chrome: Border Thickness -> customThickness, Sensitivity ->
// customSensitivity, Motion Style -> customSpeed, Glow -> customGlowStrength.
function sanitizeLiquidChrome(input = {}) {
  const defaults = DEFAULT_SETTINGS.liquidChrome;
  return {
    colorStyle: pick(input.colorStyle, VALID_LIQUID_CHROME_COLOR_STYLES, defaults.colorStyle),
    edgeMode: pick(input.edgeMode, VALID_LIQUID_CHROME_EDGE_MODES, defaults.edgeMode),
    borderThickness: pick(input.borderThickness, VALID_BORDER_THICKNESS, defaults.borderThickness),
    motionStyle: pick(input.motionStyle, VALID_LIQUID_CHROME_MOTION_STYLES, defaults.motionStyle),
    sensitivity: pick(input.sensitivity, VALID_LEVELS, defaults.sensitivity),
    glowStrength: pick(input.glowStrength, VALID_GLOW_STRENGTHS, defaults.glowStrength),
    bodyOpacity: pick(input.bodyOpacity, VALID_LIQUID_CHROME_BODY_OPACITY, defaults.bodyOpacity),
    customColors: sanitizeCustomColors(input.customColors, [...defaults.customColors]),
    customThickness: sanitizeThickness(input.customThickness, defaults.customThickness),
    customSensitivity: sanitizeSensitivity(input.customSensitivity, defaults.customSensitivity),
    customSpeed: sanitizeSpeed(input.customSpeed, defaults.customSpeed),
    customGlowStrength: sanitizeCustomGlowStrength(input.customGlowStrength ?? input.customGlow, defaults.customGlowStrength),
    customBodyOpacity: sanitizeSensitivity(input.customBodyOpacity, defaults.customBodyOpacity)
  };
}
// Bioluminescence: Density -> Density Gap (customGap), Sensitivity ->
// customSensitivity, Motion Style -> customSpeed, Glow -> customGlowStrength.
function sanitizeBioluminescence(input = {}) {
  const defaults = DEFAULT_SETTINGS.bioluminescence;
  return {
    colorStyle: pick(input.colorStyle, VALID_BIOLUMINESCENCE_COLOR_STYLES, defaults.colorStyle),
    edgeMode: pick(input.edgeMode, VALID_BIOLUMINESCENCE_EDGE_MODES, defaults.edgeMode),
    density: pick(input.density, VALID_LEVELS, defaults.density),
    motionStyle: pick(input.motionStyle, VALID_BIOLUMINESCENCE_MOTION_STYLES, defaults.motionStyle),
    sensitivity: pick(input.sensitivity, VALID_LEVELS, defaults.sensitivity),
    glowStrength: pick(input.glowStrength, VALID_GLOW_STRENGTHS, defaults.glowStrength),
    customColors: sanitizeCustomColors(input.customColors, [...defaults.customColors]),
    customGap: sanitizeGap(input.customGap, defaults.customGap),
    customSensitivity: sanitizeSensitivity(input.customSensitivity, defaults.customSensitivity),
    customSpeed: sanitizeSpeed(input.customSpeed, defaults.customSpeed),
    customGlowStrength: sanitizeCustomGlowStrength(input.customGlowStrength ?? input.customGlow, defaults.customGlowStrength)
  };
}
function migrateLegacySettings(input = {}) {
  if (VALID_MAIN_THEMES.has(input.selectedTheme) && !input.edgeFlutter) {
    return input;
  }

  const normalizedInput = { ...input };

  if (normalizedInput.selectedTheme === "edgeFlutter") {
    normalizedInput.selectedTheme = "edgeCrystals";
  }

  if (normalizedInput.edgeFlutter && !normalizedInput.edgeCrystals) {
    normalizedInput.edgeCrystals = normalizedInput.edgeFlutter;
  }

  const hasLegacyFields = (
    normalizedInput.theme !== undefined ||
    normalizedInput.sensitivity !== undefined ||
    normalizedInput.edgeMode !== undefined
  );

  if (VALID_MAIN_THEMES.has(normalizedInput.selectedTheme) || !hasLegacyFields) {
    return normalizedInput;
  }

  const migrated = {
    ...createDefaultSettings(),
    ...normalizedInput
  };
  const legacyTheme = normalizedInput.theme;
  const legacyLevel = legacySensitivityToLevel(normalizedInput.sensitivity);

  migrated.ambientWave.sensitivity = legacyLevel;

  if (VALID_EDGE_MODES.has(normalizedInput.edgeMode)) {
    migrated.ambientWave.edgeMode = normalizedInput.edgeMode;
  }

  if (legacyTheme === "purple" || legacyTheme === "warm") {
    migrated.ambientWave.tone = legacyTheme;
  }

  if (legacyTheme === "rainbow") {
    migrated.selectedTheme = "reactiveBorder";
    migrated.reactiveBorder.intensity = legacyLevel;
  } else if (legacyTheme === "flow") {
    migrated.selectedTheme = "flowBorder";
  } else {
    migrated.selectedTheme = "ambientWave";
    if (legacyTheme === "blue" || legacyTheme === "purple" || legacyTheme === "warm") {
      migrated.ambientWave.tone = legacyTheme;
    }
  }

  return migrated;
}

// Coerces a value to a finite number, accepting numbers as well as numeric
// strings (e.g. "0.4", "20", "2.5"). Returns null when the value cannot be
// interpreted as a finite number, so callers can fall back to a default.
function toFiniteNumber(val) {
  if (typeof val === "number") {
    return Number.isFinite(val) ? val : null;
  }
  if (typeof val === "string" && val.trim() !== "") {
    const num = Number(val);
    return Number.isFinite(num) ? num : null;
  }
  return null;
}

function sanitizeFocusMode(input = {}) {
  const enabled = typeof input.enabled === "boolean" ? input.enabled : DEFAULT_SETTINGS.focusMode.enabled;

  const dimOpacityNum = toFiniteNumber(input.dimOpacity);
  const dimOpacity = dimOpacityNum !== null
    ? Math.max(0, Math.min(1, dimOpacityNum))
    : DEFAULT_SETTINGS.focusMode.dimOpacity;

  const idleTimeoutNum = toFiniteNumber(input.idleTimeout);
  const idleTimeout = idleTimeoutNum !== null
    ? Math.max(1, Math.min(60, idleTimeoutNum))
    : DEFAULT_SETTINGS.focusMode.idleTimeout;

  const transitionDurationNum = toFiniteNumber(input.transitionDuration);
  const transitionDuration = transitionDurationNum !== null
    ? Math.max(0.1, Math.min(10, transitionDurationNum))
    : DEFAULT_SETTINGS.focusMode.transitionDuration;

  return { enabled, dimOpacity, idleTimeout, transitionDuration };
}

function sanitizeColorModulation(input = {}) {
  const enabled = typeof input.enabled === "boolean" ? input.enabled : DEFAULT_SETTINGS.colorModulation.enabled;
  const mode = pick(input.mode, VALID_COLOR_MODULATION_MODES, DEFAULT_SETTINGS.colorModulation.mode);
  const sensitivity = typeof input.sensitivity === "number" && Number.isFinite(input.sensitivity)
    ? Math.max(1.0, Math.min(5.0, input.sensitivity))
    : DEFAULT_SETTINGS.colorModulation.sensitivity;
  const transitionSpeed = typeof input.transitionSpeed === "number" && Number.isFinite(input.transitionSpeed)
    ? Math.max(0.01, Math.min(1.0, input.transitionSpeed))
    : DEFAULT_SETTINGS.colorModulation.transitionSpeed;
  return { enabled, mode, sensitivity, transitionSpeed };
}

function sanitizeDualTheme(input = {}) {
  const safeInput = (input && typeof input === "object") ? input : {};
  const enabled = typeof safeInput.enabled === "boolean" ? safeInput.enabled : DEFAULT_SETTINGS.dualTheme.enabled;
  const secondaryTheme = pick(safeInput.secondaryTheme, VALID_SECONDARY_THEMES, DEFAULT_SETTINGS.dualTheme.secondaryTheme);
  const opacityNum = toFiniteNumber(safeInput.opacity);
  const opacity = opacityNum !== null
    ? Math.max(0.1, Math.min(1.0, opacityNum))
    : DEFAULT_SETTINGS.dualTheme.opacity;

  return { enabled, secondaryTheme, opacity };
}

function sanitizeMultiMonitor(input = {}) {
  const safeInput = (input && typeof input === "object") ? input : {};
  const targetMode = pick(safeInput.targetMode, VALID_MULTI_MONITOR_TARGET_MODES, DEFAULT_SETTINGS.multiMonitor.targetMode);

  let customDisplayIds = DEFAULT_SETTINGS.multiMonitor.customDisplayIds;
  if (Array.isArray(safeInput.customDisplayIds)) {
    customDisplayIds = Object.freeze(
      safeInput.customDisplayIds
        .filter(id => typeof id === "number" || typeof id === "string")
        .map(id => String(id).trim())
        .filter(id => id.length > 0)
    );
  }

  const mirrorMode = typeof safeInput.mirrorMode === "boolean" ? safeInput.mirrorMode : DEFAULT_SETTINGS.multiMonitor.mirrorMode;
  const seamSuppression = typeof safeInput.seamSuppression === "boolean" ? safeInput.seamSuppression : DEFAULT_SETTINGS.multiMonitor.seamSuppression;
  const splitTheme = typeof safeInput.splitTheme === "boolean" ? safeInput.splitTheme : DEFAULT_SETTINGS.multiMonitor.splitTheme;

  return {
    targetMode,
    customDisplayIds,
    mirrorMode,
    seamSuppression,
    splitTheme
  };
}

function sanitizeDesktopLyrics(input = {}) {
  const safeInput = (input && typeof input === "object" && !Array.isArray(input)) ? input : {};
  const defaults = DEFAULT_SETTINGS.desktopLyrics;

  const enabled = typeof safeInput.enabled === "boolean" ? safeInput.enabled : defaults.enabled;
  const style = pick(safeInput.style, VALID_DESKTOP_LYRICS_STYLES, defaults.style);
  const fontStyle = pick(safeInput.fontStyle, VALID_DESKTOP_LYRICS_FONT_STYLES, defaults.fontStyle);
  const position = pick(safeInput.position, VALID_DESKTOP_LYRICS_POSITIONS, defaults.position);
  const colorMode = pick(safeInput.colorMode, VALID_DESKTOP_LYRICS_COLOR_MODES, defaults.colorMode);
  const customColor = isValidHex(safeInput.customColor) ? safeInput.customColor : defaults.customColor;
  const displayMode = pick(safeInput.displayMode, VALID_DESKTOP_LYRICS_DISPLAY_MODES, defaults.displayMode);

  const fontScaleNum = toFiniteNumber(safeInput.fontScale);
  const fontScale = fontScaleNum !== null
    ? Math.round(Math.max(0.65, Math.min(1.8, fontScaleNum)) * 100) / 100
    : defaults.fontScale;

  const opacityNum = toFiniteNumber(safeInput.opacity);
  const opacity = opacityNum !== null
    ? Math.round(Math.max(0.25, Math.min(1.0, opacityNum)) * 100) / 100
    : defaults.opacity;

  const audioReactive = typeof safeInput.audioReactive === "boolean"
    ? safeInput.audioReactive
    : defaults.audioReactive;
  const showTrackInfo = typeof safeInput.showTrackInfo === "boolean"
    ? safeInput.showTrackInfo
    : defaults.showTrackInfo;

  const timingOffsetNum = toFiniteNumber(safeInput.timingOffsetMs);
  const timingOffsetMs = timingOffsetNum !== null
    ? Math.round(Math.max(-3000, Math.min(3000, timingOffsetNum)))
    : defaults.timingOffsetMs;

  const pauseHideNum = toFiniteNumber(safeInput.pauseHideSeconds);
  const pauseHideSeconds = pauseHideNum !== null
    ? Math.round(Math.max(0, Math.min(300, pauseHideNum)))
    : defaults.pauseHideSeconds;

  return {
    enabled,
    style,
    fontStyle,
    position,
    colorMode,
    customColor,
    displayMode,
    fontScale,
    opacity,
    audioReactive,
    showTrackInfo,
    timingOffsetMs,
    pauseHideSeconds
  };
}

function sanitizeShortcuts(input) {
  const safeInput = (input && typeof input === "object") ? input : {};
  const keys = ["togglePause", "toggleHide", "cycleTheme", "toggleLyrics"];

  const shortcuts = {
    togglePause: typeof safeInput.togglePause === "string" ? safeInput.togglePause : DEFAULT_SETTINGS.shortcuts.togglePause,
    toggleHide: typeof safeInput.toggleHide === "string" ? safeInput.toggleHide : DEFAULT_SETTINGS.shortcuts.toggleHide,
    cycleTheme: typeof safeInput.cycleTheme === "string" ? safeInput.cycleTheme : DEFAULT_SETTINGS.shortcuts.cycleTheme,
    toggleLyrics: typeof safeInput.toggleLyrics === "string" ? safeInput.toggleLyrics : DEFAULT_SETTINGS.shortcuts.toggleLyrics
  };

  // Normalize any casing/whitespace variant of "none" (e.g. "none", "NONE",
  // " None ") to the canonical "None" sentinel used to mean "no shortcut
  // assigned". Without this, Electron may try to register the literal
  // string as an accelerator and fail instead of leaving the shortcut unset.
  for (const key of keys) {
    if (typeof shortcuts[key] === "string" && shortcuts[key].trim().toLowerCase() === "none") {
      shortcuts[key] = "None";
    }
  }

  // Resolve duplicates by resetting subsequent duplicate actions to "None"
  const seen = new Set();
  for (const key of keys) {
    const val = shortcuts[key];
    if (val && val !== "None") {
      const normalized = val.toLowerCase().replace(/\s+/g, "");
      if (seen.has(normalized)) {
        shortcuts[key] = "None";
      } else {
        seen.add(normalized);
      }
    }
  }

  return shortcuts;
}

function sanitizeSettings(input = {}) {
  const source = migrateLegacySettings(input);

  const customColors = sanitizeCustomColors(source.customColors, DEFAULT_SETTINGS.customColors);

  return {
    onboardingSeen: typeof source.onboardingSeen === "boolean" ? source.onboardingSeen : DEFAULT_SETTINGS.onboardingSeen,
    launchOnStartup: typeof source.launchOnStartup === "boolean" ? source.launchOnStartup : DEFAULT_SETTINGS.launchOnStartup,
    alwaysOnTop: typeof source.alwaysOnTop === "boolean" ? source.alwaysOnTop : DEFAULT_SETTINGS.alwaysOnTop,
    selectedTheme: pick(source.selectedTheme, VALID_MAIN_THEMES, DEFAULT_SETTINGS.selectedTheme),
    colorMode: pick(source.colorMode, VALID_COLOR_MODES, DEFAULT_SETTINGS.colorMode),
    customColors: customColors,
    wallpaperColors: sanitizeCustomColors(source.wallpaperColors, undefined),
    themeAutomation: sanitizeThemeAutomation(source.themeAutomation),
    shortcuts: sanitizeShortcuts(source.shortcuts),
    performanceMode: pick(source.performanceMode, VALID_PERFORMANCE_MODES, DEFAULT_SETTINGS.performanceMode),
    fpsLimit: pick(source.fpsLimit, VALID_FPS_LIMITS, DEFAULT_SETTINGS.fpsLimit),
    focusMode: sanitizeFocusMode(source.focusMode),
    dualTheme: sanitizeDualTheme(source.dualTheme),
    desktopLyrics: sanitizeDesktopLyrics(source.desktopLyrics),
    multiMonitor: sanitizeMultiMonitor(source.multiMonitor),
    colorModulation: sanitizeColorModulation(source.colorModulation),
    ambientWave: sanitizeAmbientWave(source.ambientWave),
    reactiveBorder: sanitizeReactiveBorder(source.reactiveBorder),
    flowBorder: sanitizeFlowBorder(source.flowBorder),
    sideBars: sanitizeSideBars(source.sideBars),
    crimsonDusk: sanitizeCrimsonDusk(source.crimsonDusk),
    flatRipples: sanitizeFlatRipples(source.flatRipples),
    dotParticles: sanitizeDotParticles(source.dotParticles),
    rippleFlow: sanitizeRippleFlow(source.rippleFlow),
    snowBubbleParticles: sanitizeSnowBubbleParticles(source.snowBubbleParticles),
    edgeCrystals: sanitizeEdgeCrystals(source.edgeCrystals),
    sideBraids: sanitizeSideBraids(source.sideBraids),
    auroraDrift: sanitizeAuroraDrift(source.auroraDrift),
    synthwaveHorizon: sanitizeSynthwaveHorizon(source.synthwaveHorizon),
    patronusMist: sanitizePatronusMist(source.patronusMist),
    bloodlines: sanitizeBloodlines(source.bloodlines),
    polaris: sanitizePolaris(source.polaris),
    frostbite: sanitizeFrostbite(source.frostbite),
    eventHorizon: sanitizeEventHorizon(source.eventHorizon),
    liquidChrome: sanitizeLiquidChrome(source.liquidChrome),
    bioluminescence: sanitizeBioluminescence(source.bioluminescence)
  };
}

// Validates a theme profile name. Rejects non-strings, empty/overlong names,
// reserved keys that could shadow Object.prototype (__proto__, constructor,
// prototype), and any characters outside the safe allow-list.
function isValidProfileName(name) {
  return typeof name === "string" &&
    name.length > 0 &&
    name.length <= MAX_PROFILE_NAME_LENGTH &&
    !RESERVED_PROFILE_NAMES.has(name) &&
    VALID_PROFILE_NAME_PATTERN.test(name);
}

// Sanitizes a saved/imported theme-profiles map: drops entries with invalid
// or unsafe names, drops entries whose value isn't a plain object, and runs
// each remaining profile's settings through sanitizeSettings so corrupted or
// hand-edited data can never reach the renderer.
function sanitizeProfiles(profiles) {
  if (profiles === null || typeof profiles !== "object" || Array.isArray(profiles)) {
    return {};
  }

  const safeProfiles = {};
  for (const name of Object.keys(profiles)) {
    if (!isValidProfileName(name)) {
      continue;
    }

    const profile = profiles[name];
    if (profile === null || typeof profile !== "object" || Array.isArray(profile)) {
      continue;
    }

    safeProfiles[name] = sanitizeSettings(profile);
  }

  return safeProfiles;
}

function createSettingsStore(userDataPath) {
  const settingsPath = path.join(userDataPath, "settings.json");
  const profilesPath = path.join(userDataPath, "themeProfiles.json");

  function load() {
    try {
      if (!fs.existsSync(settingsPath)) {
        return createDefaultSettings();
      }

      const fileContent = fs.readFileSync(settingsPath, "utf8");
      const parsed = JSON.parse(fileContent);
      const settings = sanitizeSettings(parsed);

      // Existing installs before onboarding: do not show the welcome overlay on update.
      if (parsed.onboardingSeen === undefined) {
        settings.onboardingSeen = true;
      }

      return settings;
    } catch (_error) {
      console.error("[Paraline] Failed to load settings from:", settingsPath, _error);

      try {
        if (fs.existsSync(settingsPath)) {
          let backupPath = settingsPath + ".bak";
          if (fs.existsSync(backupPath)) {
            backupPath = `${settingsPath}.${Date.now()}.bak`;
          }
          fs.renameSync(settingsPath, backupPath);
          console.log(`[Paraline] Corrupted settings backed up to: ${backupPath}`);
        }
      } catch (backupError) {
        console.error("[Paraline] Failed to backup corrupted settings:", backupError);
      }

      try {
        const { app, dialog, Notification } = require("electron");
        if (app && app.isReady()) {
          // Show dialog warning to user. Use the async dialog.showMessageBox()
          // so startup is never blocked by a synchronous modal on headless
          // systems or automated environments.
          dialog.showMessageBox({
            type: "warning",
            title: "Settings Reset to Defaults",
            message: "Paraline detected a corrupted settings file. Your settings have been reset to defaults.",
            detail: `The corrupted file has been backed up, and default settings have been loaded.\n\nError details:\n${_error.message}`,
            buttons: ["OK"]
          });

          // Show tray/system notification
          if (Notification.isSupported()) {
            new Notification({
              title: "Settings Reset to Defaults",
              body: "A corrupted settings file was detected. Defaults have been applied."
            }).show();
          }
        }
      } catch (notifyError) {
        console.error("[Paraline] Failed to notify user about settings corruption:", notifyError);
      }

      return createDefaultSettings();
    }
  }

  function save(settings) {
    const cleanSettings = sanitizeSettings(settings);
    fs.mkdirSync(path.dirname(settingsPath), { recursive: true });
    fs.writeFileSync(settingsPath, JSON.stringify(cleanSettings, null, 2));
    return cleanSettings;
  }
  function loadProfiles() {
    try {
      if (!fs.existsSync(profilesPath)) {
        return {};
      }

      const fileContent = fs.readFileSync(profilesPath, "utf8");
      const parsed = JSON.parse(fileContent);
      // JSON.parse can return null, arrays, or primitives. Guard against any
      // non-plain-object result so callers always receive a key-value map.
      if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
        return {};
      }

      // The file can be hand-edited outside the app, so treat its contents
      // as untrusted input: drop unsafe/invalid profile names (e.g.
      // "__proto__", names with disallowed characters) and sanitize every
      // remaining profile's settings before they reach the renderer.
      return sanitizeProfiles(parsed);
    } catch (_error) {
      return {};
    }
  }

  function saveProfiles(profiles) {
    fs.mkdirSync(path.dirname(profilesPath), { recursive: true });

    fs.writeFileSync(
      profilesPath,
      JSON.stringify(profiles, null, 2)
    );

    return profiles;
  }

  return {
    load,
    save,
    loadProfiles,
    saveProfiles,
    path: settingsPath,
    profilesPath
  };
}

module.exports = {
  DEFAULT_SETTINGS,
  createDefaultSettings,
  createThemeDefaults,
  createSettingsStore,
  sanitizeSettings,
  sanitizeProfiles,
  isValidProfileName
};