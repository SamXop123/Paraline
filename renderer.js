const canvas = document.getElementById("visualizer");
const context = canvas.getContext("2d");

let currentLayerOpacity = 1.0;
const methodCache = new Map();

const layerContext = new Proxy(context, {
  get(target, prop) {
    const val = target[prop];
    if (typeof val === "function") {
      let bound = methodCache.get(prop);
      if (!bound) {
        bound = val.bind(target);
        methodCache.set(prop, bound);
      }
      return bound;
    }
    return val;
  },
  set(target, prop, value) {
    if (prop === "globalAlpha") {
      target.globalAlpha = Math.max(0, Math.min(1, value * currentLayerOpacity));
      return true;
    }
    target[prop] = value;
    return true;
  }
});

const {
  TRANSPARENT_HAZE,
  clamp01
} = window.ParalineShared;

const {
  getAmbientTonePalette,
  getAmbientSensitivityMultiplier,
  drawAmbientWave
} = window.ParalineAmbientWave;

const {
  getReactiveInputMultiplier,
  drawReactiveBorder
} = window.ParalineReactiveBorder;

const {
  getFlowAudioMultiplier,
  getFlowDirectionValue,
  getFlowSpeedProfile,
  drawFlowBorder
} = window.ParalineFlowBorder;

const {
  getSideBarsAudioMultiplier,
  drawSideBars
} = window.ParalineSideBars;
const {
  getCrimsonInputMultiplier,
  drawCrimsonDusk
} = window.ParalineCrimsonDusk;

const {
  getFlatRipplesAudioMultiplier,
  drawFlatRipples
} = window.ParalineFlatRipples;

const {
  getDotParticlesAudioMultiplier,
  drawDotParticles
} = window.ParalineDotParticles;

const {
  getRippleFlowAudioMultiplier,
  drawRippleFlow
} = window.ParalineRippleFlow;

const {
  getSnowBubbleAudioMultiplier,
  drawSnowBubbleParticles
} = window.ParalineSnowBubbleParticles;

const {
  getEdgeCrystalsAudioMultiplier,
  drawEdgeCrystals
} = window.ParalineEdgeCrystals;

const {
  getSideBraidsAudioMultiplier,
  drawSideBraids
} = window.ParalineSideBraids;

const {
  getAuroraDriftAudioMultiplier,
  drawAuroraDrift
} = window.ParalineAuroraDrift;

const {
  getSynthwaveHorizonAudioMultiplier,
  drawSynthwaveHorizon
} = window.ParalineSynthwaveHorizon || {};

const {
  getPatronusMistAudioMultiplier,
  drawPatronusMist
} = window.ParalinePatronusMist || {};

const {
  getBloodlinesAudioMultiplier,
  drawBloodlines
} = window.ParalineBloodlines || {};

const {
  getPolarisAudioMultiplier,
  drawPolaris
} = window.ParalinePolaris || {};

const {
  getFrostbiteAudioMultiplier,
  drawFrostbite
} = window.ParalineFrostbite || {};
const {
  getEventHorizonAudioMultiplier,
  drawEventHorizon
} = window.ParalineEventHorizon || {};
const {
  getLiquidChromeAudioMultiplier,
  drawLiquidChrome
} = window.ParalineLiquidChrome || {};
const {
  getBioluminescenceAudioMultiplier,
  drawBioluminescence
} = window.ParalineBioluminescence || {};

const TARGET_FPS = 36;
const FRAME_INTERVAL = 1000 / TARGET_FPS;
const FLOW_TARGET_FPS = 60;
const FLOW_FRAME_INTERVAL = 1000 / FLOW_TARGET_FPS;
const PARTICLE_TARGET_FPS = 48;
const PARTICLE_FRAME_INTERVAL = 1000 / PARTICLE_TARGET_FPS;
const MAX_DEVICE_SCALE = 1.25;
const BALANCED_DEVICE_SCALE = 1.1;
// Frames slower than this are paced with a timer so Chromium does not wake at
// the display refresh rate just to skip frames.
const PACED_FRAME_THRESHOLD = 18;
const PACED_FRAME_MARGIN = 2;
// While paused and the last frame is already on screen, poll at this rate.
const PAUSED_IDLE_INTERVAL = 250;

let width = 0;
let height = 0;
let deviceScale = 1;
let time = 0;
let smoothedLevel = 0.24;
let incomingLevel = 0.24;
let primarySmoothedLevel = 0.24;
let secondarySmoothedLevel = 0.24;
let primaryIncomingLevel = 0.24;
let secondaryIncomingLevel = 0.24;

// Per-band levels { bass, mids, highs } in [0, 1], scaled by each layer's theme
// audio multiplier like the overall level. The helper sends measured bands; for
// other sources (simulated fallback, older helpers, Linux) they are estimated
// from the overall level using a typical music balance.
const DERIVED_BAND_RATIOS = { bass: 0.85, mids: 0.7, highs: 0.45 };
let lastPayloadBands = null;
let primaryIncomingBands = { bass: 0.2, mids: 0.17, highs: 0.11 };
let secondaryIncomingBands = { ...primaryIncomingBands };
let primaryBands = { ...primaryIncomingBands };
let secondaryBands = { ...primaryIncomingBands };
let latestSource = "waiting";
let bridgeMode = "unknown";
let bridgeReason = "Waiting for bridge status...";
let lastPayloadValue = 0.24;
let debugPanel;
let lastDebugPaintAt = 0;
let lastFrameAt = 0;
let lastActiveFrameInterval = 0;
let pausedFrameSettled = false;
let edgeGradient;
let flowTravelDistance = 0;
let dynamicHue = 200;
let targetBeatHue = 200;
let beatDetectorAverage = 0.1;
let lastBeatTime = 0;
const BEAT_COOLDOWN_MS = 250;
let visualizerState = {
  selectedTheme: "ambientWave",
  colorMode: "manual",
  performanceMode: "balanced",
  fpsLimit: "default",
  systemAppearance: "dark",
  systemAccentColor: "#4facfe",
  ambientWave: {
    tone: "blue",
    sensitivity: "medium",
    edgeMode: "bottom",
    glowStrength: "medium"
  },
  reactiveBorder: {
    colorStyle: "rainbow",
    intensity: "medium",
    borderThickness: "thin",
    glowStrength: "medium"
  },
  flowBorder: {
    direction: "clockwise",
    speedMode: "balanced",
    segmentLength: "medium",
    borderThickness: "medium",
    glowStrength: "medium",
    colorStyle: "rainbow"
  },
  sideBars: {
    colorStyle: "multicolor",
    barThickness: "thick",
    sensitivity: "medium",
    barDensity: "medium"
  },
  crimsonDusk: {
    barMode: "bottom",
    barThickness: "medium",
    barCount: "medium",
    glowStrength: "medium",
    sensitivity: "medium",
    filmGrain: "off"
  },
  flatRipples: {
    mode: "sideRipples",
    intensity: "medium",
    colorStyle: "blue",
    speed: "calm"
  },
  dotParticles: {
    density: "medium",
    motionStyle: "balanced",
    directionBehavior: "beatReactive",
    glowStrength: "medium"
  },
  rippleFlow: {
    mode: "sideRipples",
    intensity: "medium",
    sensitivity: "medium",
    colorStyle: "blue"
  },
  snowBubbleParticles: {
    fallArea: "middle",
    density: "medium",
    motionStyle: "balanced",
    glowStrength: "medium",
    particleSize: "medium"
  },
  edgeCrystals: {
    flutterStyle: "balanced",
    density: "medium",
    glowStrength: "medium",
    colorStyle: "blue",
    edgeMode: "both"
  },
  sideBraids: {
    braidDensity: "medium",
    motionStyle: "balanced",
    glowStrength: "medium",
    braidWidth: "medium",
    colorStyle: "cyanPink",
    flowDirection: "topDown"
  },
  auroraDrift: {
    auroraStyle: "cinematic",
    intensity: "balanced",
    height: "medium",
    glowStrength: "medium",
    motionSpeed: "balanced",
    colorPalette: "cyanViolet",
    audioReactivity: "balanced",
    softness: "smooth",
    layerDensity: "balanced",
    gradientStops: [
      { pos: 0.0, color: "#00e5ff" },
      { pos: 0.35, color: "#0077ff" },
      { pos: 0.7, color: "#7f00ff" },
      { pos: 1.0, color: "#ff007f" }
    ],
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
  },
  synthwaveHorizon: {
    colorStyle: "outrun",
    speed: "balanced",
    horizonHeight: "medium",
    sunPulse: "on",
    glowStrength: "medium"
  },
  patronusMist: {
    colorStyle: "silver",
    edgeMode: "bottom",
    density: "medium",
    sensitivity: "medium",
    motionStyle: "balanced",
    glowStrength: "medium",
    customColors: ["#f8fbff", "#bae6fd", "#60a5fa"],
    customGap: 7,
    customSensitivity: 30,
    customSpeed: 30,
    customGlowStrength: 30
  },
  bloodlines: {
    colorStyle: "bloodline",
    edgeMode: "bottom",
    density: "medium",
    motionStyle: "balanced",
    sensitivity: "medium",
    glowStrength: "medium",
    customColors: ["#580c17", "#be123c", "#f59e0b"],
    customGap: 7,
    customSensitivity: 30,
    customSpeed: 30,
    customGlowStrength: 30
  },
  polaris: {
    colorStyle: "polar",
    intensity: "medium",
    density: "medium",
    motionStyle: "balanced",
    frostParticles: "subtle",
    customColors: ["#1e3a8a", "#38bdf8", "#e0f2fe"],
    customGap: 7,
    customSensitivity: 30,
    customSpeed: 30
  },
  frostbite: {
    colorStyle: "glacier",
    density: "medium",
    expansion: "balanced",
    reach: "medium",
    glowStrength: "medium",
    sensitivity: "medium",
    customColors: ["#4f8fc6", "#8fd0f5", "#eef9ff"],
    customGap: 7,
    customSensitivity: 30,
    customGlowStrength: 30
  },
  eventHorizon: {
    colorStyle: "gargantua",
    edgeMode: "bottom",
    horizonScale: "medium",
    sensitivity: "medium",
    motionStyle: "balanced",
    glowStrength: "medium",
    customColors: ["#fff7ed", "#f59e0b", "#ea580c"],
    customSensitivity: 30,
    customSpeed: 30,
    customGlowStrength: 30
  },
  liquidChrome: {
    colorStyle: "iridescent",
    edgeMode: "bottom",
    borderThickness: "medium",
    motionStyle: "balanced",
    sensitivity: "medium",
    glowStrength: "medium",
    bodyOpacity: "soft",
    customColors: ["#f8fafc", "#67e8f9", "#c084fc"],
    customThickness: 4,
    customSensitivity: 30,
    customSpeed: 30,
    customGlowStrength: 30,
    customBodyOpacity: 30
  },
  bioluminescence: {
    colorStyle: "abyssal",
    edgeMode: "bottom",
    density: "medium",
    motionStyle: "balanced",
    sensitivity: "medium",
    glowStrength: "medium",
    customColors: ["#ecfeff", "#2dd4bf", "#4f46e5"],
    customGap: 7,
    customSensitivity: 30,
    customSpeed: 30,
    customGlowStrength: 30
  },
  colorModulation: {
    enabled: false,
    mode: "amplitude",
    sensitivity: 1.3,
    transitionSpeed: 0.1
  },
  dualTheme: {
    enabled: false,
    secondaryTheme: "none",
    opacity: 0.7
  },
  multiMonitor: {
    targetMode: "all",
    customDisplayIds: [],
    mirrorMode: false,
    seamSuppression: false,
    splitTheme: false
  },
  displayContext: {
    isMirrored: false,
    suppressedEdges: { left: false, right: false, top: false, bottom: false },
    assignedTheme: null
  },
  paused: false
};

const params = new URLSearchParams(window.location.search);
const debugEnabled = params.get("debug") === "1";

// Cleanup tracking variables
let debugIntervalId = null;
let resizeHandler = null;

const ADAPTIVE_FALLBACK_ACCENT = "#4facfe";
const ADAPTIVE_TRANSITION_RATE = 0.14;

let adaptivePaletteState = {
  current: [],
  target: [],
  key: ""
};

function normalizeHexColor(color, fallback = ADAPTIVE_FALLBACK_ACCENT) {
  if (typeof color !== "string") {
    return fallback;
  }

  const normalized = color.trim().replace(/^#/, "");

  if (normalized.length === 8) {
    return `#${normalized.slice(0, 6)}`;
  }

  if (normalized.length === 6) {
    return `#${normalized}`;
  }

  return fallback;
}

function hexToRgbTriplet(hexColor) {
  const normalized = normalizeHexColor(hexColor).slice(1);
  return [
    Number.parseInt(normalized.slice(0, 2), 16),
    Number.parseInt(normalized.slice(2, 4), 16),
    Number.parseInt(normalized.slice(4, 6), 16)
  ];
}

function mixChannel(a, b, amount) {
  return a + (b - a) * amount;
}

function mixRgb(colorA, colorB, amount) {
  return colorA.map((channel, index) => mixChannel(channel, colorB[index], amount));
}

function shiftRgb(color, amount) {
  const anchor = amount >= 0 ? [255, 255, 255] : [0, 0, 0];
  return mixRgb(color, anchor, Math.min(1, Math.abs(amount)));
}

function rgbToHex(color) {
  return `#${color.map((channel) => Math.max(0, Math.min(255, Math.round(channel))).toString(16).padStart(2, "0")).join("")}`;
}

function clonePalette(palette) {
  return palette.map((color) => [ ...color ]);
}

function buildAdaptivePalette(themeId) {
  const appearance = visualizerState.systemAppearance === "light" ? "light" : "dark";
  const accent = hexToRgbTriplet(visualizerState.systemAccentColor || ADAPTIVE_FALLBACK_ACCENT);

  if (themeId === "ambientWave") {
    return appearance === "dark"
      ? [shiftRgb(accent, -0.24), shiftRgb(accent, 0.08), shiftRgb(accent, 0.36)]
      : [shiftRgb(accent, -0.34), shiftRgb(accent, -0.04), shiftRgb(accent, 0.18)];
  }

  if (themeId === "reactiveBorder" || themeId === "flowBorder") {
    return appearance === "dark"
      ? [shiftRgb(accent, -0.2), accent, shiftRgb(accent, 0.42)]
      : [shiftRgb(accent, -0.32), shiftRgb(accent, -0.06), shiftRgb(accent, 0.28)];
  }

  if (themeId === "sideBars" || themeId === "sideBraids") {
    return appearance === "dark"
      ? [shiftRgb(accent, 0.22), accent, shiftRgb(accent, 0.48)]
      : [shiftRgb(accent, -0.24), shiftRgb(accent, 0.06), shiftRgb(accent, 0.24)];
  }

  if (themeId === "edgeCrystals") {
    return appearance === "dark"
      ? [shiftRgb(accent, -0.12), shiftRgb(accent, 0.18), shiftRgb(accent, 0.5)]
      : [shiftRgb(accent, -0.22), shiftRgb(accent, 0.08), shiftRgb(accent, 0.3)];
  }

  if (themeId === "flatRipples" || themeId === "rippleFlow") {
    return appearance === "dark"
      ? [shiftRgb(accent, -0.18), accent, shiftRgb(accent, 0.28)]
      : [shiftRgb(accent, -0.3), shiftRgb(accent, -0.02), shiftRgb(accent, 0.18)];
  }

  if (themeId === "dotParticles" || themeId === "snowBubbleParticles") {
    return appearance === "dark"
      ? [shiftRgb(accent, -0.3), shiftRgb(accent, 0.04), shiftRgb(accent, 0.34)]
      : [shiftRgb(accent, -0.38), shiftRgb(accent, -0.08), shiftRgb(accent, 0.2)];
  }

  return appearance === "dark"
    ? [shiftRgb(accent, -0.22), accent, shiftRgb(accent, 0.38)]
    : [shiftRgb(accent, -0.3), shiftRgb(accent, -0.02), shiftRgb(accent, 0.2)];
}

function getActiveMainTheme() {
  const isSplitThemeActive = Boolean(
    visualizerState.multiMonitor?.splitTheme &&
    visualizerState.displayContext?.assignedTheme
  );
  return isSplitThemeActive
    ? visualizerState.displayContext.assignedTheme
    : visualizerState.selectedTheme;
}

function syncAdaptivePaletteTarget() {
  const activeTheme = getActiveMainTheme();

  if (visualizerState.colorMode === "wallpaper") {
    const colors = visualizerState.wallpaperColors || ["#00f2fe", "#4facfe", "#8ee2ff"];
    const paletteKey = [
      "wallpaper",
      activeTheme,
      ...colors
    ].join(":");

    if (adaptivePaletteState.key === paletteKey) {
      return false;
    }

    adaptivePaletteState.key = paletteKey;
    adaptivePaletteState.target = colors.map(hexToRgbTriplet);

    if (!adaptivePaletteState.current.length) {
      adaptivePaletteState.current = clonePalette(adaptivePaletteState.target);
    }

    return true;
  }

  const paletteKey = [
    activeTheme,
    visualizerState.systemAppearance,
    normalizeHexColor(visualizerState.systemAccentColor || ADAPTIVE_FALLBACK_ACCENT)
  ].join(":");

  if (adaptivePaletteState.key === paletteKey) {
    return false;
  }

  adaptivePaletteState.key = paletteKey;
  adaptivePaletteState.target = buildAdaptivePalette(activeTheme);

  if (!adaptivePaletteState.current.length) {
    adaptivePaletteState.current = clonePalette(adaptivePaletteState.target);
  }

  return true;
}

function stepAdaptivePalette() {
  if (visualizerState.colorMode !== "adaptive" && visualizerState.colorMode !== "wallpaper") {
    return false;
  }

  let paletteChanged = syncAdaptivePaletteTarget();

  if (!adaptivePaletteState.current.length) {
    adaptivePaletteState.current = clonePalette(adaptivePaletteState.target);
    return true;
  }

  adaptivePaletteState.current = adaptivePaletteState.current.map((currentColor, colorIndex) => {
    const targetColor = adaptivePaletteState.target[colorIndex] || currentColor;

    return currentColor.map((channel, channelIndex) => {
      const nextChannel = mixChannel(channel, targetColor[channelIndex], ADAPTIVE_TRANSITION_RATE);

      if (Math.abs(nextChannel - channel) > 0.25) {
        paletteChanged = true;
      }

      return nextChannel;
    });
  });

  return paletteChanged;
}

// Resolved theme settings and the adaptive hex palette only change when
// applySettings() runs or the adaptive palette steps, so they are cached until
// one of those happens instead of being rebuilt on every call.
const resolvedSettingsCache = new Map();
let adaptivePaletteHexCache = null;

function invalidateResolvedSettings() {
  resolvedSettingsCache.clear();
  adaptivePaletteHexCache = null;
}

function getAdaptivePaletteHex() {
  if (adaptivePaletteHexCache) {
    return adaptivePaletteHexCache;
  }

  syncAdaptivePaletteTarget();

  if (!adaptivePaletteState.current.length) {
    adaptivePaletteState.current = clonePalette(adaptivePaletteState.target);
  }

  adaptivePaletteHexCache = adaptivePaletteState.current.map(rgbToHex);
  return adaptivePaletteHexCache;
}

function getResolvedThemeSettings(themeId, rawSettings) {
  let resolved = resolvedSettingsCache.get(themeId);
  if (!resolved) {
    resolved = buildResolvedThemeSettings(themeId, rawSettings);
    resolvedSettingsCache.set(themeId, resolved);
  }
  return resolved;
}

function buildResolvedThemeSettings(themeId, rawSettings) {
  const displayCtx = visualizerState.displayContext || {};
  let settings = {
    ...rawSettings,
    isMirrored: displayCtx.isMirrored || false,
    suppressedEdges: displayCtx.suppressedEdges || { left: false, right: false, top: false, bottom: false },
    panoramic: displayCtx.panoramic || null
  };

  if (visualizerState.colorMode !== "adaptive" && visualizerState.colorMode !== "wallpaper") {
    return settings;
  }

  const resolvedColors = getAdaptivePaletteHex();

  if (themeId === "ambientWave") {
    return {
      ...settings,
      tone: "custom",
      customColors: resolvedColors
    };
  }

  if (["reactiveBorder", "flowBorder", "sideBars", "flatRipples", "rippleFlow", "edgeCrystals", "sideBraids", "synthwaveHorizon", "patronusMist", "bloodlines", "polaris", "frostbite", "eventHorizon", "liquidChrome", "bioluminescence"].includes(themeId)) {
    return {
      ...settings,
      colorStyle: "custom",
      customColors: resolvedColors
    };
  }

  if (themeId === "dotParticles" || themeId === "snowBubbleParticles") {
    return {
      ...settings,
      customColors: resolvedColors
    };
  }

  if (themeId === "auroraDrift") {
    return {
      ...settings,
      gradientStops: [
        { pos: 0.0, color: resolvedColors[0] },
        { pos: 0.5, color: resolvedColors[1] },
        { pos: 1.0, color: resolvedColors[2] }
      ]
    };
  }

  return settings;
}

function getAmbientWaveSettings() {
  return getResolvedThemeSettings("ambientWave", visualizerState.ambientWave || {});
}

function getReactiveBorderSettings() {
  return getResolvedThemeSettings("reactiveBorder", visualizerState.reactiveBorder || {});
}

function getFlowBorderSettings() {
  return getResolvedThemeSettings("flowBorder", visualizerState.flowBorder || {});
}

function getSideBarsSettings() {
  return getResolvedThemeSettings("sideBars", visualizerState.sideBars || {});
}
function getCrimsonDuskSettings() {
  return getResolvedThemeSettings("crimsonDusk", visualizerState.crimsonDusk || {});
}

function getFlatRipplesSettings() {
  return getResolvedThemeSettings("flatRipples", visualizerState.flatRipples || {});
}

function getDotParticlesSettings() {
  return getResolvedThemeSettings("dotParticles", visualizerState.dotParticles || {});
}

function getRippleFlowSettings() {
  return getResolvedThemeSettings("rippleFlow", visualizerState.rippleFlow || {});
}

function getSnowBubbleParticlesSettings() {
  return getResolvedThemeSettings("snowBubbleParticles", visualizerState.snowBubbleParticles || {});
}

function getEdgeCrystalsSettings() {
  return getResolvedThemeSettings("edgeCrystals", visualizerState.edgeCrystals || {});
}

function getSideBraidsSettings() {
  return getResolvedThemeSettings("sideBraids", visualizerState.sideBraids || {});
}

function getAuroraDriftSettings() {
  return getResolvedThemeSettings("auroraDrift", visualizerState.auroraDrift || {});
}

function getSynthwaveHorizonSettings() {
  return getResolvedThemeSettings("synthwaveHorizon", visualizerState.synthwaveHorizon || {});
}

function getPatronusMistSettings() {
  return getResolvedThemeSettings("patronusMist", visualizerState.patronusMist || {});
}

function getBloodlinesSettings() {
  return getResolvedThemeSettings("bloodlines", visualizerState.bloodlines || {});
}

function getPolarisSettings() {
  return getResolvedThemeSettings("polaris", visualizerState.polaris || {});
}

function getFrostbiteSettings() {
  return getResolvedThemeSettings("frostbite", visualizerState.frostbite || {});
}
function getEventHorizonSettings() {
  return getResolvedThemeSettings("eventHorizon", visualizerState.eventHorizon || {});
}
function getLiquidChromeSettings() {
  return getResolvedThemeSettings("liquidChrome", visualizerState.liquidChrome || {});
}
function getBioluminescenceSettings() {
  return getResolvedThemeSettings("bioluminescence", visualizerState.bioluminescence || {});
}

function getThemeAudioMultiplier(themeId) {
  if (themeId === "reactiveBorder") {
    return getReactiveInputMultiplier(getReactiveBorderSettings());
  }
  if (themeId === "flowBorder") {
    return getFlowAudioMultiplier(getFlowBorderSettings());
  }
  if (themeId === "sideBars") {
    return getSideBarsAudioMultiplier(getSideBarsSettings());
  }
  if (themeId === "crimsonDusk") {
    return getCrimsonInputMultiplier(getCrimsonDuskSettings());
  }
  if (themeId === "flatRipples") {
    return getFlatRipplesAudioMultiplier(getFlatRipplesSettings());
  }
  if (themeId === "dotParticles") {
    return getDotParticlesAudioMultiplier(getDotParticlesSettings());
  }
  if (themeId === "rippleFlow") {
    return getRippleFlowAudioMultiplier(getRippleFlowSettings());
  }
  if (themeId === "snowBubbleParticles") {
    return getSnowBubbleAudioMultiplier(getSnowBubbleParticlesSettings());
  }
  if (themeId === "edgeCrystals") {
    return getEdgeCrystalsAudioMultiplier(getEdgeCrystalsSettings());
  }
  if (themeId === "sideBraids") {
    return getSideBraidsAudioMultiplier(getSideBraidsSettings());
  }
  if (themeId === "auroraDrift") {
    return getAuroraDriftAudioMultiplier(getAuroraDriftSettings());
  }
  if (themeId === "synthwaveHorizon") {
    return getSynthwaveHorizonAudioMultiplier(getSynthwaveHorizonSettings());
  }
  if (themeId === "patronusMist" && getPatronusMistAudioMultiplier) {
    return getPatronusMistAudioMultiplier(getPatronusMistSettings());
  }
  if (themeId === "bloodlines" && getBloodlinesAudioMultiplier) {
    return getBloodlinesAudioMultiplier(getBloodlinesSettings());
  }
  if (themeId === "polaris" && getPolarisAudioMultiplier) {
    return getPolarisAudioMultiplier(getPolarisSettings());
  }
  if (themeId === "frostbite" && getFrostbiteAudioMultiplier) {
    return getFrostbiteAudioMultiplier(getFrostbiteSettings());
  }
  if (themeId === "eventHorizon" && getEventHorizonAudioMultiplier) {
    return getEventHorizonAudioMultiplier(getEventHorizonSettings());
  }
  if (themeId === "liquidChrome" && getLiquidChromeAudioMultiplier) {
    return getLiquidChromeAudioMultiplier(getLiquidChromeSettings());
  }
  if (themeId === "bioluminescence" && getBioluminescenceAudioMultiplier) {
    return getBioluminescenceAudioMultiplier(getBioluminescenceSettings());
  }
  return getAmbientSensitivityMultiplier(getAmbientWaveSettings());
}

function recalculateIncomingLevels() {
  const activeTheme = getActiveMainTheme();
  const primaryMult = getThemeAudioMultiplier(activeTheme);
  primaryIncomingLevel = latestSource === "helper"
    ? clamp01(lastPayloadValue * primaryMult)
    : clamp01(lastPayloadValue);

  const isSplitThemeActive = Boolean(
    visualizerState.multiMonitor?.splitTheme &&
    visualizerState.displayContext?.assignedTheme
  );

  const dual = visualizerState.dualTheme;
  const isDualThemeActive = !isSplitThemeActive &&
    dual &&
    dual.enabled &&
    dual.secondaryTheme &&
    dual.secondaryTheme !== "none" &&
    dual.secondaryTheme !== activeTheme;

  let secondaryMult = primaryMult;
  if (isDualThemeActive) {
    secondaryMult = getThemeAudioMultiplier(dual.secondaryTheme);
    secondaryIncomingLevel = latestSource === "helper"
      ? clamp01(lastPayloadValue * secondaryMult)
      : clamp01(lastPayloadValue);
  } else {
    secondaryIncomingLevel = primaryIncomingLevel;
  }

  incomingLevel = primaryIncomingLevel;

  // Measured bands get the same per-theme multiplier as the level. Without
  // them, the estimate tracks each layer's scaled incoming level.
  if (latestSource === "helper" && lastPayloadBands) {
    primaryIncomingBands = scaleBands(lastPayloadBands, primaryMult);
    secondaryIncomingBands = isDualThemeActive
      ? scaleBands(lastPayloadBands, secondaryMult)
      : primaryIncomingBands;
  } else {
    primaryIncomingBands = deriveBands(primaryIncomingLevel);
    secondaryIncomingBands = isDualThemeActive ? deriveBands(secondaryIncomingLevel) : primaryIncomingBands;
  }
}

function getActiveAudioMultiplier() {
  return getThemeAudioMultiplier(getActiveMainTheme());
}

function rebuildCachedPaint() {
  const activeTheme = getActiveMainTheme();
  const isSplitThemeActive = Boolean(
    visualizerState.multiMonitor?.splitTheme &&
    visualizerState.displayContext?.assignedTheme
  );
  const isAmbient = activeTheme === "ambientWave" ||
    (!isSplitThemeActive && visualizerState.dualTheme?.enabled && visualizerState.dualTheme?.secondaryTheme === "ambientWave");
  const theme = isAmbient
    ? getAmbientTonePalette(getAmbientWaveSettings())
    : TRANSPARENT_HAZE;

  edgeGradient = context.createLinearGradient(0, 0, 0, height);
  edgeGradient.addColorStop(0, theme.hazeTop);
  edgeGradient.addColorStop(0.16, "rgba(0, 0, 0, 0)");
  edgeGradient.addColorStop(0.5, "rgba(0, 0, 0, 0)");
  edgeGradient.addColorStop(0.84, "rgba(0, 0, 0, 0)");
  edgeGradient.addColorStop(1, theme.hazeBottom);
}

function createDebugPanel() {
  if (!debugEnabled) {
    return;
  }

  debugPanel = document.createElement("div");
  debugPanel.id = "debug-panel";
  debugPanel.style.position = "fixed";
  debugPanel.style.top = "16px";
  debugPanel.style.left = "16px";
  debugPanel.style.padding = "10px 12px";
  debugPanel.style.border = "1px solid rgba(255, 255, 255, 0.16)";
  debugPanel.style.borderRadius = "10px";
  debugPanel.style.background = "rgba(8, 12, 20, 0.42)";
  debugPanel.style.color = "rgba(225, 240, 255, 0.92)";
  debugPanel.style.font = "12px/1.45 Consolas, monospace";
  debugPanel.style.whiteSpace = "pre-line";
  debugPanel.style.pointerEvents = "none";
  debugPanel.style.zIndex = "9999";
  debugPanel.style.backdropFilter = "blur(10px)";
  debugPanel.textContent = "TEMP DEBUG\nWaiting for audio bridge...";
  document.body.appendChild(debugPanel);
}

function paintDebugPanel(now) {
  if (!debugEnabled || !debugPanel || now - lastDebugPaintAt < 250) {
    return;
  }

  const activeTheme = getActiveMainTheme();
  const isSplitThemeActive = Boolean(
    visualizerState.multiMonitor?.splitTheme &&
    visualizerState.displayContext?.assignedTheme
  );
  const dual = visualizerState.dualTheme;
  const isDualThemeActive = !isSplitThemeActive &&
    dual &&
    dual.enabled &&
    dual.secondaryTheme &&
    dual.secondaryTheme !== "none" &&
    dual.secondaryTheme !== activeTheme;

  lastDebugPaintAt = now;
  debugPanel.textContent =
    "TEMP DEBUG\n" +
    `bridge: ${bridgeMode}\n` +
    `source: ${latestSource}\n` +
    `incoming: ${lastPayloadValue.toFixed(4)}\n` +
    `smoothed: ${primarySmoothedLevel.toFixed(4)}` +
    (isDualThemeActive ? ` (sec: ${secondarySmoothedLevel.toFixed(4)})\n` : `\n`) +
    `reason: ${bridgeReason}`;
}

async function refreshBridgeStatus() {
  if (!debugEnabled) {
    return;
  }

  if (!window.audioBridge || typeof window.audioBridge.getStatus !== "function") {
    bridgeMode = "unavailable";
    bridgeReason = "Audio bridge is unavailable.\n\nTroubleshooting:\n- The Electron preload bridge is missing or failed to load.\n- Try restarting Paraline.";
    return;
  }

  try {
    const status = await window.audioBridge.getStatus();
    bridgeMode = status?.mode || "unknown";
    bridgeReason = status?.reason || "No bridge reason provided.";
  } catch (error) {
    bridgeMode = "status-error";
    bridgeReason = [
      error?.message || "Failed to read bridge status.",
      "\n",
      "Troubleshooting:",
      "\n- The audio bridge failed to respond.",
      "\n- Try restarting Paraline."
    ].join("");
  }
}

function getDeviceScaleForMode(performanceMode) {
  if (performanceMode === "performance") {
    return 1.0;
  }
  const limit = performanceMode === "quality" ? MAX_DEVICE_SCALE : BALANCED_DEVICE_SCALE;
  return Math.min(window.devicePixelRatio || 1, limit);
}

function resizeCanvas() {
  deviceScale = getDeviceScaleForMode(visualizerState.performanceMode);
  pausedFrameSettled = false;
  wakePacedFrame();
  width = window.innerWidth;
  height = window.innerHeight;

  canvas.width = Math.floor(width * deviceScale);
  canvas.height = Math.floor(height * deviceScale);
  context.setTransform(deviceScale, 0, 0, deviceScale, 0, 0);
  rebuildCachedPaint();
}

function updateAudioLevel(now) {
  if (visualizerState.paused) {
    return;
  }

  const helperDriven = latestSource === "helper";
  const breathing = helperDriven ? 0.003 : 0.028 * (Math.sin(now * 0.00023) + 1);
  const response = helperDriven ? 0.2 : 0.018;

  primarySmoothedLevel += ((primaryIncomingLevel + breathing) - primarySmoothedLevel) * response;

  const isSplitThemeActive = Boolean(
    visualizerState.multiMonitor?.splitTheme &&
    visualizerState.displayContext?.assignedTheme
  );
  const dual = visualizerState.dualTheme;
  const isDualThemeActive = !isSplitThemeActive &&
    dual &&
    dual.enabled &&
    dual.secondaryTheme &&
    dual.secondaryTheme !== "none" &&
    dual.secondaryTheme !== getActiveMainTheme();

  if (isDualThemeActive) {
    secondarySmoothedLevel += ((secondaryIncomingLevel + breathing) - secondarySmoothedLevel) * response;
  } else {
    secondarySmoothedLevel = primarySmoothedLevel;
  }

  smoothedLevel = primarySmoothedLevel;
  incomingLevel = primaryIncomingLevel;

  // Bands: measured bands follow the same response as the level. Estimated
  // bands are derived from the smoothed level so they move exactly with it.
  if (helperDriven && lastPayloadBands) {
    primaryBands = smoothBands(primaryBands, primaryIncomingBands, response);
    secondaryBands = isDualThemeActive
      ? smoothBands(secondaryBands, secondaryIncomingBands, response)
      : primaryBands;
  } else {
    primaryBands = deriveBands(primarySmoothedLevel);
    secondaryBands = isDualThemeActive ? deriveBands(secondarySmoothedLevel) : primaryBands;
  }
}

function deriveBands(level) {
  return {
    bass: clamp01(level * DERIVED_BAND_RATIOS.bass),
    mids: clamp01(level * DERIVED_BAND_RATIOS.mids),
    highs: clamp01(level * DERIVED_BAND_RATIOS.highs)
  };
}

function scaleBands(bands, multiplier) {
  return {
    bass: clamp01(bands.bass * multiplier),
    mids: clamp01(bands.mids * multiplier),
    highs: clamp01(bands.highs * multiplier)
  };
}

function smoothBands(current, target, response) {
  return {
    bass: current.bass + (target.bass - current.bass) * response,
    mids: current.mids + (target.mids - current.mids) * response,
    highs: current.highs + (target.highs - current.highs) * response
  };
}

function normalizePayloadBands(payload) {
  if (!payload) return null;
  const { bass, mids, highs } = payload;
  if (![bass, mids, highs].every((v) => typeof v === "number" && Number.isFinite(v))) {
    return null;
  }
  return { bass: clamp01(bass), mids: clamp01(mids), highs: clamp01(highs) };
}

function updateColorModulation(now, deltaMs) {
  if (visualizerState.paused) {
    return;
  }

  const mod = visualizerState.colorModulation;
  if (!mod || !mod.enabled) {
    return;
  }

  const sensitivity = typeof mod.sensitivity === "number" ? mod.sensitivity : 1.3;
  const transitionSpeed = typeof mod.transitionSpeed === "number" ? mod.transitionSpeed : 0.1;

  if (mod.mode === "beat") {
    const decay = Math.pow(0.98, deltaMs / 16.67);
    beatDetectorAverage = beatDetectorAverage * decay + incomingLevel * (1.0 - decay);

    const threshold = Math.max(0.05, beatDetectorAverage * sensitivity);

    if (incomingLevel > threshold && (now - lastBeatTime) > BEAT_COOLDOWN_MS) {
      lastBeatTime = now;
      targetBeatHue = (targetBeatHue + 60) % 360;
    }

    let diff = targetBeatHue - dynamicHue;
    while (diff < -180) diff += 360;
    while (diff > 180) diff -= 360;
    const t = 1 - Math.pow(1 - transitionSpeed, deltaMs / 16.67);
    dynamicHue = (dynamicHue + diff * t) % 360;
    if (dynamicHue < 0) dynamicHue += 360;
  } else if (mod.mode === "amplitude") {
    const targetHue = 180 + smoothedLevel * 160;
    let diff = targetHue - dynamicHue;
    while (diff < -180) diff += 360;
    while (diff > 180) diff -= 360;
    const t = 1 - Math.pow(1 - transitionSpeed, deltaMs / 16.67);
    dynamicHue = (dynamicHue + diff * t) % 360;
    if (dynamicHue < 0) dynamicHue += 360;
  }
}

function getThemeFrameInterval(themeId) {
  if (themeId === "flowBorder" || themeId === "reactiveBorder" || themeId === "flatRipples" || themeId === "sideBraids" || themeId === "snowBubbleParticles" || themeId === "edgeCrystals" ||
      themeId === "sideBars" || themeId === "rippleFlow" || themeId === "synthwaveHorizon" || themeId === "patronusMist" || themeId === "bloodlines" || themeId === "polaris" || themeId === "frostbite" || themeId === "eventHorizon" || themeId === "liquidChrome" || themeId === "bioluminescence") {
    return FLOW_FRAME_INTERVAL;
  }
  if (themeId === "dotParticles" || themeId === "auroraDrift") {
    return PARTICLE_FRAME_INTERVAL;
  }
  return FRAME_INTERVAL;
}

function drawThemeLayer(themeId, activeContext = context, level = smoothedLevel, bands = primaryBands) {
  if (themeId === "reactiveBorder") {
    drawReactiveBorder({
      context: activeContext,
      width,
      height,
      time,
      smoothedLevel: level,
      audioBands: bands,
      settings: getReactiveBorderSettings(),
      performanceMode: visualizerState.performanceMode,
      colorModulation: visualizerState.colorModulation,
      dynamicHue
    });
  } else if (themeId === "flowBorder") {
    drawFlowBorder({
      context: activeContext,
      width,
      height,
      smoothedLevel: level,
      audioBands: bands,
      flowTravelDistance,
      settings: getFlowBorderSettings(),
      performanceMode: visualizerState.performanceMode,
      colorModulation: visualizerState.colorModulation,
      dynamicHue
    });
  } else if (themeId === "sideBars") {
    drawSideBars({
      context: activeContext,
      width,
      height,
      time,
      smoothedLevel: level,
      audioBands: bands,
      settings: getSideBarsSettings(),
      performanceMode: visualizerState.performanceMode
    });
  } else if (themeId === "crimsonDusk") {
    drawCrimsonDusk({
      context: activeContext,
      width,
      height,
      time,
      smoothedLevel: level,
      audioBands: bands,
      settings: getCrimsonDuskSettings(),
      performanceMode: visualizerState.performanceMode
    });
  } else if (themeId === "flatRipples") {
    drawFlatRipples({
      context: activeContext,
      width,
      height,
      time,
      smoothedLevel: level,
      audioBands: bands,
      settings: getFlatRipplesSettings(),
      performanceMode: visualizerState.performanceMode
    });
  } else if (themeId === "dotParticles") {
    drawDotParticles({
      context: activeContext,
      width,
      height,
      time,
      smoothedLevel: level,
      audioBands: bands,
      settings: getDotParticlesSettings(),
      performanceMode: visualizerState.performanceMode
    });
  } else if (themeId === "rippleFlow") {
    drawRippleFlow({
      context: activeContext,
      width,
      height,
      time,
      smoothedLevel: level,
      audioBands: bands,
      settings: getRippleFlowSettings(),
      performanceMode: visualizerState.performanceMode
    });
  } else if (themeId === "snowBubbleParticles") {
    drawSnowBubbleParticles({
      context: activeContext,
      width,
      height,
      time,
      smoothedLevel: level,
      audioBands: bands,
      settings: getSnowBubbleParticlesSettings(),
      performanceMode: visualizerState.performanceMode
    });
  } else if (themeId === "edgeCrystals") {
    drawEdgeCrystals({
      context: activeContext,
      width,
      height,
      time,
      smoothedLevel: level,
      audioBands: bands,
      settings: getEdgeCrystalsSettings(),
      performanceMode: visualizerState.performanceMode
    });
  } else if (themeId === "sideBraids") {
    drawSideBraids({
      context: activeContext,
      width,
      height,
      time,
      smoothedLevel: level,
      audioBands: bands,
      settings: getSideBraidsSettings(),
      performanceMode: visualizerState.performanceMode
    });
  } else if (themeId === "auroraDrift") {
    drawAuroraDrift({
      context: activeContext,
      width,
      height,
      time,
      smoothedLevel: level,
      audioBands: bands,
      settings: getAuroraDriftSettings(),
      performanceMode: visualizerState.performanceMode
    });
  } else if (themeId === "synthwaveHorizon") {
    drawSynthwaveHorizon({
      context: activeContext,
      width,
      height,
      time,
      smoothedLevel: level,
      audioBands: bands,
      settings: getSynthwaveHorizonSettings(),
      performanceMode: visualizerState.performanceMode
    });
  } else if (themeId === "patronusMist" && drawPatronusMist) {
    drawPatronusMist({
      context: activeContext,
      width,
      height,
      time,
      smoothedLevel: level,
      audioBands: bands,
      settings: getPatronusMistSettings(),
      performanceMode: visualizerState.performanceMode
    });
  } else if (themeId === "bloodlines" && drawBloodlines) {
    drawBloodlines({
      context: activeContext,
      width,
      height,
      time,
      smoothedLevel: level,
      audioBands: bands,
      settings: getBloodlinesSettings(),
      performanceMode: visualizerState.performanceMode
    });
  } else if (themeId === "polaris" && drawPolaris) {
    drawPolaris({
      context: activeContext,
      width,
      height,
      time,
      smoothedLevel: level,
      audioBands: bands,
      settings: getPolarisSettings(),
      performanceMode: visualizerState.performanceMode
    });
  } else if (themeId === "frostbite" && drawFrostbite) {
    drawFrostbite({
      context: activeContext,
      width,
      height,
      time,
      smoothedLevel: level,
      audioBands: bands,
      settings: getFrostbiteSettings(),
      performanceMode: visualizerState.performanceMode
    });
  } else if (themeId === "eventHorizon" && drawEventHorizon) {
    drawEventHorizon({
      context: activeContext,
      width,
      height,
      time,
      smoothedLevel: level,
      audioBands: bands,
      settings: getEventHorizonSettings(),
      performanceMode: visualizerState.performanceMode
    });
  } else if (themeId === "liquidChrome" && drawLiquidChrome) {
    drawLiquidChrome({
      context: activeContext,
      width,
      height,
      time,
      smoothedLevel: level,
      audioBands: bands,
      settings: getLiquidChromeSettings(),
      performanceMode: visualizerState.performanceMode
    });
  } else if (themeId === "bioluminescence" && drawBioluminescence) {
    drawBioluminescence({
      context: activeContext,
      width,
      height,
      time,
      smoothedLevel: level,
      audioBands: bands,
      settings: getBioluminescenceSettings(),
      performanceMode: visualizerState.performanceMode
    });
  } else {
    drawAmbientWave({
      context: activeContext,
      width,
      height,
      time,
      smoothedLevel: level,
      audioBands: bands,
      latestSource,
      edgeGradient,
      settings: getAmbientWaveSettings(),
      performanceMode: visualizerState.performanceMode
    });
  }
}

function renderFrame(now) {
  if (visualizerState.hidden) {
    return;
  }

  // Paused and the frozen frame is already on screen: nothing to redraw.
  if (visualizerState.paused && pausedFrameSettled) {
    return;
  }

  const isSplitThemeActive = Boolean(
    visualizerState.multiMonitor?.splitTheme &&
    visualizerState.displayContext?.assignedTheme
  );

  const activeMainTheme = getActiveMainTheme();

  let activeFrameInterval = 0;
  const currentLimit = visualizerState.fpsLimit || "default";

  const dual = visualizerState.dualTheme;
  const isDualThemeActive = !isSplitThemeActive &&
    dual &&
    dual.enabled &&
    dual.secondaryTheme &&
    dual.secondaryTheme !== "none" &&
    dual.secondaryTheme !== activeMainTheme;

  if (currentLimit === "battery") {
    activeFrameInterval = 1000 / 30; // Lock at 30 FPS Globally
  } else if (currentLimit === "unlocked") {
    activeFrameInterval = 0; // Unlocked / Native Monitor Refresh Rate
  } else {
    activeFrameInterval = getThemeFrameInterval(activeMainTheme);
    if (isDualThemeActive) {
      activeFrameInterval = Math.min(activeFrameInterval, getThemeFrameInterval(dual.secondaryTheme));
    }
  }

  lastActiveFrameInterval = activeFrameInterval;

  if (lastFrameAt && now - lastFrameAt < activeFrameInterval) {
    return;
  }

  const deltaMs = lastFrameAt ? now - lastFrameAt : (activeFrameInterval || 16.6);
  lastFrameAt = now;

  if (!visualizerState.paused) {
    time += deltaMs * 0.001;

    const isFlowBorderSecondary = isDualThemeActive && dual.secondaryTheme === "flowBorder";
    const flowLevel = isFlowBorderSecondary ? secondarySmoothedLevel : primarySmoothedLevel;
    const flowSpeedProfile = getFlowSpeedProfile(getFlowBorderSettings());
    const flowSpeed = flowSpeedProfile.base + flowLevel * flowSpeedProfile.boost;
    flowTravelDistance += deltaMs * 0.001 * flowSpeed;
  }

  updateAudioLevel(now);
  updateColorModulation(now, deltaMs);

  const isAdaptiveColorMode = visualizerState.colorMode === "adaptive" || visualizerState.colorMode === "wallpaper";
  const adaptivePaletteChanged = stepAdaptivePalette();
  if (isAdaptiveColorMode) {
    // The palette moved this frame; resolved colors must be rebuilt.
    invalidateResolvedSettings();
  }

  const isAmbientActive = activeMainTheme === "ambientWave" ||
    (isDualThemeActive && dual?.secondaryTheme === "ambientWave");

  if (adaptivePaletteChanged && isAmbientActive) {
    rebuildCachedPaint();
  }

  context.clearRect(0, 0, width, height);

  // 1. Render Secondary Theme (Background Layer) if enabled
  if (isDualThemeActive) {
    context.save();
    const secOpacity = typeof dual.opacity === "number" ? dual.opacity : 0.7;
    currentLayerOpacity = Math.max(0.05, Math.min(1.0, secOpacity));
    context.globalAlpha = currentLayerOpacity;
    drawThemeLayer(dual.secondaryTheme, layerContext, secondarySmoothedLevel, secondaryBands);
    context.restore();
  }

  // 2. Render Main/Assigned Theme (Foreground Layer)
  context.save();
  currentLayerOpacity = 1.0;
  context.globalAlpha = 1;
  drawThemeLayer(activeMainTheme, context, primarySmoothedLevel, primaryBands);
  context.restore();

  context.globalAlpha = 1;
  context.shadowBlur = 0;
  paintDebugPanel(now);

  // A paused frame is final once the adaptive palette has stopped moving.
  pausedFrameSettled = Boolean(visualizerState.paused) && !adaptivePaletteChanged;
}

function applySettings(nextSettings) {
  const previousPerformanceMode = visualizerState.performanceMode;
  const wasPaused = Boolean(visualizerState.paused);

  visualizerState = {
    ...visualizerState,
    ...nextSettings,
    performanceMode: nextSettings.performanceMode || visualizerState.performanceMode,
    fpsLimit: nextSettings.fpsLimit || visualizerState.fpsLimit,
    ambientWave: {
      ...visualizerState.ambientWave,
      ...(nextSettings?.ambientWave || {})
    },
    reactiveBorder: {
      ...visualizerState.reactiveBorder,
      ...(nextSettings?.reactiveBorder || {})
    },
    flowBorder: {
      ...visualizerState.flowBorder,
      ...(nextSettings?.flowBorder || {})
    },
    sideBars: {
      ...visualizerState.sideBars,
      ...(nextSettings?.sideBars || {})
    },
    crimsonDusk: {
      ...visualizerState.crimsonDusk,
      ...(nextSettings?.crimsonDusk || {})
    },
    flatRipples: {
      ...visualizerState.flatRipples,
      ...(nextSettings?.flatRipples || {})
    },
    dotParticles: {
      ...visualizerState.dotParticles,
      ...(nextSettings?.dotParticles || {})
    },
    rippleFlow: {
      ...visualizerState.rippleFlow,
      ...(nextSettings?.rippleFlow || {})
    },
    snowBubbleParticles: {
      ...visualizerState.snowBubbleParticles,
      ...(nextSettings?.snowBubbleParticles || {})
    },
    edgeCrystals: {
      ...visualizerState.edgeCrystals,
      ...(nextSettings?.edgeCrystals || {})
    },
    sideBraids: {
      ...visualizerState.sideBraids,
      ...(nextSettings?.sideBraids || {})
    },
    auroraDrift: {
      ...visualizerState.auroraDrift,
      ...(nextSettings?.auroraDrift || {})
    },
    synthwaveHorizon: {
      ...visualizerState.synthwaveHorizon,
      ...(nextSettings?.synthwaveHorizon || {})
    },
    patronusMist: {
      ...visualizerState.patronusMist,
      ...(nextSettings?.patronusMist || {})
    },
    bloodlines: {
      ...visualizerState.bloodlines,
      ...(nextSettings?.bloodlines || {})
    },
    polaris: {
      ...visualizerState.polaris,
      ...(nextSettings?.polaris || {})
    },
    frostbite: {
      ...visualizerState.frostbite,
      ...(nextSettings?.frostbite || {})
    },
    eventHorizon: {
      ...visualizerState.eventHorizon,
      ...(nextSettings?.eventHorizon || {})
    },
    liquidChrome: {
      ...visualizerState.liquidChrome,
      ...(nextSettings?.liquidChrome || {})
    },
    bioluminescence: {
      ...visualizerState.bioluminescence,
      ...(nextSettings?.bioluminescence || {})
    },
    colorModulation: {
      ...visualizerState.colorModulation,
      ...(nextSettings?.colorModulation || {})
    },
    dualTheme: {
      ...visualizerState.dualTheme,
      ...(nextSettings?.dualTheme || {})
    },
    multiMonitor: {
      ...visualizerState.multiMonitor,
      ...(nextSettings?.multiMonitor || {})
    },
    displayContext: nextSettings.displayContext || visualizerState.displayContext || {
      isMirrored: false,
      suppressedEdges: { left: false, right: false, top: false, bottom: false },
      assignedTheme: null
    }
  };

  if (!["polaris", "frostbite", "eventHorizon", "ambientWave", "reactiveBorder", "flowBorder", "sideBars", "flatRipples", "dotParticles", "crimsonDusk", "rippleFlow", "snowBubbleParticles", "edgeCrystals", "sideBraids", "auroraDrift", "synthwaveHorizon", "patronusMist", "bloodlines", "liquidChrome", "bioluminescence"].includes(visualizerState.selectedTheme)) {
    visualizerState.selectedTheme = "ambientWave";
  }



  // Trust settingsStore.js validation to avoid stripping 'custom' values

  invalidateResolvedSettings();
  pausedFrameSettled = false;

  // Resuming: restart frame timing so the clock does not jump by the paused time.
  if (wasPaused && !visualizerState.paused) {
    lastFrameAt = 0;
  }

  if (visualizerState.performanceMode !== previousPerformanceMode) {
    resizeCanvas();
  } else {
    rebuildCachedPaint();
  }
  recalculateIncomingLevels();
  rendererLoop.setHidden(visualizerState.hidden);
  if (visualizerState.hidden) {
    closeMenu(true);
  }
  wakePacedFrame();
}

// --- Frame pacing ---
// createRendererLoop keeps at most one frame pending. When the target interval
// is longer than ~18 ms (30/36/48 FPS), wait on a timer first and only then ask
// for an animation frame, so the compositor is not woken at 60-144 Hz just to
// skip frames. While paused with a settled frame, poll slowly.
let pacingTimerId = null;
let pacingRafId = null;
let pacingCallback = null;
let pacingHandle = 0;

function getPacingDelay() {
  if (visualizerState.paused && pausedFrameSettled) {
    return PAUSED_IDLE_INTERVAL;
  }
  if (lastActiveFrameInterval <= PACED_FRAME_THRESHOLD || !lastFrameAt) {
    return 0;
  }
  const elapsed = performance.now() - lastFrameAt;
  return Math.max(0, lastActiveFrameInterval - elapsed - PACED_FRAME_MARGIN);
}

function runPacedCallback(now) {
  pacingRafId = null;
  const callback = pacingCallback;
  pacingCallback = null;
  if (callback) {
    callback(now);
  }
}

function requestPacedAnimationFrame() {
  pacingRafId = window.requestAnimationFrame(runPacedCallback);
}

function pacedRequestFrame(callback) {
  pacingHandle += 1;
  pacingCallback = callback;
  const delay = getPacingDelay();
  if (delay > 0) {
    pacingTimerId = setTimeout(() => {
      pacingTimerId = null;
      requestPacedAnimationFrame();
    }, delay);
  } else {
    requestPacedAnimationFrame();
  }
  return pacingHandle;
}

function pacedCancelFrame() {
  if (pacingTimerId !== null) {
    clearTimeout(pacingTimerId);
    pacingTimerId = null;
  }
  if (pacingRafId !== null) {
    window.cancelAnimationFrame(pacingRafId);
    pacingRafId = null;
  }
  pacingCallback = null;
}

// Skip a pending pacing/idle timer so a settings change or resize shows at once.
function wakePacedFrame() {
  if (pacingTimerId === null || !pacingCallback) {
    return;
  }
  clearTimeout(pacingTimerId);
  pacingTimerId = null;
  requestPacedAnimationFrame();
}

const rendererLoop = createRendererLoop({
  renderFrame,
  clearCanvas: () => context.clearRect(0, 0, width, height),
  resetTiming: () => {
    lastFrameAt = 0;
    pausedFrameSettled = false;
  },
  initialHidden: visualizerState.hidden,
  requestFrame: pacedRequestFrame,
  cancelFrame: pacedCancelFrame
});

resizeHandler = resizeCanvas;
window.addEventListener("resize", resizeHandler);

if (window.audioBridge) {
  window.audioBridge.onLevel((payload) => {
    if (payload && typeof payload.value === "number") {
      latestSource = payload.source || "unknown";
      lastPayloadValue = payload.value;
      lastPayloadBands = normalizePayloadBands(payload);
      recalculateIncomingLevels();
    }
  });
}

if (window.visualizerSettings) {
  window.visualizerSettings.onChange((nextSettings) => {
    applySettings(nextSettings);
  });

  window.visualizerSettings.get().then((nextSettings) => {
    applySettings(nextSettings);
  }).catch(() => {
    // Ignore startup settings errors and keep defaults.
  });

  // Focus Mode: smoothly fade canvas opacity based on user activity
  if (typeof window.visualizerSettings.onFocusModeOpacity === "function") {
    window.visualizerSettings.onFocusModeOpacity(({ opacity }) => {
      const duration = (visualizerState.focusMode && typeof visualizerState.focusMode.transitionDuration === "number")
        ? visualizerState.focusMode.transitionDuration
        : 1.5;
      canvas.style.transition = `opacity ${duration}s ease`;
      canvas.style.opacity = typeof opacity === "number" ? String(opacity) : "1";
    });
  }
}

// Comprehensive cleanup function for all resources
function cleanupResources() {
  // Clear debug interval
  if (debugIntervalId) {
    clearInterval(debugIntervalId);
    debugIntervalId = null;
  }
  
  // Cancel animation rendering and prevent it from restarting
  rendererLoop.destroy();
  
  // Remove resize event listener
  if (resizeHandler) {
    window.removeEventListener("resize", resizeHandler);
    resizeHandler = null;
  }
  
  console.log("[Renderer] All resources cleaned up");
}

// Clear all resources on window unload
window.addEventListener('beforeunload', cleanupResources);

// Also cleanup on visibility change to hidden (when user switches tabs)
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    // Optional: pause heavy operations when tab is hidden
    console.log("[Renderer] Tab hidden, pausing operations");
  } else {
    console.log("[Renderer] Tab visible, resuming operations");
  }
});

createDebugPanel();
refreshBridgeStatus();
if (debugEnabled) {
  debugIntervalId = setInterval(refreshBridgeStatus, 1000);
}

resizeCanvas();
rendererLoop.start();

// --- macOS Glassmorphic Context Menu Integration ---

const THEME_INFOS = {
  polaris: {
    label: "Polaris",
    settingsHeader: "Polaris Settings",
    options: [
      {
        key: "colorStyle",
        label: "Color Temperature",
        choices: [
          { value: "polar", label: "Polar Night" },
          { value: "glacial", label: "Glacial" },
          { value: "twilight", label: "Twilight" }
        ]
      },
      {
        key: "intensity",
        label: "Ambient Intensity",
        choices: [
          { value: "low", label: "Low" },
          { value: "medium", label: "Medium" },
          { value: "high", label: "High" }
        ]
      },
      {
        key: "density",
        label: "Mist Density",
        choices: [
          { value: "low", label: "Low" },
          { value: "medium", label: "Medium" },
          { value: "high", label: "High" }
        ]
      },
      {
        key: "motionStyle",
        label: "Movement Speed",
        choices: [
          { value: "calm", label: "Calm" },
          { value: "balanced", label: "Balanced" },
          { value: "energetic", label: "Energetic" }
        ]
      },
      {
        key: "frostParticles",
        label: "Frost Particles",
        iconKey: "barCount",
        choices: [
          { value: "off", label: "Off" },
          { value: "subtle", label: "Subtle" },
          { value: "medium", label: "Medium" },
          { value: "rich", label: "Rich" }
        ]
      }
    ]
  },
  frostbite: {
    label: "Frostbite",
    settingsHeader: "Frostbite Settings",
    options: [
      {
        key: "colorStyle",
        label: "Ice Tint",
        choices: [
          { value: "glacier", label: "Glacier" },
          { value: "silver", label: "Silver" },
          { value: "midnight", label: "Midnight" }
        ]
      },
      {
        key: "density",
        label: "Frost Density",
        choices: [
          { value: "low", label: "Low" },
          { value: "medium", label: "Medium" },
          { value: "high", label: "High" }
        ]
      },
      {
        key: "expansion",
        label: "Expansion Intensity",
        choices: [
          { value: "subtle", label: "Subtle" },
          { value: "balanced", label: "Balanced" },
          { value: "bold", label: "Bold" }
        ]
      },
      {
        key: "reach",
        label: "Maximum Inward Reach",
        choices: [
          { value: "subtle", label: "Subtle" },
          { value: "medium", label: "Medium" },
          { value: "deep", label: "Deep" }
        ]
      },
      {
        key: "glowStrength",
        label: "Ice Glow",
        choices: [
          { value: "soft", label: "Soft" },
          { value: "medium", label: "Medium" },
          { value: "strong", label: "Strong" }
        ]
      },
      {
        key: "sensitivity",
        label: "Audio Sensitivity",
        choices: [
          { value: "low", label: "Low" },
          { value: "medium", label: "Medium" },
          { value: "high", label: "High" }
        ]
      }
    ]
  },
  eventHorizon: {
    label: "Event Horizon",
    settingsHeader: "Event Horizon Settings",
    options: [
      {
        key: "colorStyle",
        label: "Color Style",
        choices: [
          { value: "gargantua", label: "Gargantua" },
          { value: "singularity", label: "Singularity" },
          { value: "crimsonNova", label: "Crimson Nova" },
          { value: "monolith", label: "Monolith" }
        ]
      },
      {
        key: "edgeMode",
        label: "Edge Mode",
        choices: [
          { value: "bottom", label: "Bottom" },
          { value: "top", label: "Top" },
          { value: "both", label: "Top & Bottom" }
        ]
      },
      {
        key: "horizonScale",
        label: "Horizon Scale",
        choices: [
          { value: "subtle", label: "Subtle" },
          { value: "medium", label: "Medium" },
          { value: "grand", label: "Grand" }
        ]
      },
      {
        key: "sensitivity",
        label: "Sensitivity",
        choices: [
          { value: "low", label: "Low" },
          { value: "medium", label: "Medium" },
          { value: "high", label: "High" }
        ]
      },
      {
        key: "motionStyle",
        label: "Motion Style",
        choices: [
          { value: "calm", label: "Calm" },
          { value: "balanced", label: "Balanced" },
          { value: "energetic", label: "Energetic" }
        ]
      },
      {
        key: "glowStrength",
        label: "Glow Strength",
        choices: [
          { value: "soft", label: "Soft" },
          { value: "medium", label: "Medium" },
          { value: "strong", label: "Strong" }
        ]
      }
    ]
  },
  liquidChrome: {
    label: "Liquid Chrome",
    settingsHeader: "Liquid Chrome Settings",
    options: [
      {
        key: "colorStyle",
        label: "Color Style",
        choices: [
          { value: "iridescent", label: "Iridescent" },
          { value: "mercury", label: "Mercury" },
          { value: "obsidianChrome", label: "Obsidian Chrome" },
          { value: "roseTitanium", label: "Rose Titanium" }
        ]
      },
      {
        key: "edgeMode",
        label: "Edge Mode",
        choices: [
          { value: "bottom", label: "Bottom" },
          { value: "top", label: "Top" },
          { value: "both", label: "Top & Bottom" },
          { value: "sides", label: "Sides" }
        ]
      },
      {
        key: "borderThickness",
        label: "Border Thickness",
        choices: [
          { value: "thin", label: "Thin" },
          { value: "medium", label: "Medium" },
          { value: "thick", label: "Thick" }
        ]
      },
      {
        key: "motionStyle",
        label: "Motion Style",
        choices: [
          { value: "calm", label: "Calm" },
          { value: "balanced", label: "Balanced" },
          { value: "energetic", label: "Energetic" }
        ]
      },
      {
        key: "sensitivity",
        label: "Sensitivity",
        choices: [
          { value: "low", label: "Low" },
          { value: "medium", label: "Medium" },
          { value: "high", label: "High" }
        ]
      },
      {
        key: "glowStrength",
        label: "Glow Strength",
        choices: [
          { value: "soft", label: "Soft" },
          { value: "medium", label: "Medium" },
          { value: "strong", label: "Strong" }
        ]
      },
      {
        key: "bodyOpacity",
        label: "Body Opacity",
        choices: [
          { value: "clear", label: "Clear" },
          { value: "soft", label: "Soft" },
          { value: "medium", label: "Medium" },
          { value: "solid", label: "Solid" }
        ]
      }
    ]
  },
  bioluminescence: {
    label: "Bioluminescence",
    settingsHeader: "Bioluminescence Settings",
    options: [
      {
        key: "colorStyle",
        label: "Color Style",
        choices: [
          { value: "abyssal", label: "Abyssal" },
          { value: "seafoam", label: "Seafoam" },
          { value: "coralViolet", label: "Coral Violet" },
          { value: "moonJelly", label: "Moon Jelly" }
        ]
      },
      {
        key: "edgeMode",
        label: "Edge Mode",
        choices: [
          { value: "bottom", label: "Bottom" },
          { value: "top", label: "Top" },
          { value: "both", label: "Top & Bottom" },
          { value: "sides", label: "Sides" }
        ]
      },
      {
        key: "density",
        label: "Veil Density",
        choices: [
          { value: "low", label: "Low" },
          { value: "medium", label: "Medium" },
          { value: "high", label: "High" }
        ]
      },
      {
        key: "motionStyle",
        label: "Motion Style",
        choices: [
          { value: "calm", label: "Calm" },
          { value: "balanced", label: "Balanced" },
          { value: "energetic", label: "Energetic" }
        ]
      },
      {
        key: "sensitivity",
        label: "Sensitivity",
        choices: [
          { value: "low", label: "Low" },
          { value: "medium", label: "Medium" },
          { value: "high", label: "High" }
        ]
      },
      {
        key: "glowStrength",
        label: "Glow Strength",
        choices: [
          { value: "soft", label: "Soft" },
          { value: "medium", label: "Medium" },
          { value: "strong", label: "Strong" }
        ]
      }
    ]
  },
  ambientWave: {
    label: "Ambient Wave",
    settingsHeader: "Ambient Wave Settings",
    options: [
      {
        key: "tone",
        label: "Tone",
        choices: [
          { value: "blue", label: "Blue" },
          { value: "purple", label: "Purple" },
          { value: "warm", label: "Warm" }
        ]
      },
      {
        key: "sensitivity",
        label: "Sensitivity",
        choices: [
          { value: "low", label: "Low" },
          { value: "medium", label: "Medium" },
          { value: "high", label: "High" }
        ]
      },
      {
        key: "edgeMode",
        label: "Edge Mode",
        choices: [
          { value: "top", label: "Top" },
          { value: "bottom", label: "Bottom" },
          { value: "both", label: "Both" }
        ]
      },
      {
        key: "glowStrength",
        label: "Glow Strength",
        choices: [
          { value: "soft", label: "Soft" },
          { value: "medium", label: "Medium" },
          { value: "strong", label: "Strong" }
        ]
      }
    ]
  },
  auroraDrift: {
    label: "Aurora Drift",
    settingsHeader: "Aurora Drift Settings",
    options: [
      {
        key: "auroraStyle",
        label: "Aurora Style",
        choices: [
          { value: "ambient", label: "Ambient" },
          { value: "cinematic", label: "Cinematic" },
          { value: "energetic", label: "Energetic" }
        ]
      },
      {
        key: "intensity",
        label: "Intensity",
        choices: [
          { value: "subtle", label: "Subtle" },
          { value: "balanced", label: "Balanced" },
          { value: "vivid", label: "Vivid" }
        ]
      },
      {
        key: "height",
        label: "Height",
        choices: [
          { value: "low", label: "Low" },
          { value: "medium", label: "Medium" },
          { value: "tall", label: "Tall" }
        ]
      },
      {
        key: "glowStrength",
        label: "Glow Strength",
        choices: [
          { value: "soft", label: "Soft" },
          { value: "medium", label: "Medium" },
          { value: "strong", label: "Strong" }
        ]
      },
      {
        key: "motionSpeed",
        label: "Motion Speed",
        choices: [
          { value: "calm", label: "Calm" },
          { value: "balanced", label: "Balanced" },
          { value: "fast", label: "Fast" }
        ]
      },
      {
        key: "colorPalette",
        label: "Color Palette",
        choices: [
          { value: "cyanViolet", label: "Cyan & Violet" },
          { value: "emeraldSky", label: "Emerald Sky" },
          { value: "sunsetDream", label: "Sunset Dream" },
          { value: "frozenBlue", label: "Frozen Blue" },
          { value: "monochrome", label: "Monochrome" }
        ]
      },
      {
        key: "audioReactivity",
        label: "Audio Reactivity",
        choices: [
          { value: "subtle", label: "Subtle" },
          { value: "balanced", label: "Balanced" },
          { value: "responsive", label: "Responsive" }
        ]
      },
      {
        key: "softness",
        label: "Softness",
        choices: [
          { value: "misty", label: "Misty" },
          { value: "smooth", label: "Smooth" },
          { value: "defined", label: "Defined" }
        ]
      },
      {
        key: "layerDensity",
        label: "Layer Density",
        choices: [
          { value: "light", label: "Light" },
          { value: "balanced", label: "Balanced" },
          { value: "rich", label: "Rich" }
        ]
      }
    ]
  },
  synthwaveHorizon: {
    label: "Synthwave Horizon",
    settingsHeader: "Synthwave Horizon Settings",
    options: [
      {
        key: "colorStyle",
        label: "Color Style",
        choices: [
          { value: "outrun", label: "Outrun" },
          { value: "sunset", label: "Sunset" },
          { value: "neonPink", label: "Neon Pink" },
          { value: "electricCyan", label: "Electric Cyan" }
        ]
      },
      {
        key: "speed",
        label: "Speed",
        choices: [
          { value: "calm", label: "Calm" },
          { value: "balanced", label: "Balanced" },
          { value: "energetic", label: "Energetic" }
        ]
      },
      {
        key: "horizonHeight",
        label: "Horizon Height",
        choices: [
          { value: "low", label: "Low" },
          { value: "medium", label: "Medium" },
          { value: "tall", label: "Tall" }
        ]
      },
      {
        key: "sunPulse",
        label: "Sun Pulse",
        choices: [
          { value: "on", label: "On" },
          { value: "off", label: "Off" }
        ]
      },
      {
        key: "glowStrength",
        label: "Glow Strength",
        choices: [
          { value: "soft", label: "Soft" },
          { value: "medium", label: "Medium" },
          { value: "strong", label: "Strong" }
        ]
      }
    ]
  },
  patronusMist: {
    label: "Patronus Mist",
    settingsHeader: "Patronus Mist Settings",
    options: [
      {
        key: "colorStyle",
        label: "Color Style",
        choices: [
          { value: "silver", label: "Silver" },
          { value: "iceBlue", label: "Ice Blue" },
          { value: "moonlight", label: "Moonlight" },
          { value: "twilight", label: "Twilight" }
        ]
      },
      {
        key: "edgeMode",
        label: "Edge Mode",
        choices: [
          { value: "bottom", label: "Bottom" },
          { value: "top", label: "Top" },
          { value: "both", label: "Top & Bottom" },
          { value: "sides", label: "Sides" }
        ]
      },
      {
        key: "density",
        label: "Mist Density",
        choices: [
          { value: "low", label: "Low" },
          { value: "medium", label: "Medium" },
          { value: "high", label: "High" }
        ]
      },
      {
        key: "sensitivity",
        label: "Sensitivity",
        choices: [
          { value: "low", label: "Low" },
          { value: "medium", label: "Medium" },
          { value: "high", label: "High" }
        ]
      },
      {
        key: "motionStyle",
        label: "Motion Style",
        choices: [
          { value: "calm", label: "Calm" },
          { value: "balanced", label: "Balanced" },
          { value: "energetic", label: "Energetic" }
        ]
      },
      {
        key: "glowStrength",
        label: "Glow Strength",
        choices: [
          { value: "soft", label: "Soft" },
          { value: "medium", label: "Medium" },
          { value: "strong", label: "Strong" }
        ]
      }
    ]
  },
  bloodlines: {
    label: "Bloodlines",
    settingsHeader: "Bloodlines Settings",
    options: [
      {
        key: "colorStyle",
        label: "Color Style",
        choices: [
          { value: "bloodline", label: "Bloodline" },
          { value: "winterBlood", label: "Winter Blood" },
          { value: "wildfire", label: "Wildfire" },
          { value: "obsidianGold", label: "Obsidian Gold" }
        ]
      },
      {
        key: "edgeMode",
        label: "Edge Mode",
        choices: [
          { value: "bottom", label: "Bottom" },
          { value: "sides", label: "Sides" },
          { value: "perimeter", label: "Perimeter" }
        ]
      },
      {
        key: "density",
        label: "Channel Density",
        choices: [
          { value: "low", label: "Low" },
          { value: "medium", label: "Medium" },
          { value: "high", label: "High" }
        ]
      },
      {
        key: "motionStyle",
        label: "Motion Style",
        choices: [
          { value: "calm", label: "Calm" },
          { value: "balanced", label: "Balanced" },
          { value: "energetic", label: "Energetic" }
        ]
      },
      {
        key: "sensitivity",
        label: "Sensitivity",
        choices: [
          { value: "low", label: "Low" },
          { value: "medium", label: "Medium" },
          { value: "high", label: "High" }
        ]
      },
      {
        key: "glowStrength",
        label: "Glow Strength",
        choices: [
          { value: "soft", label: "Soft" },
          { value: "medium", label: "Medium" },
          { value: "strong", label: "Strong" }
        ]
      }
    ]
  },
  reactiveBorder: {
    label: "Reactive Border",
    settingsHeader: "Reactive Border Settings",
    options: [
      {
        key: "colorStyle",
        label: "Color Style",
        choices: [
          { value: "rainbow", label: "Rainbow" },
          { value: "neonBlue", label: "Neon Blue" },
          { value: "neonPurple", label: "Neon Purple" },
          { value: "warmGlow", label: "Warm Glow" }
        ]
      },
      {
        key: "intensity",
        label: "Intensity",
        choices: [
          { value: "low", label: "Low" },
          { value: "medium", label: "Medium" },
          { value: "high", label: "High" }
        ]
      },
      {
        key: "borderThickness",
        label: "Border Thickness",
        choices: [
          { value: "thin", label: "Thin" },
          { value: "medium", label: "Medium" },
          { value: "thick", label: "Thick" },
          { value: "custom", label: "Custom" }
        ]
      },
      {
        key: "glowStrength",
        label: "Glow Strength",
        choices: [
          { value: "soft", label: "Soft" },
          { value: "medium", label: "Medium" },
          { value: "strong", label: "Strong" }
        ]
      }
    ]
  },
  flowBorder: {
    label: "Flow Border",
    settingsHeader: "Flow Border Settings",
    options: [
      {
        key: "direction",
        label: "Direction",
        choices: [
          { value: "clockwise", label: "Clockwise" },
          { value: "anticlockwise", label: "Anticlockwise" }
        ]
      },
      {
        key: "speedMode",
        label: "Speed Mode",
        choices: [
          { value: "calm", label: "Calm" },
          { value: "balanced", label: "Balanced" },
          { value: "energetic", label: "Energetic" }
        ]
      },
      {
        key: "segmentLength",
        label: "Segment Length",
        choices: [
          { value: "short", label: "Short" },
          { value: "medium", label: "Medium" },
          { value: "long", label: "Long" }
        ]
      },
      {
        key: "borderThickness",
        label: "Border Width",
        iconKey: "barThickness",
        choices: [
          { value: "thin", label: "Thin" },
          { value: "medium", label: "Medium" },
          { value: "thick", label: "Thick" },
          { value: "custom", label: "Custom" }
        ]
      },
      {
        key: "glowStrength",
        label: "Glow Strength",
        choices: [
          { value: "soft", label: "Soft" },
          { value: "medium", label: "Medium" },
          { value: "strong", label: "Strong" }
        ]
      },
      {
        key: "colorStyle",
        label: "Color Style",
        choices: [
          { value: "rainbow", label: "Rainbow" },
          { value: "cool", label: "Cool" },
          { value: "warm", label: "Warm" }
        ]
      }
    ]
  },
  sideBars: {
    label: "Side Bars",
    settingsHeader: "Side Bars Settings",
    options: [
      {
        key: "colorStyle",
        label: "Color Style",
        choices: [
          { value: "white", label: "White" },
          { value: "yellow", label: "Yellow" },
          { value: "aqua", label: "Aqua" },
          { value: "multicolor", label: "Multicolor" }
        ]
      },
      {
        key: "barThickness",
        label: "Bar Thickness",
        choices: [
          { value: "thin", label: "Thin" },
          { value: "medium", label: "Medium" },
          { value: "thick", label: "Thick" },
          { value: "custom", label: "Custom" }
        ]
      },
      {
        key: "sensitivity",
        label: "Sensitivity",
        choices: [
          { value: "low", label: "Low" },
          { value: "medium", label: "Medium" },
          { value: "high", label: "High" }
        ]
      },
      {
        key: "barDensity",
        label: "Bar Count",
        choices: [
          { value: "low", label: "Less" },
          { value: "medium", label: "Medium" },
          { value: "high", label: "More" }
        ]
      }
    ]
  },
  crimsonDusk: {
    label: "Crimson Dusk",
    settingsHeader: "Crimson Dusk Settings",
    options: [
      {
        key: "barMode",
        label: "Bar Mode",
        choices: [
          { value: "bottom", label: "Bottom" },
          { value: "bottomCompact", label: "Bottom Compact" },
          { value: "side", label: "Side" },
          { value: "both", label: "Both" }
        ]
      },
      {
        key: "barThickness",
        label: "Bar Thickness",
        choices: [
          { value: "thin", label: "Thin" },
          { value: "medium", label: "Medium" },
          { value: "thick", label: "Thick" },
          { value: "custom", label: "Custom" }
        ]
      },
      {
        key: "barCount",
        label: "Bar Count",
        choices: [
          { value: "sparse", label: "Sparse" },
          { value: "medium", label: "Medium" },
          { value: "dense", label: "Dense" }
        ]
      },
      {
        key: "glowStrength",
        label: "Glow Strength",
        choices: [
          { value: "soft", label: "Soft" },
          { value: "medium", label: "Medium" },
          { value: "strong", label: "Strong" }
        ]
      },
      {
        key: "sensitivity",
        label: "Sensitivity",
        choices: [
          { value: "low", label: "Low" },
          { value: "medium", label: "Medium" },
          { value: "high", label: "High" },
          { value: "custom", label: "Custom" }
        ]
      },
      {
        key: "filmGrain",
        label: "Film Grain",
        choices: [
          { value: "off", label: "Off" },
          { value: "on", label: "On" }
        ]
      }
    ]
  },
  flatRipples: {
    label: "Pulse Lines",
    settingsHeader: "Pulse Lines Settings",
    options: [
      {
        key: "mode",
        label: "Mode",
        choices: [
          { value: "sideRipples", label: "Side Ripples" },
          { value: "flatRipples", label: "Flat Ripples" }
        ]
      },
      {
        key: "intensity",
        label: "Intensity",
        choices: [
          { value: "low", label: "Low" },
          { value: "medium", label: "Medium" },
          { value: "high", label: "High" }
        ]
      },
      {
        key: "colorStyle",
        label: "Color",
        choices: [
          { value: "red", label: "Red" },
          { value: "blue", label: "Blue" },
          { value: "white", label: "White" },
          { value: "multicolor", label: "Multicolor" }
        ]
      },
      {
        key: "speed",
        label: "Speed",
        choices: [
          { value: "calm", label: "Calm" },
          { value: "balanced", label: "Balanced" },
          { value: "energetic", label: "Energetic" }
        ]
      }
    ]
  },
  dotParticles: {
    label: "Dot Particles",
    settingsHeader: "Dot Particles Settings",
    options: [
      {
        key: "density",
        label: "Density",
        choices: [
          { value: "low", label: "Low" },
          { value: "medium", label: "Medium" },
          { value: "high", label: "High" }
        ]
      },
      {
        key: "motionStyle",
        label: "Motion Style",
        choices: [
          { value: "calm", label: "Calm" },
          { value: "balanced", label: "Balanced" },
          { value: "energetic", label: "Energetic" }
        ]
      },
      {
        key: "directionBehavior",
        label: "Direction Behavior",
        choices: [
          { value: "mostlyClockwise", label: "Mostly Clockwise" },
          { value: "mostlyAnticlockwise", label: "Mostly Anticlockwise" },
          { value: "beatReactive", label: "Beat Reactive" }
        ]
      },
      {
        key: "glowStrength",
        label: "Glow Strength",
        choices: [
          { value: "soft", label: "Soft" },
          { value: "medium", label: "Medium" },
          { value: "strong", label: "Strong" }
        ]
      }
    ]
  },
  rippleFlow: {
    label: "Ripple Flow",
    settingsHeader: "Ripple Flow Settings",
    options: [
      {
        key: "mode",
        label: "Mode",
        choices: [
          { value: "sideRipples", label: "Side Ripples" },
          { value: "flatRipples", label: "Flat Ripples" }
        ]
      },
      {
        key: "intensity",
        label: "Intensity",
        choices: [
          { value: "low", label: "Low" },
          { value: "medium", label: "Medium" },
          { value: "high", label: "High" }
        ]
      },
      {
        key: "sensitivity",
        label: "Sensitivity",
        choices: [
          { value: "low", label: "Low" },
          { value: "medium", label: "Medium" },
          { value: "high", label: "High" }
        ]
      },
      {
        key: "colorStyle",
        label: "Color",
        choices: [
          { value: "red", label: "Red" },
          { value: "blue", label: "Blue" },
          { value: "white", label: "White" }
        ]
      }
    ]
  },
  snowBubbleParticles: {
    label: "Snow Particles",
    settingsHeader: "Snow Particles Settings",
    options: [
      {
        key: "fallArea",
        label: "Snowfall Area",
        choices: [
          { value: "middle", label: "Middle Section" },
          { value: "fullWidth", label: "Entire Top Border" }
        ]
      },
      {
        key: "density",
        label: "Density",
        choices: [
          { value: "low", label: "Low" },
          { value: "medium", label: "Medium" },
          { value: "high", label: "High" }
        ]
      },
      {
        key: "motionStyle",
        label: "Motion Style",
        choices: [
          { value: "calm", label: "Calm" },
          { value: "balanced", label: "Balanced" },
          { value: "energetic", label: "Energetic" }
        ]
      },
      {
        key: "glowStrength",
        label: "Glow Strength",
        choices: [
          { value: "soft", label: "Soft" },
          { value: "medium", label: "Medium" },
          { value: "strong", label: "Strong" }
        ]
      },
      {
        key: "particleSize",
        label: "Particle Size",
        choices: [
          { value: "small", label: "Small" },
          { value: "medium", label: "Medium" },
          { value: "large", label: "Large" }
        ]
      }
    ]
  },
  edgeCrystals: {
    label: "Edge Crystals",
    settingsHeader: "Edge Crystals Settings",
    options: [
      {
        key: "flutterStyle",
        label: "Flutter Style",
        choices: [
          { value: "soft", label: "Soft" },
          { value: "balanced", label: "Balanced" },
          { value: "energetic", label: "Energetic" }
        ]
      },
      {
        key: "density",
        label: "Density",
        choices: [
          { value: "low", label: "Low" },
          { value: "medium", label: "Medium" },
          { value: "high", label: "High" }
        ]
      },
      {
        key: "glowStrength",
        label: "Glow Strength",
        choices: [
          { value: "soft", label: "Soft" },
          { value: "medium", label: "Medium" },
          { value: "strong", label: "Strong" }
        ]
      },
      {
        key: "colorStyle",
        label: "Color Style",
        choices: [
          { value: "blue", label: "Blue" },
          { value: "purple", label: "Purple" },
          { value: "red", label: "Red" },
          { value: "white", label: "White" }
        ]
      },
      {
        key: "edgeMode",
        label: "Edge Mode",
        choices: [
          { value: "left", label: "Left" },
          { value: "right", label: "Right" },
          { value: "both", label: "Both" }
        ]
      }
    ]
  },
  sideBraids: {
    label: "Side Braids",
    settingsHeader: "Side Braids Settings",
    options: [
      {
        key: "colorStyle",
        label: "Color Style",
        choices: [
          { value: "cyanPink", label: "Cyan & Pink" },
          { value: "bluePurple", label: "Blue & Purple" },
          { value: "redBlue", label: "Red & Blue" },
          { value: "white", label: "White" }
        ]
      },
      {
        key: "braidWidth",
        label: "Braid Width",
        choices: [
          { value: "thin", label: "Thin" },
          { value: "medium", label: "Medium" },
          { value: "thick", label: "Thick" },
          { value: "custom", label: "Custom" }
        ]
      },
      {
        key: "motionStyle",
        label: "Motion Style",
        choices: [
          { value: "calm", label: "Calm" },
          { value: "balanced", label: "Balanced" },
          { value: "energetic", label: "Energetic" }
        ]
      },
      {
        key: "braidDensity",
        label: "Braid Density",
        choices: [
          { value: "sparse", label: "Sparse" },
          { value: "medium", label: "Medium" },
          { value: "dense", label: "Dense" }
        ]
      },
      {
        key: "flowDirection",
        label: "Flow Direction",
        choices: [
          { value: "topDown", label: "Top Down" },
          { value: "bottomUp", label: "Bottom Up" }
        ]
      },
      {
        key: "glowStrength",
        label: "Glow Strength",
        choices: [
          { value: "soft", label: "Soft" },
          { value: "medium", label: "Medium" },
          { value: "strong", label: "Strong" }
        ]
      }
    ]
  }
};

let isMenuOpen = false;

const ICONS = {
  waveform: `<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10v4"/><path d="M6 6v12"/><path d="M9 3v18"/><path d="M12 7v10"/><path d="M15 5v14"/><path d="M18 8v8"/><path d="M21 10v4"/></svg>`,
  pause: `<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><rect x="14" y="4" width="4" height="16" rx="1"/><rect x="6" y="4" width="4" height="16" rx="1"/></svg>`,
  play: `<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polygon points="6 3 20 12 6 21 6 3"/></svg>`,
  reload: `<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.72 2.78L21 8"/><polyline points="21 3 21 8 16 8"/></svg>`,
  visualizerMode: `<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="2" y1="14" x2="6" y2="14"/><line x1="10" y1="8" x2="14" y2="8"/><line x1="18" y1="16" x2="22" y2="16"/></svg>`,
  settings: `<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>`,
  settingsOption: `<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>`,
  colorStyle: `<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22C17.52 22 22 17.52 22 12S17.52 2 12 2 2 6.48 2 12s4.48 10 10 10zm1-10a1 1 0 1 0 0-2 1 1 0 0 0 0 2zm-4 0a1 1 0 1 0 0-2 1 1 0 0 0 0 2zm2-4a1 1 0 1 0 0-2 1 1 0 0 0 0 2zm0 8a1 1 0 1 0 0-2 1 1 0 0 0 0 2z"/></svg>`,
  barThickness: `<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="21" y1="4" x2="14" y2="4"/><line x1="10" y1="4" x2="3" y2="4"/><line x1="21" y1="12" x2="12" y2="12"/><line x1="8" y1="12" x2="3" y2="12"/><line x1="21" y1="20" x2="16" y2="20"/><line x1="12" y1="20" x2="3" y2="20"/><line x1="14" y1="2" x2="14" y2="6"/><line x1="8" y1="10" x2="8" y2="14"/><line x1="16" y1="18" x2="16" y2="22"/></svg>`,
  sensitivity: `<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="m12 14 4-4"/><path d="M3.34 19a10 10 0 1 1 17.32 0"/></svg>`,
  barCount: `<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="4" y1="9" x2="20" y2="9"/><line x1="4" y1="15" x2="20" y2="15"/><line x1="10" y1="3" x2="8" y2="21"/><line x1="16" y1="3" x2="14" y2="21"/></svg>`,
  reset: `<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><polyline points="3 3 3 8 8 8"/></svg>`,
  globe: `<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>`,
  github: `<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M9 19c-5 1.5-5-2.5-7-3m14 6v-3.87a3.37 3.37 0 0 0-.94-2.61c3.14-.35 6.44-1.54 6.44-7A5.44 5.44 0 0 0 20 4.77 5.07 5.07 0 0 0 19.91 1S18.73.65 16 2.48a13.38 13.38 0 0 0-7 0C6.27.65 5.09 1 5.09 1A5.07 5.07 0 0 0 5 4.77a5.44 5.44 0 0 0-1.5 3.78c0 5.42 3.3 6.61 6.44 7A3.37 3.37 0 0 0 9 18.13V22"/></svg>`,
  quit: `<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M18.36 6.64a9 9 0 1 1-12.73 0"/><line x1="12" y1="2" x2="12" y2="12"/></svg>`,
  chevron: `<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>`,
  mail: `<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path></svg>`,
  eye: `<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>`,
  eyeOff: `<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>`
};

function getContextMenuStructure() {
  const currentTheme = visualizerState.selectedTheme;
  const isPaused = visualizerState.paused;
  const isHidden = visualizerState.hidden;
  const version = visualizerState.version || '2.6.0';
  const helperConnected = visualizerState.helperConnected || (latestSource === 'helper');

  const structure = [
    { type: 'title', label: `Paraline ${version}` },
    {
      type: 'status',
      label: helperConnected ? 'Audio Capture: Live' : 'Audio Capture: Fallback',
      isLive: helperConnected,
      icon: ICONS.waveform
    },
    { type: 'divider' },
    {
      type: 'item',
      label: 'Open Settings',
      icon: ICONS.settings,
      action: () => {
        window.visualizerSettings.action('open-settings');
      }
    },
    {
      type: 'item',
      label: 'Contact & Feedback',
      icon: ICONS.mail,
      action: () => {
        window.visualizerSettings.action('open-contact');
      }
    },
    { type: 'divider' },
    
    {
      type: 'item',
      label: isPaused ? 'Resume Visualizer' : 'Pause Visualizer',
      icon: isPaused ? ICONS.play : ICONS.pause,
      action: () => {
        window.visualizerSettings.action('toggle-paused');
      }
    },
    {
      type: 'item',
      label: isHidden ? 'Show Visualizer' : 'Hide Visualizer',
      icon: isHidden ? ICONS.eye : ICONS.eyeOff,
      action: () => {
        window.visualizerSettings.action('toggle-hide');
      }
    },
    {
      type: 'item',
      label: 'Reload Visualizer',
      icon: ICONS.reload,
      action: () => {
        window.visualizerSettings.action('reload');
      }
    },
    {
      type: 'item',
      label: 'Desktop Lyrics (Beta)',
      checked: !!(visualizerState.desktopLyrics && visualizerState.desktopLyrics.enabled),
      action: () => {
        window.visualizerSettings.update({
          desktopLyrics: {
            enabled: !(visualizerState.desktopLyrics && visualizerState.desktopLyrics.enabled)
          }
        });
      }
    },
    {
      type: 'item',
      label: 'Visualizer Mode',
      icon: ICONS.visualizerMode,
      submenu: Object.keys(THEME_INFOS).map(themeId => ({
        type: 'item',
        label: THEME_INFOS[themeId].label,
        checked: currentTheme === themeId,
        action: () => {
          window.visualizerSettings.update({ selectedTheme: themeId });
        }
      }))
    }
  ];

  // Add the settings of the currently selected theme
  const activeThemeInfo = THEME_INFOS[currentTheme];
  if (activeThemeInfo) {
    structure.push({ type: 'divider' });
    structure.push({
      type: 'header',
      label: activeThemeInfo.settingsHeader,
      icon: ICONS.settings
    });

    if (activeThemeInfo.options && activeThemeInfo.options.length > 0) {
      activeThemeInfo.options.forEach(opt => {
        const currentVal = visualizerState[currentTheme]?.[opt.key];
        
        let optionIcon = ICONS.settings;
        const lowerLabel = opt.label.toLowerCase();
        if (opt.iconKey && ICONS[opt.iconKey]) {
          optionIcon = ICONS[opt.iconKey];
        } else if (lowerLabel.includes('color')) {
          optionIcon = ICONS.colorStyle;
        } else if (lowerLabel.includes('thickness') || lowerLabel.includes('size')) {
          optionIcon = ICONS.barThickness;
        } else if (lowerLabel.includes('sensitivity') || lowerLabel.includes('speed') || lowerLabel.includes('intensity') || lowerLabel.includes('motion')) {
          optionIcon = ICONS.sensitivity;
        } else if (lowerLabel.includes('count') || lowerLabel.includes('density') || lowerLabel.includes('area') || lowerLabel.includes('behavior') || lowerLabel.includes('mode')) {
          optionIcon = ICONS.barCount;
        }

        structure.push({
          type: 'item',
          label: opt.label,
          icon: optionIcon,
          submenu: opt.choices.map(choice => ({
            type: 'item',
            label: choice.label,
            checked: currentVal === choice.value,
            action: () => {
              window.visualizerSettings.update({
                [currentTheme]: {
                  [opt.key]: choice.value
                }
              });
            }
          }))
        });
      });
    }
  }

  // Reset theme settings and reset all settings
  structure.push({ type: 'divider' });
  const themeLabel = THEME_INFOS[currentTheme]?.label || 'Theme';
  structure.push({
    type: 'item',
    label: `Reset ${themeLabel} Settings`,
    icon: ICONS.reset,
    action: () => {
      window.visualizerSettings.action('reset-theme');
    }
  });
  structure.push({
    type: 'item',
    label: 'Reset All Settings',
    icon: ICONS.reset,
    action: () => {
      window.visualizerSettings.action('reset-all');
    }
  });

  // Open Landing Page, View GitHub Repository
  structure.push({ type: 'divider' });
  structure.push({
    type: 'item',
    label: 'Open Landing Page',
    icon: ICONS.globe,
    action: () => {
      window.visualizerSettings.action('open-url', 'https://paraline.vercel.app');
    }
  });
  structure.push({
    type: 'item',
    label: 'View GitHub Repository',
    icon: ICONS.github,
    action: () => {
      window.visualizerSettings.action('open-url', 'https://github.com/SamXop123/Paraline');
    }
  });

  // Quit App
  structure.push({ type: 'divider' });
  structure.push({
    type: 'item',
    label: 'Quit App',
    icon: ICONS.quit,
    action: () => {
      window.visualizerSettings.action('quit');
    }
  });

  return structure;
}

function buildMenuDOM(items, container, subDirectionLeft) {
  items.forEach(item => {
    if (item.type === 'label') {
      const el = document.createElement("div");
      el.className = "menu-label";
      el.textContent = item.label;
      container.appendChild(el);
    } else if (item.type === 'divider') {
      const el = document.createElement("div");
      el.className = "menu-divider";
      container.appendChild(el);
    } else if (item.type === 'title') {
      const el = document.createElement("div");
      el.className = "menu-item menu-title disabled";
      
      const labelEl = document.createElement("div");
      labelEl.className = "item-label";
      labelEl.textContent = item.label;
      el.appendChild(labelEl);

      container.appendChild(el);
    } else if (item.type === 'status' || item.type === 'header' || item.type === 'item') {
      const el = document.createElement("div");
      el.className = "menu-item";
      
      if (item.type === 'status') {
        el.classList.add("menu-status", "disabled");
      } else if (item.type === 'header') {
        el.classList.add("menu-header", "disabled");
      } else if (item.disabled) {
        el.classList.add("disabled");
      }

      if (subDirectionLeft && item.submenu) {
        el.classList.add("submenu-left");
      }

      // Checkmark or Icon column
      if (item.checked !== undefined) {
        const iconEl = document.createElement("div");
        iconEl.className = "item-icon";
        if (item.checked) {
          iconEl.innerHTML = `<svg class="checkmark" xmlns="http://www.w3.org/2000/svg" width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>`;
        }
        el.appendChild(iconEl);
      } else if (item.icon) {
        const iconEl = document.createElement("div");
        iconEl.className = "item-icon";
        iconEl.innerHTML = item.icon;
        el.appendChild(iconEl);
      } else {
        const spacerEl = document.createElement("div");
        spacerEl.className = "item-icon-spacer";
        el.appendChild(spacerEl);
      }

      // Label
      const labelEl = document.createElement("div");
      labelEl.className = "item-label";
      labelEl.textContent = item.label;
      el.appendChild(labelEl);

      // Submenu and Chevrons
      if (item.submenu) {
        const chevronEl = document.createElement("div");
        chevronEl.className = "item-chevron";
        chevronEl.innerHTML = ICONS.chevron;
        el.appendChild(chevronEl);

        const submenuContainer = document.createElement("div");
        submenuContainer.className = "submenu";
        // Recursively build submenu
        buildMenuDOM(item.submenu, submenuContainer, subDirectionLeft);
        el.appendChild(submenuContainer);
      }

      // Action listener
      if (item.action && item.type === 'item') {
        el.addEventListener("click", (e) => {
          e.stopPropagation();
          item.action();
          closeMenu();
        });
      }

      container.appendChild(el);
    }
  });
}

function showMenu(x, y, trayBounds, inOverflow, taskbarPosition) {
  const menuContainer = document.getElementById("context-menu");
  if (!menuContainer) {
    closeMenu(true);
    return;
  }

  isMenuOpen = true;

  try {
    // 1. Clear previous menu content
    menuContainer.innerHTML = "";

    // 2. Build the menu tree
    const structure = getContextMenuStructure();

    // 3. Calculate bounds and submenu direction
    // Temporarily show container to measure actual height and width
    menuContainer.style.visibility = "hidden";
    menuContainer.classList.remove("hidden");

    // Build DOM first so we can measure it
    buildMenuDOM(structure, menuContainer, false);

    const actualWidth = menuContainer.offsetWidth || 240;
    const actualHeight = menuContainer.offsetHeight || 440;

    // Reset visibility state
    menuContainer.innerHTML = "";
    menuContainer.classList.add("hidden");
    menuContainer.style.visibility = "";

    let targetX = x;
    let targetY = y;

    const halfWidth = window.innerWidth / 2;
    const halfHeight = window.innerHeight / 2;

    if (x > halfWidth) {
      // Right side: place menu to the left of the cursor
      targetX = x - actualWidth - 5;
    } else {
      // Left side: place menu to the right of the cursor
      targetX = x + 5;
    }

    if (y > halfHeight) {
      // Bottom side: place menu above the cursor
      targetY = y - actualHeight - 5;
    } else {
      // Top side: place menu below the cursor
      targetY = y + 5;
    }

    // Clamping to screen boundaries (ensuring at least 10px buffer)
    if (targetX < 10) targetX = 10;
    if (targetY < 10) targetY = 10;
    if (targetX + actualWidth > window.innerWidth - 10) {
      targetX = window.innerWidth - actualWidth - 10;
    }
    if (targetY + actualHeight > window.innerHeight - 10) {
      targetY = window.innerHeight - actualHeight - 10;
    }

    const subDirectionLeft = (targetX + actualWidth + 200 > window.innerWidth);

    // 4. Populate DOM for real
    buildMenuDOM(structure, menuContainer, subDirectionLeft);

    // 5. Position and show the menu
    menuContainer.style.left = `${targetX}px`;
    menuContainer.style.top = `${targetY}px`;
    menuContainer.classList.remove("hidden");

    // 6. Show the click-capturing shield
    const menuShield = document.getElementById("menu-shield");
    if (menuShield) {
      menuShield.classList.remove("hidden");
    }

    // 7. Intercept mouse events only after the menu and shield actually render
    if (window.visualizerSettings && typeof window.visualizerSettings.setIgnoreMouseEvents === 'function') {
      window.visualizerSettings.setIgnoreMouseEvents(false);
    }
  } catch (error) {
    console.error("[Paraline] Failed to render context menu:", error);
    closeMenu(true);
  }
}

function closeMenu(force = false) {
  if (!isMenuOpen && !force) return;
  isMenuOpen = false;

  const menuContainer = document.getElementById("context-menu");
  const menuShield = document.getElementById("menu-shield");

  if (menuContainer) {
    menuContainer.classList.add("hidden");
  }
  if (menuShield) {
    menuShield.classList.add("hidden");
  }

  // Restore click-through on window
  if (window.visualizerSettings && typeof window.visualizerSettings.setIgnoreMouseEvents === 'function') {
    window.visualizerSettings.setIgnoreMouseEvents(true);
  }
}

// Event listeners setup
const menuShield = document.getElementById("menu-shield");
if (menuShield) {
  menuShield.addEventListener('click', (e) => {
    e.stopPropagation();
    closeMenu();
  });
  menuShield.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    e.stopPropagation();
    closeMenu();
  });
}

window.addEventListener('blur', () => {
  closeMenu();
});

// Listen for context menu request from tray click
if (window.visualizerSettings && typeof window.visualizerSettings.onShowMenu === 'function') {
  window.visualizerSettings.onShowMenu((menuPos) => {
    if (menuPos && typeof menuPos.x === 'number' && typeof menuPos.y === 'number') {
      showMenu(menuPos.x, menuPos.y, menuPos.trayBounds, menuPos.inOverflow, menuPos.taskbarPosition);
    }
  });
}

// Press Escape key to close the menu
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    closeMenu();
  }
});


