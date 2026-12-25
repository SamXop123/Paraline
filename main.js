const isTestEnv = process.env.NODE_ENV === 'test' || 
                  process.env.npm_lifecycle_event === 'test' || 
                  (process.argv && process.argv.some(arg => arg.includes('test')));

if (process.platform === 'linux' && !isTestEnv) {
  require('./linux/main.js');
  return;
}

const { app, BrowserWindow, ipcMain, Menu, Tray, nativeImage, screen, shell, dialog, nativeTheme, systemPreferences, powerMonitor, globalShortcut } = require("electron");
const path = require("path");
const fs = require("fs");
const { createAudioBridge } = require("./audioBridge");
const { createLyricsService } = require("./lyricsService");
const { createDefaultSettings, createSettingsStore, createThemeDefaults, sanitizeSettings } = require("./settingsStore");
const { filterDisplays, computeDisplayContexts, formatDisplayLabel } = require("./multiMonitorHelper");
const { submitContactMessage } = require("./contactService");
const ThemeAgent = require('./themeAgent');
const { autoUpdater } = require("electron-updater");

const overlayWindows = new Map();
const lyricsWindows = new Map();
const overlayMenuWindowIds = new Set();
let displayContexts = new Map();
let lastBridgeMode = null;
let lastBridgeReason = null;
let audioBridge;
let lyricsService = null;
let fakeTimer;
let isQuitting = false;
let isReconcilingDisplays = false;
let isReconcilingLyricsWindows = false;
let latestMediaState = {
  active: false,
  title: "",
  artist: "",
  album: "",
  status: "closed",
  positionMs: 0,
  durationMs: 0,
  updatedAtMs: 0,
  sourceAppId: ""
};
let currentLyricsTrackKey = "";
let currentLyricsResult = null;
let tray;
let isPaused = false;
let wasPausedBeforeSleep = false;
let isHidden = false;
let globalShortcutsSuspended = false;
let shortcutRegistrationFailures = {};
let settingsStore;
let visualizerSettings;
let settingsWindow;
let onboardingWindow;
let themeAgent;

// --- Focus Mode state ---
let focusModeTimer = null;
let focusModeCurrentlyDimmed = false;

function showOnboardingWindow() {
  if (!onboardingWindow || onboardingWindow.isDestroyed()) {
    return;
  }

  console.log("[Paraline] showOnboardingWindow()");
  onboardingWindow.setAlwaysOnTop(true, "screen-saver");
  onboardingWindow.show();
  onboardingWindow.moveTop();
  onboardingWindow.focus();
}

function createOnboardingWindow() {
  console.log("[Paraline] createOnboardingWindow() called");

  if (onboardingWindow) {
    showOnboardingWindow();
    return;
  }

  onboardingWindow = new BrowserWindow({
    width: 720,
    height: 640,
    minWidth: 600,
    minHeight: 500,
    title: "Welcome to Paraline",
    icon: getWindowIconPath(),
    backgroundColor: "#08090d",
    center: true,
    resizable: true,
    show: false,
    alwaysOnTop: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      preload: path.join(__dirname, "preload.js")
    }
  });
  onboardingWindow.setMenu(null);

  onboardingWindow.loadFile("onboarding.html");

  onboardingWindow.once("ready-to-show", () => {
    console.log("[Paraline] onboarding ready-to-show");
    showOnboardingWindow();
  });

  onboardingWindow.webContents.once("did-finish-load", () => {
    console.log("[Paraline] onboarding did-finish-load");

    if (onboardingWindow && !onboardingWindow.isDestroyed() && !onboardingWindow.isVisible()) {
      console.log("[Paraline] onboarding fallback show after did-finish-load");
      showOnboardingWindow();
    }
  });

  onboardingWindow.webContents.on("did-fail-load", (_event, errorCode, errorDescription) => {
    console.error("[Paraline] onboarding did-fail-load:", errorCode, errorDescription);
  });

  onboardingWindow.on("closed", () => {
    onboardingWindow = null;
  });
}

function shouldShowOnboarding() {
  return visualizerSettings && visualizerSettings.onboardingSeen !== true;
}

function markOnboardingSeen() {
  if (visualizerSettings.onboardingSeen === true) {
    return;
  }

  updateSettings({ onboardingSeen: true });
}

function dismissOnboarding(dontShowAgain) {
  if (dontShowAgain) {
    markOnboardingSeen();
  }

  if (onboardingWindow && !onboardingWindow.isDestroyed()) {
    onboardingWindow.close();
  }
}

function createSettingsWindow() {
  if (settingsWindow) {
    settingsWindow.focus();
    return;
  }
  settingsWindow = new BrowserWindow({
    width: 900,
    height: 650,
    minWidth: 800,
    minHeight: 600,
    title: "Paraline Settings",
    icon: getWindowIconPath(),
    backgroundColor: "#08090d",
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      preload: path.join(__dirname, "preload.js")
    }
  });
  settingsWindow.setMenu(null);
  settingsWindow.loadFile("settings.html");
  settingsWindow.on("closed", () => {
    settingsWindow = null;
    if (globalShortcutsSuspended) {
      globalShortcutsSuspended = false;
      registerGlobalShortcuts();
    }
  });
}

function openContactInSettings() {
  createSettingsWindow();
  if (settingsWindow) {
    if (settingsWindow.webContents.isLoading()) {
      settingsWindow.webContents.once("did-finish-load", () => {
        settingsWindow.webContents.send("settings:open-contact");
      });
    } else {
      settingsWindow.webContents.send("settings:open-contact");
    }
  }
}

const APP_VERSION = app.getVersion();

function normalizeSystemColor(rawColor, fallback = "#4facfe") {
  if (typeof rawColor !== "string") {
    return fallback;
  }

  const normalized = rawColor.trim().replace(/^#/, "");

  if (normalized.length === 8) {
    return `#${normalized.slice(0, 6)}`;
  }

  if (normalized.length === 6) {
    return `#${normalized}`;
  }

  return fallback;
}

function getSystemAppearance() {
  if (typeof nativeTheme.shouldUseDarkColorsForSystemIntegratedUI === "boolean") {
    return nativeTheme.shouldUseDarkColorsForSystemIntegratedUI ? "dark" : "light";
  }

  return nativeTheme.shouldUseDarkColors ? "dark" : "light";
}

function getSystemAccentColor() {
  if (typeof systemPreferences.getAccentColor === "function") {
    try {
      const accentColor = normalizeSystemColor(systemPreferences.getAccentColor(), "");

      if (accentColor) {
        return accentColor;
      }
    } catch (_error) {
      // Fall through to the highlight color fallback.
    }
  }

  if (typeof systemPreferences.getColor === "function") {
    try {
      return normalizeSystemColor(systemPreferences.getColor("highlight"));
    } catch (_error) {
      // Use the in-app fallback below.
    }
  }

  return "#4facfe";
}

function getSystemColorState() {
  return {
    systemAppearance: getSystemAppearance(),
    systemAccentColor: getSystemAccentColor()
  };
}

let latestWallpaperColors = ["#00f2fe", "#4facfe", "#8ee2ff"];
let wallpaperPollInterval = null;
let lastWallpaperPathNode = null;

function updateWallpaperColors(colors) {
  if (!Array.isArray(colors) || colors.length !== 3) {
    return;
  }
  if (JSON.stringify(colors) === JSON.stringify(latestWallpaperColors)) {
    return;
  }
  latestWallpaperColors = colors;
  console.log("[Paraline] New wallpaper colors:", latestWallpaperColors);
  sendVisualizerSettings();
}

function queryRegistryAndExtractColors() {
  if (process.platform !== "win32") return;
  const { exec } = require("child_process");
  exec('reg query "HKCU\\Control Panel\\Desktop" /v Wallpaper', (err, stdout) => {
    if (err || typeof stdout !== "string") return;
    const match = stdout.match(/Wallpaper\s+REG_SZ\s+(.*)/);
    if (!match || !match[1]) return;

    const wallpaperPath = match[1].trim();
    let cacheKey = wallpaperPath;
    try {
      const stat = fs.statSync(wallpaperPath);
      cacheKey = `${wallpaperPath}|${stat.mtimeMs}|${stat.size}`;
    } catch {
      return;
    }

    if (cacheKey === lastWallpaperPathNode) return;
    lastWallpaperPathNode = cacheKey;

    const colors = extractColorsFromImageNode(wallpaperPath);
    if (colors) {
      updateWallpaperColors(colors);
    }
  });
}

function extractColorsFromImageNode(wallpaperPath) {
  try {
    if (!fs.existsSync(wallpaperPath)) {
      return null;
    }
    const img = nativeImage.createFromPath(wallpaperPath);
    if (img.isEmpty()) {
      return null;
    }
    const resized = img.resize({ width: 32, height: 32 });
    const buffer = resized.toBitmap();
    
    const colorBuckets = {};
    for (let i = 0; i < buffer.length; i += 4) {
      const b = buffer[i];
      const g = buffer[i + 1];
      const r = buffer[i + 2];
      const a = buffer[i + 3];
      
      if (a < 128) continue;
      
      const qr = Math.floor(r / 16);
      const qg = Math.floor(g / 16);
      const qb = Math.floor(b / 16);
      const key = (qr << 8) | (qg << 4) | qb;
      
      if (!colorBuckets[key]) {
        colorBuckets[key] = [];
      }
      colorBuckets[key].push({ r, g, b });
    }
    
    const sortedBuckets = Object.values(colorBuckets).sort((a, b) => b.length - a.length);
    const distinctColors = [];
    
    for (const bucket of sortedBuckets) {
      let sumR = 0, sumG = 0, sumB = 0;
      for (const c of bucket) {
        sumR += c.r;
        sumG += c.g;
        sumB += c.b;
      }
      const avg = {
        r: Math.round(sumR / bucket.length),
        g: Math.round(sumG / bucket.length),
        b: Math.round(sumB / bucket.length)
      };
      
      let isDistinct = true;
      for (const selected of distinctColors) {
        const dist = Math.sqrt(
          Math.pow(avg.r - selected.r, 2) +
          Math.pow(avg.g - selected.g, 2) +
          Math.pow(avg.b - selected.b, 2)
        );
        if (dist < 45) {
          isDistinct = false;
          break;
        }
      }
      
      if (isDistinct) {
        distinctColors.push(avg);
        if (distinctColors.length === 3) break;
      }
    }
    
    if (distinctColors.length < 3) {
      for (const bucket of sortedBuckets) {
        let sumR = 0, sumG = 0, sumB = 0;
        for (const c of bucket) {
          sumR += c.r;
          sumG += c.g;
          sumB += c.b;
        }
        const avg = {
          r: Math.round(sumR / bucket.length),
          g: Math.round(sumG / bucket.length),
          b: Math.round(sumB / bucket.length)
        };
        const alreadyAdded = distinctColors.some(c => 
          Math.sqrt(Math.pow(c.r - avg.r, 2) + Math.pow(c.g - avg.g, 2) + Math.pow(c.b - avg.b, 2)) < 5
        );
        if (!alreadyAdded) {
          distinctColors.push(avg);
          if (distinctColors.length === 3) break;
        }
      }
    }
    
    if (distinctColors.length === 0) {
      distinctColors.push({ r: 79, g: 172, b: 254 });
    }
    
    while (distinctColors.length < 3) {
      const base = distinctColors[0];
      if (distinctColors.length === 1) {
        distinctColors.push({
          r: Math.max(0, Math.min(255, Math.round(base.r + 0.2 * 255))),
          g: Math.max(0, Math.min(255, Math.round(base.g + 0.2 * 255))),
          b: Math.max(0, Math.min(255, Math.round(base.b + 0.2 * 255)))
        });
      } else if (distinctColors.length === 2) {
        distinctColors.push({
          r: Math.max(0, Math.min(255, Math.round(base.r - 0.2 * 255))),
          g: Math.max(0, Math.min(255, Math.round(base.g - 0.2 * 255))),
          b: Math.max(0, Math.min(255, Math.round(base.b - 0.2 * 255)))
        });
      }
    }
    
    const hexColor = c => '#' + [c.r, c.g, c.b].map(x => x.toString(16).padStart(2, '0')).join('');
    return distinctColors.map(hexColor);
  } catch (error) {
    console.error("Error extracting colors in main process:", error);
    return null;
  }
}

function reconcileWallpaperPolling() {
  const needsNodePolling = 
    visualizerSettings && 
    visualizerSettings.colorMode === "wallpaper" && 
    (!audioBridge || audioBridge.getStatus().mode !== "helper");
    
  if (needsNodePolling) {
    if (!wallpaperPollInterval) {
      console.log("[Paraline] Starting Node.js wallpaper polling...");
      queryRegistryAndExtractColors();
      wallpaperPollInterval = setInterval(queryRegistryAndExtractColors, 5000);
    }
  } else {
    if (wallpaperPollInterval) {
      console.log("[Paraline] Stopping Node.js wallpaper polling...");
      clearInterval(wallpaperPollInterval);
      wallpaperPollInterval = null;
      lastWallpaperPathNode = null;
    }
  }
}

function reconcileWallpaperColorSource() {
  if (audioBridge) {
    audioBridge.setColorMode(visualizerSettings && visualizerSettings.colorMode);
  }
  reconcileWallpaperPolling();
}

function applyStartupSettings(launchOnStartup) {
  app.setLoginItemSettings({
    openAtLogin: launchOnStartup,
    path: process.execPath,
    args: app.isPackaged ? [] : [app.getAppPath()]
  });
}
const PROJECT_URL = "https://github.com/SamXop123/Paraline";
const LANDING_URL = "https://paraline.vercel.app";
const singleInstanceLock = app.requestSingleInstanceLock();

if (!singleInstanceLock) {
  app.quit();
}

const THEME_LABELS = {
  ambientWave: "Ambient Wave",
  reactiveBorder: "Reactive Border",
  flowBorder: "Flow Border",
  sideBars: "Side Bars",
  flatRipples: "Pulse Lines",
  dotParticles: "Dot Particles",
  rippleFlow: "Ripple Flow",
  snowBubbleParticles: "Snow Particles",
  edgeCrystals: "Edge Crystals",
  sideBraids: "Side Braids",
  auroraDrift: "Aurora Drift",
  crimsonDusk: "Crimson Dusk",
  synthwaveHorizon: "Synthwave Horizon",
  polaris: "Polaris",
  frostbite: "Frostbite",
  eventHorizon: "Event Horizon",
  liquidChrome: "Liquid Chrome",
  bioluminescence: "Bioluminescence",
  patronusMist: "Patronus Mist",
  bloodlines: "Bloodlines"
};

function getActiveOverlayWindows() {
  return Array.from(overlayWindows.values()).filter((overlayWindow) => (
    overlayWindow && !overlayWindow.isDestroyed()
  ));
}

function hasActiveOverlayWindows() {
  return getActiveOverlayWindows().length > 0;
}

function getOverlayWindowFromWebContents(webContents) {
  return getActiveOverlayWindows().find((overlayWindow) => (
    overlayWindow.webContents.id === webContents.id
  ));
}

function applyOverlayClickThrough(overlayWindow) {
  if (!overlayWindow || overlayWindow.isDestroyed()) {
    return;
  }

  if (overlayMenuWindowIds.has(overlayWindow.id)) {
    return;
  }

  // Use native OS-level passthrough without mouse forwarding so clicks always
  // reach windows underneath regardless of renderer frame pacing or load state.
  overlayWindow.setIgnoreMouseEvents(true);
}

function closeAllOverlayMenus() {
  overlayMenuWindowIds.clear();
  for (const overlayWindow of getActiveOverlayWindows()) {
    overlayWindow.setIgnoreMouseEvents(true);
  }
}

function applyOverlayWindowDisplayState(overlayWindow, display) {
  if (!overlayWindow || overlayWindow.isDestroyed()) {
    return;
  }

  const { bounds } = display;
  overlayWindow.setBounds(bounds);

  const isTopmost = visualizerSettings ? visualizerSettings.alwaysOnTop !== false : true;
  if (isTopmost) {
    overlayWindow.setAlwaysOnTop(true, "screen-saver");
    overlayWindow.moveTop();
  } else {
    overlayWindow.setAlwaysOnTop(false);
    if (typeof overlayWindow.moveBottom === "function") {
      overlayWindow.moveBottom();
    }
  }

  overlayWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  applyOverlayClickThrough(overlayWindow);
}

function refreshOverlayZOrder() {
  if (isHidden) {
    return;
  }

  const isTopmost = visualizerSettings ? visualizerSettings.alwaysOnTop !== false : true;

  for (const overlayWindow of getActiveOverlayWindows()) {
    if (!overlayWindow || overlayWindow.isDestroyed()) {
      continue;
    }

    if (isTopmost) {
      // Toggling setAlwaysOnTop forces Windows DWM to bypass Electron's internal
      // equality cache and execute Win32 SetWindowPos(HWND_TOPMOST)
      overlayWindow.setAlwaysOnTop(false);
      overlayWindow.setAlwaysOnTop(true, "screen-saver");
      overlayWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
      overlayWindow.moveTop();
    } else {
      overlayWindow.setAlwaysOnTop(false);
      overlayWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
      if (typeof overlayWindow.moveBottom === "function") {
        overlayWindow.moveBottom();
      }
    }

    // Re-assert WS_EX_TRANSPARENT after SetWindowPos/alwaysOnTop changes on Windows.
    applyOverlayClickThrough(overlayWindow);
  }
}

function destroyOverlayWindowForDisplay(displayId) {
  const overlayWindow = overlayWindows.get(displayId);
  overlayWindows.delete(displayId);

  if (overlayWindow && !overlayWindow.isDestroyed()) {
    overlayMenuWindowIds.delete(overlayWindow.id);
    overlayWindow.destroy();
  }
}

function destroyAllOverlayWindows() {
  for (const displayId of Array.from(overlayWindows.keys())) {
    destroyOverlayWindowForDisplay(displayId);
  }
}

function createOverlayWindow(display) {
  const existingOverlayWindow = overlayWindows.get(display.id);

  if (existingOverlayWindow && !existingOverlayWindow.isDestroyed()) {
    applyOverlayWindowDisplayState(existingOverlayWindow, display);
    return existingOverlayWindow;
  }

  const { bounds } = display;

  const overlayWindow = new BrowserWindow({
    x: bounds.x,
    y: bounds.y,
    width: bounds.width,
    height: bounds.height,
    transparent: true,
    frame: false,
    alwaysOnTop: visualizerSettings ? visualizerSettings.alwaysOnTop !== false : true,
    resizable: false,
    movable: false,
    fullscreenable: false,
    skipTaskbar: true,
    hasShadow: false,
    focusable: false,
    show: false,
    backgroundColor: "#00000000",
    icon: getWindowIconPath(),
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      preload: path.join(__dirname, "preload.js")
    }
  });

  overlayWindow.displayId = display.id;
  overlayWindows.set(display.id, overlayWindow);
  applyOverlayWindowDisplayState(overlayWindow, display);
  overlayWindow.showInactive();
  applyOverlayClickThrough(overlayWindow);
  overlayWindow.loadFile("index.html");

  overlayWindow.once("ready-to-show", () => {
    applyOverlayClickThrough(overlayWindow);
  });

  overlayWindow.webContents.on("did-finish-load", () => {
    overlayMenuWindowIds.delete(overlayWindow.id);
    applyOverlayClickThrough(overlayWindow);
    setTimeout(() => {
      sendVisualizerSettingsToWindow(overlayWindow, display.id);
      sendFocusModeOpacityToWindow(overlayWindow, getCurrentFocusModeOpacity());
    }, 100);
  });

  overlayWindow.on("blur", () => {
    if (overlayMenuWindowIds.has(overlayWindow.id)) {
      overlayMenuWindowIds.delete(overlayWindow.id);
      applyOverlayClickThrough(overlayWindow);
    }
  });

  overlayWindow.on("closed", () => {
    overlayMenuWindowIds.delete(overlayWindow.id);
    if (overlayWindows.get(display.id) === overlayWindow) {
      overlayWindows.delete(display.id);
    }

    const allDisplays = screen.getAllDisplays();
    const primaryDisplay = screen.getPrimaryDisplay();
    const multiMonitorConfig = visualizerSettings?.multiMonitor || {};
    const expectedCount = filterDisplays(allDisplays, primaryDisplay, multiMonitorConfig).length;

    if (!isQuitting && !isReconcilingDisplays && overlayWindows.size < expectedCount) {
      reconcileOverlayWindows();
    }
  });

  return overlayWindow;
}

function updateDisplayContexts() {
  const allDisplays = screen.getAllDisplays();
  if (allDisplays.length === 0) {
    displayContexts.clear();
    return;
  }

  const primaryDisplay = screen.getPrimaryDisplay();
  const multiMonitorConfig = visualizerSettings?.multiMonitor || {};
  const mainTheme = visualizerSettings?.selectedTheme || "ambientWave";
  const secondaryTheme = visualizerSettings?.dualTheme?.secondaryTheme || "none";

  const filteredDisplays = filterDisplays(allDisplays, primaryDisplay, multiMonitorConfig);
  displayContexts = computeDisplayContexts(
    filteredDisplays,
    primaryDisplay,
    multiMonitorConfig,
    mainTheme,
    secondaryTheme
  );
}

function reconcileOverlayWindows() {
  const allDisplays = screen.getAllDisplays();

  if (allDisplays.length === 0) {
    return;
  }

  const primaryDisplay = screen.getPrimaryDisplay();
  const multiMonitorConfig = visualizerSettings?.multiMonitor || {};
  const filteredDisplays = filterDisplays(allDisplays, primaryDisplay, multiMonitorConfig);

  isReconcilingDisplays = true;

  try {
    const activeDisplayIds = new Set();

    for (const display of filteredDisplays) {
      activeDisplayIds.add(display.id);
      createOverlayWindow(display);
    }

    for (const displayId of Array.from(overlayWindows.keys())) {
      if (!activeDisplayIds.has(displayId)) {
        destroyOverlayWindowForDisplay(displayId);
      }
    }
  } finally {
    isReconcilingDisplays = false;
  }
}

const THEME_ACCENT_PRESETS = Object.freeze({
  ambientWave: { blue: "#00f2fe", purple: "#a855f7", warm: "#fb923c" },
  reactiveBorder: { rainbow: "#38bdf8", neonBlue: "#00f2fe", neonPurple: "#c084fc", warmGlow: "#fb923c" },
  flowBorder: { rainbow: "#38bdf8", cool: "#22d3ee", warm: "#f97316" },
  sideBars: { white: "#f8fafc", yellow: "#fde047", aqua: "#22d3ee", multicolor: "#a78bfa" },
  flatRipples: { red: "#fb7185", blue: "#38bdf8", white: "#f1f5f9", multicolor: "#a78bfa" },
  dotParticles: { default: "#38bdf8" },
  rippleFlow: { red: "#fb7185", blue: "#38bdf8", white: "#e2e8f0" },
  snowBubbleParticles: { default: "#e0f2fe" },
  edgeCrystals: { blue: "#38bdf8", purple: "#c084fc", red: "#fb7185", white: "#f8fafc" },
  sideBraids: { cyanPink: "#22d3ee", bluePurple: "#818cf8", redBlue: "#f472b6", white: "#f8fafc" },
  auroraDrift: { cyanViolet: "#22d3ee", emeraldSky: "#34d399", sunsetDream: "#fb7185", frozenBlue: "#93c5fd", monochrome: "#e2e8f0" },
  crimsonDusk: { default: "#f43f5e" },
  synthwaveHorizon: { outrun: "#f472b6", sunset: "#fb923c", neonPink: "#ff007f", electricCyan: "#00f2fe" },
  patronusMist: { silver: "#dbeafe", iceBlue: "#7dd3fc", moonlight: "#a5b4fc", twilight: "#c084fc" },
  bloodlines: { bloodline: "#ef4444", winterBlood: "#f87171", wildfire: "#34d399", obsidianGold: "#fbbf24" },
  polaris: { polar: "#38bdf8", glacial: "#e0f2fe", twilight: "#a78bfa" },
  frostbite: { glacier: "#8fd0f5", silver: "#e2e8f0", midnight: "#38bdf8" },
  eventHorizon: { gargantua: "#fb923c", singularity: "#f59e0b", crimsonNova: "#ef4444", monolith: "#94a3b8" },
  liquidChrome: { iridescent: "#67e8f9", mercury: "#e2e8f0", obsidianChrome: "#94a3b8", roseTitanium: "#f9a8d4" },
  bioluminescence: { abyssal: "#2dd4bf", seafoam: "#5eead4", coralViolet: "#c084fc", moonJelly: "#93c5fd" }
});

function resolveThemeAccentColor(settings = visualizerSettings) {
  if (!settings) {
    return "#38bdf8";
  }

  if (settings.colorMode === "adaptive") {
    return getSystemAccentColor();
  }

  if (settings.colorMode === "wallpaper" && Array.isArray(latestWallpaperColors) && latestWallpaperColors.length > 0) {
    return latestWallpaperColors[0];
  }

  const themeId = settings.selectedTheme || "ambientWave";
  const themeCfg = settings[themeId] || {};
  const styleKey = themeCfg.colorStyle || themeCfg.tone || themeCfg.colorPalette || "default";

  if (styleKey === "custom") {
    if (Array.isArray(themeCfg.customColors) && typeof themeCfg.customColors[0] === "string") {
      return themeCfg.customColors[0];
    }
    if (Array.isArray(settings.customColors) && typeof settings.customColors[0] === "string") {
      return settings.customColors[0];
    }
  }

  const presetMap = THEME_ACCENT_PRESETS[themeId];
  if (presetMap) {
    return presetMap[styleKey] || presetMap.default || Object.values(presetMap)[0] || "#38bdf8";
  }

  if (Array.isArray(settings.customColors) && typeof settings.customColors[0] === "string") {
    return settings.customColors[0];
  }

  return "#38bdf8";
}

function getNativeHwndString(targetWindow) {
  if (!targetWindow || targetWindow.isDestroyed() || typeof targetWindow.getNativeWindowHandle !== "function") {
    return null;
  }

  try {
    const buf = targetWindow.getNativeWindowHandle();
    if (!Buffer.isBuffer(buf) || buf.length < 4) {
      return null;
    }
    if (buf.length >= 8) {
      return buf.readBigUInt64LE(0).toString(10);
    }
    return String(buf.readUInt32LE(0));
  } catch (_err) {
    return null;
  }
}

function getActiveLyricsWindows() {
  return Array.from(lyricsWindows.values()).filter((win) => (
    win && !win.isDestroyed()
  ));
}

function getLyricsWindowHwndList() {
  const handles = [];
  for (const win of getActiveLyricsWindows()) {
    const hwnd = getNativeHwndString(win);
    if (hwnd) {
      handles.push(hwnd);
    }
  }
  return handles;
}

let lastLyricsStateBroadcastSig = "";
let lastLyricsStatusBroadcastSig = "";
let lastLyricsAudioSentAt = 0;
let lyricsPausedHideTimer = null;
let lyricsPausedAutoHidden = false;

function clearLyricsPauseTimer() {
  if (lyricsPausedHideTimer) {
    clearTimeout(lyricsPausedHideTimer);
    lyricsPausedHideTimer = null;
  }
}

function buildLyricsStatusPayload() {
  const enabled = Boolean(visualizerSettings?.desktopLyrics?.enabled);
  const media = latestMediaState || {};
  const title = media.title || "";
  const artist = media.artist || "";
  const active = Boolean(media.active && title);
  const lyricsMode = currentLyricsResult ? currentLyricsResult.mode : "none";
  const lineCount = currentLyricsResult?.mode === "synced"
    ? (currentLyricsResult.lines?.length || 0)
    : (currentLyricsResult?.mode === "plain" ? (currentLyricsResult.plainLines?.length || 0) : 0);

  return {
    enabled,
    active,
    status: active ? (media.status || "stopped") : "stopped",
    pausedAutoHidden: Boolean(lyricsPausedAutoHidden),
    title,
    artist,
    sourceApp: media.sourceApp || "",
    lyricsMode,
    instrumental: Boolean(currentLyricsResult?.instrumental),
    lineCount
  };
}

function sendLyricsStatusToSettings(force = false) {
  if (!settingsWindow || settingsWindow.isDestroyed() || settingsWindow.webContents.isLoading()) {
    lastLyricsStatusBroadcastSig = "";
    return;
  }

  const payload = buildLyricsStatusPayload();
  const sig = JSON.stringify(payload);
  if (!force && sig === lastLyricsStatusBroadcastSig) {
    return;
  }

  lastLyricsStatusBroadcastSig = sig;
  settingsWindow.webContents.send("lyrics:status", payload);
}

function reconcileLyricsPauseAutoHide() {
  const enabled = Boolean(visualizerSettings?.desktopLyrics?.enabled);
  const pauseHideSeconds = visualizerSettings?.desktopLyrics?.pauseHideSeconds ?? 12;
  const isPausedPlayback = Boolean(
    enabled &&
    !isQuitting &&
    latestMediaState?.active &&
    latestMediaState.status === "paused"
  );

  if (!isPausedPlayback || pauseHideSeconds <= 0) {
    clearLyricsPauseTimer();
    if (lyricsPausedAutoHidden) {
      lyricsPausedAutoHidden = false;
      updateLyricsWindowsVisibility();
      sendLyricsStatusToSettings();
    }
    return;
  }

  if (lyricsPausedAutoHidden || lyricsPausedHideTimer) {
    return;
  }

  lyricsPausedHideTimer = setTimeout(() => {
    lyricsPausedHideTimer = null;
    if (!isQuitting && visualizerSettings?.desktopLyrics?.enabled && latestMediaState?.status === "paused") {
      lyricsPausedAutoHidden = true;
      updateLyricsWindowsVisibility();
      sendLyricsStatusToSettings();
    }
  }, pauseHideSeconds * 1000);
}

function syncBottomWindowsWithBridge() {
  const activeWins = getActiveLyricsWindows();
  const visibleHandles = [];
  for (const win of activeWins) {
    if (win.isVisible()) {
      const hwnd = getNativeHwndString(win);
      if (hwnd) {
        visibleHandles.push(hwnd);
      }
    }
  }

  if (audioBridge && typeof audioBridge.setBottomWindows === "function") {
    audioBridge.setBottomWindows(visibleHandles);
  }
}

function shouldShowLyricsWindow() {
  if (!visualizerSettings?.desktopLyrics?.enabled || isQuitting || lyricsPausedAutoHidden) {
    return false;
  }
  if (!latestMediaState?.active || latestMediaState.status === "stopped" || latestMediaState.status === "closed") {
    return false;
  }
  if (!currentLyricsResult || (currentLyricsResult.mode !== "synced" && currentLyricsResult.mode !== "plain")) {
    return false;
  }
  return true;
}

const TALL_LYRICS_STYLES = new Set(["liquidSweep", "minimalRail", "inkDrift"]);
function computeLyricsWindowBounds(display) {
  const area = display.workArea || display.bounds;
  const dl = visualizerSettings?.desktopLyrics || {};
  const fontScale = typeof dl.fontScale === "number" ? dl.fontScale : 1.0;
  const position = dl.position || "center";
  const style = dl.style || "kineticPop";

  const scaleFactor = Math.max(0.72, Math.min(1.35, 0.8 + fontScale * 0.2));
  const baseWidth = style === "posterPunch" ? 700 : 780;
  // The two-line calm styles keep a preview line under a hero that can wrap to
  // three lines at large text sizes, so they get extra height.
  const baseHeight = style === "posterPunch" || TALL_LYRICS_STYLES.has(style) ? 390 : 300;
  const width = Math.min(area.width, Math.max(560, Math.round(baseWidth * scaleFactor)));
  const height = Math.min(area.height, Math.max(240, Math.round(baseHeight * scaleFactor)));
  const marginX = Math.round(area.width * 0.04);
  const marginY = Math.round(area.height * 0.045);

  let x = area.x + Math.round((area.width - width) / 2);
  let y = area.y + Math.round((area.height - height) / 2);

  if (position === "bottom") {
    y = area.y + area.height - height - marginY;
  } else if (position === "top") {
    y = area.y + marginY;
  } else if (position === "topLeft") {
    x = area.x + marginX;
    y = area.y + marginY;
  } else if (position === "bottomLeft") {
    x = area.x + marginX;
    y = area.y + area.height - height - marginY;
  }

  x = Math.max(area.x, Math.min(area.x + area.width - width, x));
  y = Math.max(area.y, Math.min(area.y + area.height - height, y));

  return { x, y, width, height };
}

function updateLyricsWindowsBounds() {
  const targetDisplays = getTargetLyricsDisplays();
  const displayMap = new Map(targetDisplays.map((d) => [d.id, d]));

  for (const [displayId, win] of lyricsWindows.entries()) {
    if (!win || win.isDestroyed()) {
      continue;
    }
    const display = displayMap.get(displayId);
    if (!display) {
      continue;
    }
    const nextBounds = computeLyricsWindowBounds(display);
    const curBounds = win.getBounds();
    if (
      curBounds.x !== nextBounds.x ||
      curBounds.y !== nextBounds.y ||
      curBounds.width !== nextBounds.width ||
      curBounds.height !== nextBounds.height
    ) {
      win.setBounds(nextBounds);
    }
  }
}

function updateLyricsWindowsVisibility() {
  const shouldShow = shouldShowLyricsWindow();
  let visibilityChanged = false;

  for (const win of getActiveLyricsWindows()) {
    const isVis = win.isVisible();
    if (shouldShow && !isVis) {
      win.setAlwaysOnTop(false);
      win.setIgnoreMouseEvents(true);
      win.showInactive();
      visibilityChanged = true;
    } else if (!shouldShow && isVis) {
      win.hide();
      visibilityChanged = true;
    }
  }

  if (visibilityChanged) {
    syncBottomWindowsWithBridge();
  }
}

function buildLyricsStatePayload() {
  return {
    desktopLyrics: visualizerSettings && visualizerSettings.desktopLyrics ? visualizerSettings.desktopLyrics : createDefaultSettings().desktopLyrics,
    themeAccentColor: resolveThemeAccentColor(visualizerSettings),
    media: latestMediaState,
    lyrics: currentLyricsResult,
    receivedAtMs: Date.now()
  };
}

function getLyricsStateSignature(payload) {
  const lyricsMeta = payload.lyrics
    ? `${payload.lyrics.trackKey || ""}|${payload.lyrics.mode || ""}|${payload.lyrics.lines?.length || 0}|${payload.lyrics.plainLines?.length || 0}`
    : "none";
  return `${JSON.stringify(payload.desktopLyrics)}|${payload.themeAccentColor}|${lyricsMeta}`;
}

function sendLyricsStateToWindow(targetWindow) {
  if (!targetWindow || targetWindow.isDestroyed() || targetWindow.webContents.isLoading()) {
    return;
  }

  targetWindow.webContents.send("lyrics:state", buildLyricsStatePayload());
}

function sendLyricsState() {
  const activeWins = getActiveLyricsWindows();
  if (activeWins.length === 0) {
    lastLyricsStateBroadcastSig = "";
    return;
  }

  const payload = buildLyricsStatePayload();
  lastLyricsStateBroadcastSig = getLyricsStateSignature(payload);
  for (const win of activeWins) {
    if (!win.webContents.isLoading()) {
      win.webContents.send("lyrics:state", payload);
    }
  }
}

function sendLyricsStateIfChanged() {
  const activeWins = getActiveLyricsWindows();
  if (activeWins.length === 0) {
    lastLyricsStateBroadcastSig = "";
    return;
  }

  const payload = buildLyricsStatePayload();
  const sig = getLyricsStateSignature(payload);
  if (sig === lastLyricsStateBroadcastSig) {
    return;
  }

  lastLyricsStateBroadcastSig = sig;
  for (const win of activeWins) {
    if (!win.webContents.isLoading()) {
      win.webContents.send("lyrics:state", payload);
    }
  }
}

function sendLyricsSync() {
  const activeWins = getActiveLyricsWindows();
  if (activeWins.length === 0) {
    return;
  }

  const payload = {
    media: latestMediaState,
    receivedAtMs: Date.now()
  };
  for (const win of activeWins) {
    if (!win.webContents.isLoading()) {
      win.webContents.send("lyrics:sync", payload);
    }
  }
}

function applyLyricsWindowDisplayState(lyricsWindow, display, { reassertZOrder = false } = {}) {
  if (!lyricsWindow || lyricsWindow.isDestroyed()) {
    return;
  }

  const nextBounds = computeLyricsWindowBounds(display);
  const curBounds = lyricsWindow.getBounds();
  if (
    curBounds.x !== nextBounds.x ||
    curBounds.y !== nextBounds.y ||
    curBounds.width !== nextBounds.width ||
    curBounds.height !== nextBounds.height
  ) {
    lyricsWindow.setBounds(nextBounds);
  }

  if (reassertZOrder) {
    lyricsWindow.setAlwaysOnTop(false);
    lyricsWindow.setIgnoreMouseEvents(true);
    lyricsWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: false });
  }
}

function destroyLyricsWindowForDisplay(displayId) {
  const win = lyricsWindows.get(displayId);
  lyricsWindows.delete(displayId);

  if (win && !win.isDestroyed()) {
    win.destroy();
  }
}

function destroyAllLyricsWindows() {
  clearLyricsPauseTimer();
  lyricsPausedAutoHidden = false;

  for (const displayId of Array.from(lyricsWindows.keys())) {
    destroyLyricsWindowForDisplay(displayId);
  }

  if (audioBridge && typeof audioBridge.setBottomWindows === "function") {
    audioBridge.setBottomWindows([]);
  }
}

function createLyricsWindow(display) {
  const existing = lyricsWindows.get(display.id);
  if (existing && !existing.isDestroyed()) {
    applyLyricsWindowDisplayState(existing, display, { reassertZOrder: false });
    return existing;
  }

  const initialBounds = computeLyricsWindowBounds(display);
  const lyricsWindow = new BrowserWindow({
    x: initialBounds.x,
    y: initialBounds.y,
    width: initialBounds.width,
    height: initialBounds.height,
    transparent: true,
    frame: false,
    alwaysOnTop: false,
    resizable: false,
    movable: false,
    minimizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    hasShadow: false,
    focusable: false,
    show: false,
    backgroundColor: "#00000000",
    icon: getWindowIconPath(),
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      preload: path.join(__dirname, "preload.js")
    }
  });

  lyricsWindow.displayId = display.id;
  lyricsWindows.set(display.id, lyricsWindow);
  applyLyricsWindowDisplayState(lyricsWindow, display, { reassertZOrder: true });
  lyricsWindow.loadFile("lyrics.html");

  const reassertBottom = () => {
    if (isQuitting || lyricsWindow.isDestroyed() || !lyricsWindow.isVisible()) {
      return;
    }
    lyricsWindow.setAlwaysOnTop(false);
    lyricsWindow.setIgnoreMouseEvents(true);
    syncBottomWindowsWithBridge();
  };

  lyricsWindow.once("ready-to-show", () => {
    updateLyricsWindowsVisibility();
    reassertBottom();
  });
  lyricsWindow.on("show", reassertBottom);
  lyricsWindow.on("focus", reassertBottom);
  lyricsWindow.on("minimize", () => {
    setTimeout(reassertBottom, 60);
  });

  lyricsWindow.webContents.on("did-finish-load", () => {
    updateLyricsWindowsVisibility();
    reassertBottom();
    setTimeout(() => {
      sendLyricsStateToWindow(lyricsWindow);
    }, 60);
  });

  lyricsWindow.on("closed", () => {
    if (lyricsWindows.get(display.id) === lyricsWindow) {
      lyricsWindows.delete(display.id);
    }
    if (!isQuitting && !isReconcilingLyricsWindows && visualizerSettings?.desktopLyrics?.enabled) {
      reconcileLyricsWindows();
    } else {
      syncBottomWindowsWithBridge();
    }
  });

  return lyricsWindow;
}

function getTargetLyricsDisplays() {
  const allDisplays = screen.getAllDisplays();
  if (allDisplays.length === 0) {
    return [];
  }

  const displayMode = visualizerSettings?.desktopLyrics?.displayMode || "primary";
  if (displayMode === "all") {
    return allDisplays;
  }

  const primary = screen.getPrimaryDisplay();
  return primary ? [primary] : [allDisplays[0]];
}

function reconcileLyricsWindows() {
  const enabled = Boolean(visualizerSettings?.desktopLyrics?.enabled);
  if (!enabled || isQuitting) {
    isReconcilingLyricsWindows = true;
    try {
      destroyAllLyricsWindows();
    } finally {
      isReconcilingLyricsWindows = false;
    }
    return;
  }

  const targetDisplays = getTargetLyricsDisplays();
  isReconcilingLyricsWindows = true;
  try {
    const activeIds = new Set();
    for (const display of targetDisplays) {
      activeIds.add(display.id);
      createLyricsWindow(display);
    }

    for (const displayId of Array.from(lyricsWindows.keys())) {
      if (!activeIds.has(displayId)) {
        destroyLyricsWindowForDisplay(displayId);
      }
    }
  } finally {
    isReconcilingLyricsWindows = false;
  }

  updateLyricsWindowsVisibility();
  sendLyricsState();
}

function reconcileDesktopLyricsState() {
  const enabled = Boolean(visualizerSettings?.desktopLyrics?.enabled);
  if (!enabled) {
    clearLyricsPauseTimer();
    lyricsPausedAutoHidden = false;
    latestMediaState = {
      active: false,
      title: "",
      artist: "",
      album: "",
      status: "stopped",
      positionMs: 0,
      durationMs: 0,
      updatedAtMs: 0,
      sourceApp: ""
    };
    currentLyricsTrackKey = "";
    currentLyricsResult = null;
  }

  if (audioBridge && typeof audioBridge.setMediaEnabled === "function") {
    audioBridge.setMediaEnabled(enabled);
  }

  reconcileLyricsWindows();

  if (enabled && latestMediaState.active && latestMediaState.title) {
    handleMediaSessionUpdate(latestMediaState);
  }

  reconcileLyricsPauseAutoHide();
  sendLyricsStatusToSettings();
}

function handleMediaSessionUpdate(media) {
  if (!media || typeof media !== "object") {
    return;
  }

  latestMediaState = media;

  if (!visualizerSettings?.desktopLyrics?.enabled) {
    sendLyricsStatusToSettings();
    return;
  }

  if (!media.active || !media.title) {
    currentLyricsTrackKey = "";
    currentLyricsResult = null;
    clearLyricsPauseTimer();
    lyricsPausedAutoHidden = false;
    updateLyricsWindowsVisibility();
    sendLyricsSync();
    sendLyricsStatusToSettings();
    return;
  }

  const trackKey = `${String(media.title).trim().toLowerCase()}::${String(media.artist || "").trim().toLowerCase()}`;
  if (trackKey !== currentLyricsTrackKey) {
    currentLyricsTrackKey = trackKey;
    clearLyricsPauseTimer();
    lyricsPausedAutoHidden = false;
    currentLyricsResult = {
      mode: "loading",
      instrumental: false,
      lines: [],
      plainLines: [],
      trackKey
    };
    updateLyricsWindowsVisibility();
    sendLyricsState();
    reconcileLyricsPauseAutoHide();
    sendLyricsStatusToSettings();

    if (lyricsService) {
      lyricsService.getLyricsForTrack(media).then((result) => {
        if (currentLyricsTrackKey !== trackKey) {
          return;
        }
        currentLyricsResult = {
          ...result,
          trackKey
        };
        updateLyricsWindowsVisibility();
        sendLyricsState();
        reconcileLyricsPauseAutoHide();
        sendLyricsStatusToSettings();
      }).catch((err) => {
        if (currentLyricsTrackKey !== trackKey) {
          return;
        }
        console.error("[Paraline] Lyrics lookup failed:", err);
        currentLyricsResult = {
          mode: "none",
          instrumental: false,
          lines: [],
          plainLines: [],
          trackKey
        };
        updateLyricsWindowsVisibility();
        sendLyricsState();
        reconcileLyricsPauseAutoHide();
        sendLyricsStatusToSettings();
      });
    }
    return;
  }

  reconcileLyricsPauseAutoHide();
  updateLyricsWindowsVisibility();
  sendLyricsSync();
  sendLyricsStatusToSettings();
}

// Silent levels are deduplicated: once a silent value has been delivered, more
// silent values from the same source are only re-sent as a slow keepalive (so
// the settings meter's 1 s stale timeout never fires and nothing changes on screen).
const SILENT_AUDIO_LEVEL = 0.002;
const SILENT_KEEPALIVE_MS = 500;
const lastAudioSend = {
  overlay: { value: null, source: null, at: 0 },
  lyrics: { value: null, source: null, at: 0 },
  settings: { value: null, source: null, at: 0, isPaused: null }
};

function getLoudestBand(bands) {
  return bands ? Math.max(bands.bass, bands.mids, bands.highs) : 0;
}

// A frame counts as silent only when the overall level and every band are near 0.
function shouldSendAudioLevel(target, value, source, now, extraUnchanged = true, bands = null) {
  const loudness = Math.max(value, getLoudestBand(bands));
  const isSilent = loudness < SILENT_AUDIO_LEVEL;
  const wasSilent = target.value !== null && target.value < SILENT_AUDIO_LEVEL;
  if (isSilent && wasSilent && target.source === source && extraUnchanged && now - target.at < SILENT_KEEPALIVE_MS) {
    return false;
  }
  target.value = loudness;
  target.source = source;
  target.at = now;
  return true;
}

function resetAudioSendState(target) {
  target.value = null;
  target.source = null;
  target.at = 0;
}

function isValidAudioBands(bands) {
  return Boolean(bands) &&
    Number.isFinite(bands.bass) &&
    Number.isFinite(bands.mids) &&
    Number.isFinite(bands.highs);
}

function sendAudioLevel(value, source, bands = null) {
  const now = Date.now();
  const validBands = isValidAudioBands(bands) ? bands : null;

  // Overlays ignore levels while paused or hidden, and there may be none open.
  if (isPaused || isHidden || !hasActiveOverlayWindows()) {
    resetAudioSendState(lastAudioSend.overlay);
  } else if (shouldSendAudioLevel(lastAudioSend.overlay, value, source, now, true, validBands)) {
    const payload = validBands
      ? { value, source, bass: validBands.bass, mids: validBands.mids, highs: validBands.highs }
      : { value, source };
    for (const overlayWindow of getActiveOverlayWindows()) {
      overlayWindow.webContents.send("audio-level", payload);
    }
  }

  const activeLyricsWindows = getActiveLyricsWindows();
  const hasVisibleLyricsWindow = activeLyricsWindows.some((w) => w.isVisible());
  const lyricsAudioActive = Boolean(
    visualizerSettings?.desktopLyrics?.enabled &&
    visualizerSettings?.desktopLyrics?.audioReactive !== false &&
    latestMediaState?.active &&
    latestMediaState?.status === "playing" &&
    hasVisibleLyricsWindow
  );
  if (!lyricsAudioActive) {
    resetAudioSendState(lastAudioSend.lyrics);
  } else if (now - lastLyricsAudioSentAt >= 50 && shouldSendAudioLevel(lastAudioSend.lyrics, value, source, now, true, validBands)) {
    lastLyricsAudioSentAt = now;
    const payload = validBands
      ? { value, source, bass: validBands.bass, mids: validBands.mids, highs: validBands.highs }
      : { value, source };
    for (const lyricsWindow of activeLyricsWindows) {
      if (lyricsWindow.isVisible()) {
        lyricsWindow.webContents.send("audio-level", payload);
      }
    }
  }

  // The settings meter keeps working while the overlay is paused or hidden;
  // it only stops receiving levels while its own window is not visible.
  const settingsVisible = settingsWindow &&
    !settingsWindow.isDestroyed() &&
    settingsWindow.isVisible() &&
    !settingsWindow.isMinimized();
  if (!settingsVisible) {
    resetAudioSendState(lastAudioSend.settings);
    return;
  }

  const settingsTarget = lastAudioSend.settings;
  const pausedUnchanged = settingsTarget.isPaused === isPaused;
  if (shouldSendAudioLevel(settingsTarget, value, source, now, pausedUnchanged)) {
    settingsTarget.isPaused = isPaused;
    settingsWindow.webContents.send("audio-level", {
      value,
      source,
      isPaused
    });
  }
}

function getRendererSettings(displayId = null) {
  const helperConnected = audioBridge ? (audioBridge.getStatus().mode === "helper") : false;
  const displayCtx = (displayId !== null && displayContexts.has(displayId))
    ? displayContexts.get(displayId)
    : {
        isMirrored: false,
        suppressedEdges: { left: false, right: false, top: false, bottom: false },
        assignedTheme: null
      };

  return {
    ...visualizerSettings,
    ...getSystemColorState(),
    paused: isPaused,
    hidden: isHidden,
    version: APP_VERSION,
    helperConnected: helperConnected,
    shortcutRegistrationFailures: shortcutRegistrationFailures,
    wallpaperColors: latestWallpaperColors,
    displayContext: displayCtx
  };
}

function sendVisualizerSettingsToWindow(targetWindow, displayId = null) {
  if (!targetWindow || targetWindow.isDestroyed()) {
    return;
  }

  const resolvedDisplayId = displayId !== null
    ? displayId
    : (targetWindow.displayId !== undefined ? targetWindow.displayId : null);

  targetWindow.webContents.send("visualizer-settings", getRendererSettings(resolvedDisplayId));
}

function sendVisualizerSettings() {
  updateDisplayContexts();

  for (const [displayId, overlayWindow] of overlayWindows.entries()) {
    sendVisualizerSettingsToWindow(overlayWindow, displayId);
  }

  sendVisualizerSettingsToWindow(settingsWindow, null);
  sendLyricsStateIfChanged();
}

function mergeSettingsPatch(currentSettings, patch) {
  const mergedSettings = { ...currentSettings };

  for (const [key, value] of Object.entries(patch)) {
    if (value && typeof value === "object" && !Array.isArray(value)) {
      mergedSettings[key] = {
        ...(currentSettings[key] || {}),
        ...value
      };
      continue;
    }

    mergedSettings[key] = value;
  }

  return mergedSettings;
}

function updateSettings(nextSettings) {
  const prevDl = visualizerSettings ? visualizerSettings.desktopLyrics : null;
  visualizerSettings = settingsStore.save(mergeSettingsPatch(visualizerSettings, nextSettings));

  if (nextSettings.launchOnStartup !== undefined) {
    applyStartupSettings(visualizerSettings.launchOnStartup);
  }

  // Re-apply focus mode whenever settings change
  if (nextSettings.focusMode !== undefined) {
    applyFocusModeState();
  }
  if (nextSettings.themeAutomation !== undefined && themeAgent) {
    themeAgent.start();
  }
  if (nextSettings.shortcuts !== undefined) {
    registerGlobalShortcuts();
  }
  if (nextSettings.alwaysOnTop !== undefined) {
    refreshOverlayZOrder();
  }
  if (nextSettings.multiMonitor !== undefined) {
    reconcileOverlayWindows();
  }
  if (nextSettings.desktopLyrics !== undefined) {
    const nextDl = visualizerSettings.desktopLyrics;
    if (
      !prevDl ||
      prevDl.enabled !== nextDl?.enabled ||
      prevDl.displayMode !== nextDl?.displayMode
    ) {
      reconcileDesktopLyricsState();
    } else if (
      prevDl.position !== nextDl?.position ||
      prevDl.fontScale !== nextDl?.fontScale ||
      prevDl.style !== nextDl?.style
    ) {
      updateLyricsWindowsBounds();
    }

    if (prevDl && nextDl && prevDl.pauseHideSeconds !== nextDl.pauseHideSeconds) {
      clearLyricsPauseTimer();
      lyricsPausedAutoHidden = false;
      reconcileLyricsPauseAutoHide();
      updateLyricsWindowsVisibility();
      sendLyricsStatusToSettings();
    }
  }

  sendVisualizerSettings();
  refreshTrayMenu();
  reconcileWallpaperColorSource();
}

function togglePaused() {
  isPaused = !isPaused;
  sendVisualizerSettings();
  refreshTrayMenu();
}

function toggleHidden() {
  isHidden = !isHidden;
  if (isHidden) {
    closeAllOverlayMenus();
  }
  sendVisualizerSettings();
  refreshTrayMenu();
  if (!isHidden) {
    refreshOverlayZOrder();
  }
}

function reloadVisualizer() {
  if (audioBridge) {
    audioBridge.restart();
  }

  const activeOverlayWindows = getActiveOverlayWindows();

  if (activeOverlayWindows.length === 0) {
    return;
  }

  stopSimulatedAudioFallback();

  if (lastBridgeMode !== "helper" && !isQuitting) {
    startSimulatedAudioFallback();
  }

  for (const overlayWindow of activeOverlayWindows) {
    overlayMenuWindowIds.delete(overlayWindow.id);
    applyOverlayClickThrough(overlayWindow);
    overlayWindow.webContents.reloadIgnoringCache();
  }

  refreshOverlayZOrder();
}

function cycleTheme() {
  const themes = ["ambientWave", "auroraDrift", "reactiveBorder", "flowBorder", "sideBars", "flatRipples", "dotParticles", "rippleFlow", "snowBubbleParticles", "edgeCrystals", "sideBraids", "crimsonDusk", "synthwaveHorizon", "polaris", "frostbite", "eventHorizon", "liquidChrome", "bioluminescence", "patronusMist", "bloodlines"];
  const currentTheme = visualizerSettings.selectedTheme;
  const currentIndex = themes.indexOf(currentTheme);
  const nextIndex = (currentIndex + 1) % themes.length;
  const nextTheme = themes[nextIndex];
  updateSettings({ selectedTheme: nextTheme });
}

function toggleDesktopLyrics() {
  const current = Boolean(visualizerSettings?.desktopLyrics?.enabled);
  updateSettings({
    desktopLyrics: {
      ...(visualizerSettings?.desktopLyrics || {}),
      enabled: !current
    }
  });
}
function registerGlobalShortcuts() {
  globalShortcut.unregisterAll();

  // Reset failures before re-registering
  shortcutRegistrationFailures = {};

  if (globalShortcutsSuspended) return;

  const shortcuts = visualizerSettings.shortcuts;
  if (!shortcuts) return;

  const formatAccelerator = (uiShortcut) => {
    if (!uiShortcut || uiShortcut === "None") return null;
    return uiShortcut;
  };

  const pauseAcc = formatAccelerator(shortcuts.togglePause);
  const hideAcc = formatAccelerator(shortcuts.toggleHide);
  const cycleAcc = formatAccelerator(shortcuts.cycleTheme);
  const lyricsAcc = formatAccelerator(shortcuts.toggleLyrics);

  // Main-process side validation for duplicate accelerators
  const registeredAccelerators = new Set();

  const registerIfUnique = (accelerator, settingKey, name, callback) => {
    if (!accelerator) return;
    const normalized = accelerator.toLowerCase().replace(/\s+/g, "");
    if (registeredAccelerators.has(normalized)) {
      console.warn(`[Paraline] Duplicate shortcut rejected in main-process validation: ${accelerator} for "${name}"`);
      shortcutRegistrationFailures[settingKey] = true;
      return;
    }
    registeredAccelerators.add(normalized);
    try {
      const registered = globalShortcut.register(accelerator, callback);
      if (!registered) {
        console.error(`Failed to register global shortcut for ${name}: ${accelerator} (possibly registered by another application)`);
        shortcutRegistrationFailures[settingKey] = true;
      }
    } catch (err) {
      console.error(`Failed to register global shortcut for ${name}: ${accelerator}`, err);
      shortcutRegistrationFailures[settingKey] = true;
    }
  };

  registerIfUnique(pauseAcc, "togglePause", "pause/resume", () => {
    togglePaused();
  });

  registerIfUnique(hideAcc, "toggleHide", "hide/show", () => {
    toggleHidden();
  });

  registerIfUnique(cycleAcc, "cycleTheme", "cycling theme", () => {
    cycleTheme();
  });

  registerIfUnique(lyricsAcc, "toggleLyrics", "desktop lyrics", () => {
    toggleDesktopLyrics();
  });

  // Push updated failure state to the Settings window so the UI can warn the user
  sendVisualizerSettings();
}

// --- Focus Mode polling ---
function getCurrentFocusModeOpacity() {
  if (!focusModeCurrentlyDimmed) {
    return 1.0;
  }

  const fmSettings = visualizerSettings && visualizerSettings.focusMode;
  return fmSettings && typeof fmSettings.dimOpacity === "number" ? fmSettings.dimOpacity : 0.1;
}

function sendFocusModeOpacityToWindow(targetWindow, opacity) {
  if (!targetWindow || targetWindow.isDestroyed()) {
    return;
  }

  targetWindow.webContents.send("focus-mode-opacity", { opacity });
}

function sendFocusModeOpacity(opacity) {
  for (const overlayWindow of getActiveOverlayWindows()) {
    sendFocusModeOpacityToWindow(overlayWindow, opacity);
  }
}

function startFocusModePolling() {
  stopFocusModePolling();
  focusModeCurrentlyDimmed = false;

  focusModeTimer = setInterval(() => {
    const fmSettings = visualizerSettings.focusMode;
    if (!fmSettings || !fmSettings.enabled) {
      if (focusModeCurrentlyDimmed) {
        sendFocusModeOpacity(1.0);
        focusModeCurrentlyDimmed = false;
      }
      return;
    }

    const idleSeconds = powerMonitor.getSystemIdleTime();
    const thresholdSeconds = fmSettings.idleTimeout || 5;

    if (idleSeconds < thresholdSeconds) {
      // User is active — dim the visualizer
      if (!focusModeCurrentlyDimmed) {
        sendFocusModeOpacity(typeof fmSettings.dimOpacity === "number" ? fmSettings.dimOpacity : 0.1);
        focusModeCurrentlyDimmed = true;
      }
    } else {
      // User is idle — restore to full opacity
      if (focusModeCurrentlyDimmed) {
        sendFocusModeOpacity(1.0);
        focusModeCurrentlyDimmed = false;
      }
    }
  }, 1000);
}

function stopFocusModePolling() {
  if (focusModeTimer) {
    clearInterval(focusModeTimer);
    focusModeTimer = null;
  }
  // Restore opacity when polling stops
  if (focusModeCurrentlyDimmed) {
    sendFocusModeOpacity(1.0);
    focusModeCurrentlyDimmed = false;
  }
}

function applyFocusModeState() {
  if (visualizerSettings.focusMode && visualizerSettings.focusMode.enabled) {
    startFocusModePolling();
  } else {
    stopFocusModePolling();
  }
}

function startSimulatedAudioFallback() {
  if (fakeTimer) {
    return;
  }

  fakeTimer = setInterval(() => {
    const now = Date.now();
    const level = 0.15 + (Math.sin(now * 0.001 * 0.45) + 1) * 0.08;
    sendAudioLevel(level, "simulated");
  }, 33);
}

function stopSimulatedAudioFallback() {
  if (fakeTimer) {
    clearInterval(fakeTimer);
    fakeTimer = null;
  }
}

function getDisplaysInfoPayload() {
  const allDisplays = screen.getAllDisplays();
  const primary = screen.getPrimaryDisplay();
  const primaryId = primary ? primary.id : (allDisplays[0] ? allDisplays[0].id : null);

  return {
    displays: allDisplays.map((d, index) => ({
      id: String(d.id),
      numericId: d.id,
      label: formatDisplayLabel(d, index),
      bounds: d.bounds,
      isPrimary: d.id === primaryId,
      scaleFactor: d.scaleFactor
    })),
    primaryId: String(primaryId)
  };
}

function notifyDisplaysChanged() {
  if (settingsWindow && !settingsWindow.isDestroyed()) {
    settingsWindow.webContents.send("displays:changed", getDisplaysInfoPayload());
  }
}

function handleDisplayMetricsChanged(_event, display) {
  const overlayWindow = overlayWindows.get(display.id);

  if (overlayWindow && !overlayWindow.isDestroyed()) {
    applyOverlayWindowDisplayState(overlayWindow, display);
  }

  const lyricsWindow = lyricsWindows.get(display.id);
  if (lyricsWindow && !lyricsWindow.isDestroyed()) {
    applyLyricsWindowDisplayState(lyricsWindow, display);
  }

  reconcileOverlayWindows();
  reconcileLyricsWindows();
  sendVisualizerSettings();
  refreshOverlayZOrder();
  notifyDisplaysChanged();
}

function handleDisplayAdded(_event, display) {
  reconcileOverlayWindows();
  reconcileLyricsWindows();
  sendVisualizerSettings();
  refreshOverlayZOrder();
  notifyDisplaysChanged();
}

function handleDisplayRemoved(_event, display) {
  isReconcilingDisplays = true;

  try {
    destroyOverlayWindowForDisplay(display.id);
  } finally {
    isReconcilingDisplays = false;
  }

  isReconcilingLyricsWindows = true;
  try {
    destroyLyricsWindowForDisplay(display.id);
  } finally {
    isReconcilingLyricsWindows = false;
  }

  reconcileOverlayWindows();
  reconcileLyricsWindows();
  sendVisualizerSettings();
  refreshOverlayZOrder();
  notifyDisplaysChanged();
}

function handleAudioBridgeStatusChange(status) {
  if (!status) {
    return;
  }
  // Only show notification if transitioning into simulated mode for the first time or reason has changed
  if (
    status.mode === "simulated" &&
    (lastBridgeMode !== "simulated" || lastBridgeReason !== status.reason)
  ) {
    const { Notification } = require("electron");
    new Notification({
      title: "Paraline: Audio Fallback Active",
      body: status.reason.substring(0, 200) + (status.reason.length > 200 ? "..." : "")
    }).show();
  }
  lastBridgeMode = status.mode;
  lastBridgeReason = status.reason;
  if (status.mode !== "helper" && !isQuitting) {
    startSimulatedAudioFallback();
  } else {
    stopSimulatedAudioFallback();
  }
  if (settingsWindow && !settingsWindow.isDestroyed()) {
    settingsWindow.webContents.send("audio-bridge-status", status);
  }
  refreshTrayMenu();
  reconcileWallpaperColorSource();
}

function resetCurrentThemeSettings() {
  const themeDefaults = createThemeDefaults();
  const selectedTheme = visualizerSettings.selectedTheme;
  const nextThemeDefaults = themeDefaults[selectedTheme];

  if (!nextThemeDefaults) {
    return;
  }

  updateSettings({
    [selectedTheme]: nextThemeDefaults
  });
}

function resetAllSettings() {
  visualizerSettings = settingsStore.save(createDefaultSettings());
  isPaused = false;
  isHidden = false;
  applyStartupSettings(visualizerSettings.launchOnStartup);
  registerGlobalShortcuts();
  reconcileDesktopLyricsState();
  sendVisualizerSettings();
  refreshTrayMenu();
  reconcileWallpaperColorSource();
}
// Reserved JavaScript property names that must not be used as object keys.
// Using these as keys on a plain object pollutes Object.prototype and affects
// every plain object created in the same process for the rest of its lifetime.
const RESERVED_PROFILE_NAMES = new Set(["__proto__", "constructor", "prototype"]);
const MAX_PROFILE_NAME_LENGTH = 64;

// Allowlist pattern: profile names may only contain letters, digits,
// spaces, hyphens, underscores, and parentheses (max 64 chars).
const SAFE_PROFILE_NAME_RE = /^[A-Za-z0-9 _\-()À-ɏ]{1,64}$/;

function isValidProfileName(name) {
  if (typeof name !== "string" || name.trim() === "") return false;
  if (RESERVED_PROFILE_NAMES.has(name)) return false;
  return SAFE_PROFILE_NAME_RE.test(name);
}

function sanitizeBackupProfiles(profiles = {}) {
  const safeProfiles = {};

  for (const [name, profile] of Object.entries(profiles || {})) {
    if (
      typeof name !== "string" ||
      name === "__proto__" ||
      name === "constructor" ||
      name === "prototype" ||
      !isValidProfileName(name)
    ) {
      continue;
    }

    safeProfiles[name] = sanitizeSettings(profile || {});
  }

  return safeProfiles;
}

function hasThemeProfile(profiles, profileName) {
  return Object.prototype.hasOwnProperty.call(profiles, profileName);
}

function createDuplicateProfileName(profileName, profiles) {
  let counter = 1;

  while (true) {
    const suffix = counter === 1 ? " (Copy)" : ` (Copy ${counter})`;
    const maxBaseLength = MAX_PROFILE_NAME_LENGTH - suffix.length;

    if (maxBaseLength < 1) {
      return null;
    }

    const baseName = profileName.slice(0, maxBaseLength).trimEnd();
    const copyName = `${baseName}${suffix}`;

    if (!isValidProfileName(copyName)) {
      return null;
    }

    if (!hasThemeProfile(profiles, copyName)) {
      return copyName;
    }

    counter += 1;
  }
}

function saveThemeProfile(profileName) {
  if (!isValidProfileName(profileName)) {
    return null;
  }
  const profiles = settingsStore.loadProfiles();

  profiles[profileName] = visualizerSettings;

  settingsStore.saveProfiles(profiles);

  return profiles;
}

function duplicateThemeProfile(profileName) {
  if (!isValidProfileName(profileName)) {
    return {
      success: false,
      error: "Invalid profile name"
    };
  }

  const profiles = settingsStore.loadProfiles();

  if (!hasThemeProfile(profiles, profileName)) {
    return {
      success: false,
      error: "Profile not found"
    };
  }

  const newName = createDuplicateProfileName(profileName, profiles);

  if (!newName) {
    return {
      success: false,
      error: "Could not create a valid copy name"
    };
  }

  const duplicatedProfile = JSON.parse(
    JSON.stringify(profiles[profileName])
  );

  profiles[newName] = sanitizeSettings(duplicatedProfile);

  settingsStore.saveProfiles(profiles);

  return {
    success: true,
    profileName: newName
  };
}

function loadThemeProfile(profileName) {
  if (!isValidProfileName(profileName)) {
    return null;
  }
  const profiles = settingsStore.loadProfiles();

  if (!profiles[profileName]) {
    return null;
  }

  updateSettings(profiles[profileName]);
  
  return visualizerSettings;
}

function deleteThemeProfile(profileName) {
  if (!isValidProfileName(profileName)) {
    return settingsStore.loadProfiles();
  }
  const profiles = settingsStore.loadProfiles();

  delete profiles[profileName];

  settingsStore.saveProfiles(profiles);

  return profiles;
}

function getThemeProfiles() {
  return settingsStore.loadProfiles();
}

// Allowlist of URL schemes that may be passed to shell.openExternal.
// Any other scheme (e.g. ms-settings:, file:, javascript:) is silently
// rejected to prevent OS-level command execution via registered protocols.
const ALLOWED_EXTERNAL_SCHEMES = new Set(["https:", "http:"]);

function openExternalUrl(url) {
  if (typeof url !== "string" || url.trim() === "") {
    console.warn("[Paraline] openExternalUrl(): invalid url payload:", url);
    return;
  }

  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    console.warn("[Paraline] openExternalUrl(): failed to parse URL:", url);
    return;
  }

  if (!ALLOWED_EXTERNAL_SCHEMES.has(parsed.protocol)) {
    console.warn("[Paraline] openExternalUrl(): blocked unsupported protocol:", parsed.protocol, "url:", url);
    return;
  }

  shell.openExternal(url).catch(() => {
    // Ignore shell open failures from tray actions.
  });
}


function getWindowIconPath() {
  const iconCandidates = [
    path.join(process.resourcesPath, "assets", "appicon1.png"),
    path.join(process.resourcesPath, "assets", "appicon.ico"),
    path.join(process.resourcesPath, "assets", "appicon.png"),
    path.join(process.resourcesPath, "assets", "paraline.png"),
    path.join(__dirname, "assets", "appicon1.png"),
    path.join(__dirname, "assets", "appicon.ico"),
    path.join(__dirname, "assets", "appicon.png"),
    path.join(__dirname, "assets", "paraline.png")
  ];

  const iconPath = iconCandidates.find((candidatePath) => {
    try {
      return require("fs").existsSync(candidatePath);
    } catch {
      return false;
    }
  });

  return iconPath || path.join(__dirname, "assets", "appicon1.png");
}

function createTrayIcon() {
  const iconCandidates = [
    path.join(process.resourcesPath, "assets", "appicon1.png"),
    path.join(process.resourcesPath, "assets", "appicon.png"),
    path.join(process.resourcesPath, "assets", "paraline.png"),
    path.join(__dirname, "assets", "appicon1.png"),
    path.join(__dirname, "assets", "appicon.png"),
    path.join(__dirname, "assets", "paraline.png")
  ];

  const iconPath = iconCandidates.find((candidatePath) => {
    try {
      return require("fs").existsSync(candidatePath);
    } catch {
      return false;
    }
  });

  if (iconPath) {
    const image = nativeImage.createFromPath(iconPath);

    if (!image.isEmpty()) {
      return image.resize({ width: 16, height: 16 });
    }
  }

  const fallbackSvg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64">
      <rect width="64" height="64" rx="14" fill="#0e1a24"/>
      <path d="M12 40C18 40 18 24 24 24C30 24 30 48 36 48C42 48 42 18 52 18" fill="none" stroke="#8ee2ff" stroke-width="5" stroke-linecap="round"/>
      <path d="M12 46C18 46 18 34 24 34C30 24 30 54 36 54C42 54 42 28 52 28" fill="none" stroke="#ffd2eb" stroke-width="3" stroke-linecap="round" opacity="0.9"/>
    </svg>
  `;

  return nativeImage
    .createFromDataURL(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(fallbackSvg)}`)
    .resize({ width: 16, height: 16 });
}

function buildMainThemeMenuItems() {
  const themeOptions = [
    { value: "ambientWave", label: "Ambient Wave" },
    { value: "auroraDrift", label: "Aurora Drift" },
    { value: "reactiveBorder", label: "Reactive Border" },
    { value: "flowBorder", label: "Flow Border" },
    { value: "sideBars", label: "Side Bars" },
    { value: "flatRipples", label: "Pulse Lines" },
    { value: "dotParticles", label: "Dot Particles" },
    { value: "rippleFlow", label: "Ripple Flow" },
    { value: "snowBubbleParticles", label: "Snow Particles" },
    { value: "edgeCrystals", label: "Edge Crystals" },
    { value: "sideBraids", label: "Side Braids" },
    { value: "crimsonDusk", label: "Crimson Dusk" },
    { value: "synthwaveHorizon", label: "Synthwave Horizon" },
    { value: "polaris", label: "Polaris" },
    { value: "frostbite", label: "Frostbite" },
    { value: "eventHorizon", label: "Event Horizon" },
    { value: "liquidChrome", label: "Liquid Chrome" },
    { value: "bioluminescence", label: "Bioluminescence" },
    { value: "patronusMist", label: "Patronus Mist" },
    { value: "bloodlines", label: "Bloodlines" }
  ];

  return themeOptions.map((themeOption) => ({
    label: themeOption.label,
    type: "radio",
    checked: visualizerSettings.selectedTheme === themeOption.value,
    click: () => updateSettings({ selectedTheme: themeOption.value })
  }));
}

function buildAmbientWaveMenuItems() {
  const ambientSettings = visualizerSettings.ambientWave;

  return [
    {
      label: "Ambient Wave Settings",
      enabled: false
    },
    {
      label: "Tone",
      submenu: [
        { label: "Blue", value: "blue" },
        { label: "Purple", value: "purple" },
        { label: "Warm", value: "warm" }
      ].map((option) => ({
        label: option.label,
        type: "radio",
        checked: ambientSettings.tone === option.value,
        click: () => updateSettings({ ambientWave: { tone: option.value } })
      }))
    },
    {
      label: "Sensitivity",
      submenu: ["low", "medium", "high"].map((level) => ({
        label: level[0].toUpperCase() + level.slice(1),
        type: "radio",
        checked: ambientSettings.sensitivity === level,
        click: () => updateSettings({ ambientWave: { sensitivity: level } })
      }))
    },
    {
      label: "Edge Mode",
      submenu: ["top", "bottom", "both"].map((edgeMode) => ({
        label: edgeMode[0].toUpperCase() + edgeMode.slice(1),
        type: "radio",
        checked: ambientSettings.edgeMode === edgeMode,
        click: () => updateSettings({ ambientWave: { edgeMode } })
      }))
    },
    {
      label: "Glow Strength",
      submenu: ["soft", "medium", "strong"].map((strength) => ({
        label: strength[0].toUpperCase() + strength.slice(1),
        type: "radio",
        checked: ambientSettings.glowStrength === strength,
        click: () => updateSettings({ ambientWave: { glowStrength: strength } })
      }))
    },
    {
      label: "Opacity",
      submenu: ["subtle", "medium", "high"].map((opacity) => ({
        label: opacity[0].toUpperCase() + opacity.slice(1),
        type: "radio",
        checked: ambientSettings.opacity === opacity,
        click: () => updateSettings({ ambientWave: { opacity } })
      }))
    }
  ];
}

function buildReactiveBorderMenuItems() {
  const reactiveSettings = visualizerSettings.reactiveBorder;

  return [
    {
      label: "Reactive Border Settings",
      enabled: false
    },
    {
      label: "Color Style",
      submenu: [
        { label: "Rainbow", value: "rainbow" },
        { label: "Neon Blue", value: "neonBlue" },
        { label: "Neon Purple", value: "neonPurple" },
        { label: "Warm Glow", value: "warmGlow" }
      ].map((option) => ({
        label: option.label,
        type: "radio",
        checked: reactiveSettings.colorStyle === option.value,
        click: () => updateSettings({ reactiveBorder: { colorStyle: option.value } })
      }))
    },
    {
      label: "Intensity",
      submenu: ["low", "medium", "high"].map((level) => ({
        label: level[0].toUpperCase() + level.slice(1),
        type: "radio",
        checked: reactiveSettings.intensity === level,
        click: () => updateSettings({ reactiveBorder: { intensity: level } })
      }))
    },
    {
      label: "Border Thickness",
      submenu: [
        { label: "Thin", value: "thin" },
        { label: "Medium", value: "medium" },
        { label: "Thick", value: "thick" }
      ].map((option) => ({
        label: option.label,
        type: "radio",
        checked: reactiveSettings.borderThickness === option.value,
        click: () => updateSettings({ reactiveBorder: { borderThickness: option.value } })
      }))
    },
    {
      label: "Glow Strength",
      submenu: ["soft", "medium", "strong"].map((strength) => ({
        label: strength[0].toUpperCase() + strength.slice(1),
        type: "radio",
        checked: reactiveSettings.glowStrength === strength,
        click: () => updateSettings({ reactiveBorder: { glowStrength: strength } })
      }))
    }
  ];
}

function buildFlowBorderMenuItems() {
  const flowSettings = visualizerSettings.flowBorder;

  return [
    {
      label: "Flow Border Settings",
      enabled: false
    },
    {
      label: "Direction",
      submenu: [
        { label: "Clockwise", value: "clockwise" },
        { label: "Anticlockwise", value: "anticlockwise" }
      ].map((option) => ({
        label: option.label,
        type: "radio",
        checked: flowSettings.direction === option.value,
        click: () => updateSettings({ flowBorder: { direction: option.value } })
      }))
    },
    {
      label: "Speed Mode",
      submenu: [
        { label: "Calm", value: "calm" },
        { label: "Balanced", value: "balanced" },
        { label: "Energetic", value: "energetic" }
      ].map((option) => ({
        label: option.label,
        type: "radio",
        checked: flowSettings.speedMode === option.value,
        click: () => updateSettings({ flowBorder: { speedMode: option.value } })
      }))
    },
    {
      label: "Segment Length",
      submenu: [
        { label: "Short", value: "short" },
        { label: "Medium", value: "medium" },
        { label: "Long", value: "long" }
      ].map((option) => ({
        label: option.label,
        type: "radio",
        checked: flowSettings.segmentLength === option.value,
        click: () => updateSettings({ flowBorder: { segmentLength: option.value } })
      }))
    },
    {
      label: "Border Thickness",
      submenu: [
        { label: "Thin", value: "thin" },
        { label: "Medium", value: "medium" },
        { label: "Thick", value: "thick" }
      ].map((option) => ({
        label: option.label,
        type: "radio",
        checked: flowSettings.borderThickness === option.value,
        click: () => updateSettings({ flowBorder: { borderThickness: option.value } })
      }))
    },
    {
      label: "Glow Strength",
      submenu: ["soft", "medium", "strong"].map((strength) => ({
        label: strength[0].toUpperCase() + strength.slice(1),
        type: "radio",
        checked: flowSettings.glowStrength === strength,
        click: () => updateSettings({ flowBorder: { glowStrength: strength } })
      }))
    },
    {
      label: "Color Style",
      submenu: [
        { label: "Rainbow", value: "rainbow" },
        { label: "Cool", value: "cool" },
        { label: "Warm", value: "warm" }
      ].map((option) => ({
        label: option.label,
        type: "radio",
        checked: flowSettings.colorStyle === option.value,
        click: () => updateSettings({ flowBorder: { colorStyle: option.value } })
      }))
    }
  ];
}

function buildSideBarsMenuItems() {
  const sideBarsSettings = visualizerSettings.sideBars;

  return [
    {
      label: "Side Bars Settings",
      enabled: false
    },
    {
      label: "Color Style",
      submenu: [
        { label: "White", value: "white" },
        { label: "Yellow", value: "yellow" },
        { label: "Aqua", value: "aqua" },
        { label: "Multicolor", value: "multicolor" }
      ].map((option) => ({
        label: option.label,
        type: "radio",
        checked: sideBarsSettings.colorStyle === option.value,
        click: () => updateSettings({ sideBars: { colorStyle: option.value } })
      }))
    },
    {
      label: "Bar Thickness",
      submenu: [
        { label: "Thin", value: "thin" },
        { label: "Medium", value: "medium" },
        { label: "Thick", value: "thick" }
      ].map((option) => ({
        label: option.label,
        type: "radio",
        checked: sideBarsSettings.barThickness === option.value,
        click: () => updateSettings({ sideBars: { barThickness: option.value } })
      }))
    },
    {
      label: "Sensitivity",
      submenu: ["low", "medium", "high"].map((level) => ({
        label: level[0].toUpperCase() + level.slice(1),
        type: "radio",
        checked: sideBarsSettings.sensitivity === level,
        click: () => updateSettings({ sideBars: { sensitivity: level } })
      }))
    },
    {
      label: "Bar Count",
      submenu: [
        { label: "Less", value: "low" },
        { label: "Medium", value: "medium" },
        { label: "More", value: "high" }
      ].map((option) => ({
        label: option.label,
        type: "radio",
        checked: sideBarsSettings.barDensity === option.value,
        click: () => updateSettings({ sideBars: { barDensity: option.value } })
      }))
    }
  ];
}

function buildFlatRipplesMenuItems() {
  const rippleSettings = visualizerSettings.flatRipples;

  return [
    {
      label: "Pulse Lines Settings",
      enabled: false
    },
    {
      label: "Mode",
      submenu: [
        { label: "Side Ripples", value: "sideRipples" },
        { label: "Flat Ripples", value: "flatRipples" }
      ].map((option) => ({
        label: option.label,
        type: "radio",
        checked: rippleSettings.mode === option.value,
        click: () => updateSettings({ flatRipples: { mode: option.value } })
      }))
    },
    {
      label: "Intensity",
      submenu: ["low", "medium", "high"].map((level) => ({
        label: level[0].toUpperCase() + level.slice(1),
        type: "radio",
        checked: rippleSettings.intensity === level,
        click: () => updateSettings({ flatRipples: { intensity: level } })
      }))
    },
    {
      label: "Speed",
      submenu: [
        { label: "Calm", value: "calm" },
        { label: "Balanced", value: "balanced" },
        { label: "Energetic", value: "energetic" }
      ].map((option) => ({
        label: option.label,
        type: "radio",
        checked: rippleSettings.speed === option.value,
        click: () => updateSettings({ flatRipples: { speed: option.value } })
      }))
    },
    {
      label: "Color",
      submenu: [
        { label: "Red", value: "red" },
        { label: "Blue", value: "blue" },
        { label: "White", value: "white" },
        { label: "Multicolor", value: "multicolor" }
      ].map((option) => ({
        label: option.label,
        type: "radio",
        checked: rippleSettings.colorStyle === option.value,
        click: () => updateSettings({ flatRipples: { colorStyle: option.value } })
      }))
    }
  ];
}

function buildDotParticlesMenuItems() {
  const dotSettings = visualizerSettings.dotParticles;

  return [
    {
      label: "Dot Particles Settings",
      enabled: false
    },
    {
      label: "Density",
      submenu: ["low", "medium", "high"].map((level) => ({
        label: level[0].toUpperCase() + level.slice(1),
        type: "radio",
        checked: dotSettings.density === level,
        click: () => updateSettings({ dotParticles: { density: level } })
      }))
    },
    {
      label: "Motion Style",
      submenu: [
        { label: "Calm", value: "calm" },
        { label: "Balanced", value: "balanced" },
        { label: "Energetic", value: "energetic" }
      ].map((option) => ({
        label: option.label,
        type: "radio",
        checked: dotSettings.motionStyle === option.value,
        click: () => updateSettings({ dotParticles: { motionStyle: option.value } })
      }))
    },
    {
      label: "Direction Behavior",
      submenu: [
        { label: "Mostly Clockwise", value: "mostlyClockwise" },
        { label: "Mostly Anticlockwise", value: "mostlyAnticlockwise" },
        { label: "Beat Reactive", value: "beatReactive" }
      ].map((option) => ({
        label: option.label,
        type: "radio",
        checked: dotSettings.directionBehavior === option.value,
        click: () => updateSettings({ dotParticles: { directionBehavior: option.value } })
      }))
    },
    {
      label: "Glow Strength",
      submenu: ["soft", "medium", "strong"].map((strength) => ({
        label: strength[0].toUpperCase() + strength.slice(1),
        type: "radio",
        checked: dotSettings.glowStrength === strength,
        click: () => updateSettings({ dotParticles: { glowStrength: strength } })
      }))
    }
  ];
}

function buildRippleFlowMenuItems() {
  const rippleSettings = visualizerSettings.rippleFlow;

  return [
    {
      label: "Ripple Flow Settings",
      enabled: false
    },
    {
      label: "Mode",
      submenu: [
        { label: "Side Ripples", value: "sideRipples" },
        { label: "Flat Ripples", value: "flatRipples" }
      ].map((option) => ({
        label: option.label,
        type: "radio",
        checked: rippleSettings.mode === option.value,
        click: () => updateSettings({ rippleFlow: { mode: option.value } })
      }))
    },
    {
      label: "Intensity",
      submenu: ["low", "medium", "high"].map((level) => ({
        label: level[0].toUpperCase() + level.slice(1),
        type: "radio",
        checked: rippleSettings.intensity === level,
        click: () => updateSettings({ rippleFlow: { intensity: level } })
      }))
    },
    {
      label: "Sensitivity",
      submenu: ["low", "medium", "high"].map((level) => ({
        label: level[0].toUpperCase() + level.slice(1),
        type: "radio",
        checked: rippleSettings.sensitivity === level,
        click: () => updateSettings({ rippleFlow: { sensitivity: level } })
      }))
    },
    {
      label: "Color",
      submenu: [
        { label: "Red", value: "red" },
        { label: "Blue", value: "blue" },
        { label: "White", value: "white" }
      ].map((option) => ({
        label: option.label,
        type: "radio",
        checked: rippleSettings.colorStyle === option.value,
        click: () => updateSettings({ rippleFlow: { colorStyle: option.value } })
      }))
    }
  ];
}

function buildSnowBubbleParticlesMenuItems() {
  const particleSettings = visualizerSettings.snowBubbleParticles;

  return [
    {
      label: "Snow Particles Settings",
      enabled: false
    },
    {
      label: "Snowfall Area",
      submenu: [
        { label: "Middle Section", value: "middle" },
        { label: "Entire Top Border", value: "fullWidth" }
      ].map((option) => ({
        label: option.label,
        type: "radio",
        checked: particleSettings.fallArea === option.value,
        click: () => updateSettings({ snowBubbleParticles: { fallArea: option.value } })
      }))
    },
    {
      label: "Density",
      submenu: ["low", "medium", "high"].map((level) => ({
        label: level[0].toUpperCase() + level.slice(1),
        type: "radio",
        checked: particleSettings.density === level,
        click: () => updateSettings({ snowBubbleParticles: { density: level } })
      }))
    },
    {
      label: "Motion Style",
      submenu: [
        { label: "Calm", value: "calm" },
        { label: "Balanced", value: "balanced" },
        { label: "Energetic", value: "energetic" }
      ].map((option) => ({
        label: option.label,
        type: "radio",
        checked: particleSettings.motionStyle === option.value,
        click: () => updateSettings({ snowBubbleParticles: { motionStyle: option.value } })
      }))
    },
    {
      label: "Glow Strength",
      submenu: ["soft", "medium", "strong"].map((strength) => ({
        label: strength[0].toUpperCase() + strength.slice(1),
        type: "radio",
        checked: particleSettings.glowStrength === strength,
        click: () => updateSettings({ snowBubbleParticles: { glowStrength: strength } })
      }))
    },
    {
      label: "Particle Size",
      submenu: [
        { label: "Small", value: "small" },
        { label: "Medium", value: "medium" },
        { label: "Large", value: "large" }
      ].map((option) => ({
        label: option.label,
        type: "radio",
        checked: particleSettings.particleSize === option.value,
        click: () => updateSettings({ snowBubbleParticles: { particleSize: option.value } })
      }))
    }
  ];
}

function buildEdgeCrystalsMenuItems() {
  const flutterSettings = visualizerSettings.edgeCrystals;

  return [
    {
      label: "Edge Crystals Settings",
      enabled: false
    },
    {
      label: "Flutter Style",
      submenu: [
        { label: "Soft", value: "soft" },
        { label: "Balanced", value: "balanced" },
        { label: "Energetic", value: "energetic" }
      ].map((option) => ({
        label: option.label,
        type: "radio",
        checked: flutterSettings.flutterStyle === option.value,
        click: () => updateSettings({ edgeCrystals: { flutterStyle: option.value } })
      }))
    },
    {
      label: "Density",
      submenu: ["low", "medium", "high"].map((level) => ({
        label: level[0].toUpperCase() + level.slice(1),
        type: "radio",
        checked: flutterSettings.density === level,
        click: () => updateSettings({ edgeCrystals: { density: level } })
      }))
    },
    {
      label: "Glow Strength",
      submenu: ["soft", "medium", "strong"].map((strength) => ({
        label: strength[0].toUpperCase() + strength.slice(1),
        type: "radio",
        checked: flutterSettings.glowStrength === strength,
        click: () => updateSettings({ edgeCrystals: { glowStrength: strength } })
      }))
    },
    {
      label: "Color Style",
      submenu: [
        { label: "Blue", value: "blue" },
        { label: "Purple", value: "purple" },
        { label: "Red", value: "red" },
        { label: "White", value: "white" }
      ].map((option) => ({
        label: option.label,
        type: "radio",
        checked: flutterSettings.colorStyle === option.value,
        click: () => updateSettings({ edgeCrystals: { colorStyle: option.value } })
      }))
    },
    {
      label: "Edge Mode",
      submenu: [
        { label: "Left", value: "left" },
        { label: "Right", value: "right" },
        { label: "Both", value: "both" }
      ].map((option) => ({
        label: option.label,
        type: "radio",
        checked: flutterSettings.edgeMode === option.value,
        click: () => updateSettings({ edgeCrystals: { edgeMode: option.value } })
      }))
    }
  ];
}

function buildSideBraidsMenuItems() {
  const braidSettings = visualizerSettings.sideBraids;

  return [
    {
      label: "Side Braids Settings",
      enabled: false
    },
    {
      label: "Braid Density",
      submenu: [
        { label: "Sparse", value: "sparse" },
        { label: "Medium", value: "medium" },
        { label: "Dense", value: "dense" }
      ].map((option) => ({
        label: option.label,
        type: "radio",
        checked: braidSettings.braidDensity === option.value,
        click: () => updateSettings({ sideBraids: { braidDensity: option.value } })
      }))
    },
    {
      label: "Braid Width",
      submenu: [
        { label: "Thin", value: "thin" },
        { label: "Medium", value: "medium" },
        { label: "Thick", value: "thick" }
      ].map((option) => ({
        label: option.label,
        type: "radio",
        checked: braidSettings.braidWidth === option.value,
        click: () => updateSettings({ sideBraids: { braidWidth: option.value } })
      }))
    },
    {
      label: "Motion Style",
      submenu: [
        { label: "Calm", value: "calm" },
        { label: "Balanced", value: "balanced" },
        { label: "Energetic", value: "energetic" }
      ].map((option) => ({
        label: option.label,
        type: "radio",
        checked: braidSettings.motionStyle === option.value,
        click: () => updateSettings({ sideBraids: { motionStyle: option.value } })
      }))
    },
    {
      label: "Color Style",
      submenu: [
        { label: "Cyan Pink", value: "cyanPink" },
        { label: "Blue Purple", value: "bluePurple" },
        { label: "Red Blue", value: "redBlue" },
        { label: "White", value: "white" }
      ].map((option) => ({
        label: option.label,
        type: "radio",
        checked: braidSettings.colorStyle === option.value,
        click: () => updateSettings({ sideBraids: { colorStyle: option.value } })
      }))
    },
    {
      label: "Flow Direction",
      submenu: [
        { label: "Top Down", value: "topDown" },
        { label: "Bottom Up", value: "bottomUp" }
      ].map((option) => ({
        label: option.label,
        type: "radio",
        checked: braidSettings.flowDirection === option.value,
        click: () => updateSettings({ sideBraids: { flowDirection: option.value } })
      }))
    },
    {
      label: "Glow Strength",
      submenu: [
        { label: "Soft", value: "soft" },
        { label: "Medium", value: "medium" },
        { label: "Strong", value: "strong" }
      ].map((option) => ({
        label: option.label,
        type: "radio",
        checked: braidSettings.glowStrength === option.value,
        click: () => updateSettings({ sideBraids: { glowStrength: option.value } })
      }))
    }
  ];
}

function buildPatronusMistMenuItems() {
  const mistSettings = visualizerSettings.patronusMist || {};
  const radioGroup = (label, key, options) => ({
    label,
    submenu: options.map((option) => ({
      label: option.label,
      type: "radio",
      checked: mistSettings[key] === option.value,
      click: () => updateSettings({ patronusMist: { [key]: option.value } })
    }))
  });

  return [
    {
      label: "Patronus Mist Settings",
      enabled: false
    },
    radioGroup("Color Style", "colorStyle", [
      { label: "Silver", value: "silver" },
      { label: "Ice Blue", value: "iceBlue" },
      { label: "Moonlight", value: "moonlight" },
      { label: "Twilight", value: "twilight" }
    ]),
    radioGroup("Edge Mode", "edgeMode", [
      { label: "Bottom", value: "bottom" },
      { label: "Top", value: "top" },
      { label: "Top & Bottom", value: "both" },
      { label: "Sides", value: "sides" }
    ]),
    radioGroup("Mist Density", "density", [
      { label: "Low", value: "low" },
      { label: "Medium", value: "medium" },
      { label: "High", value: "high" }
    ]),
    radioGroup("Sensitivity", "sensitivity", [
      { label: "Low", value: "low" },
      { label: "Medium", value: "medium" },
      { label: "High", value: "high" }
    ]),
    radioGroup("Motion Style", "motionStyle", [
      { label: "Calm", value: "calm" },
      { label: "Balanced", value: "balanced" },
      { label: "Energetic", value: "energetic" }
    ]),
    radioGroup("Glow Strength", "glowStrength", [
      { label: "Soft", value: "soft" },
      { label: "Medium", value: "medium" },
      { label: "Strong", value: "strong" }
    ])
  ];
}

function buildBloodlinesMenuItems() {
  const bloodSettings = visualizerSettings.bloodlines || {};
  const radioGroup = (label, key, options) => ({
    label,
    submenu: options.map((option) => ({
      label: option.label,
      type: "radio",
      checked: bloodSettings[key] === option.value,
      click: () => updateSettings({ bloodlines: { [key]: option.value } })
    }))
  });

  return [
    {
      label: "Bloodlines Settings",
      enabled: false
    },
    radioGroup("Color Style", "colorStyle", [
      { label: "Bloodline", value: "bloodline" },
      { label: "Winter Blood", value: "winterBlood" },
      { label: "Wildfire", value: "wildfire" },
      { label: "Obsidian Gold", value: "obsidianGold" }
    ]),
    radioGroup("Edge Mode", "edgeMode", [
      { label: "Bottom", value: "bottom" },
      { label: "Sides", value: "sides" },
      { label: "Perimeter", value: "perimeter" }
    ]),
    radioGroup("Channel Density", "density", [
      { label: "Low", value: "low" },
      { label: "Medium", value: "medium" },
      { label: "High", value: "high" }
    ]),
    radioGroup("Motion Style", "motionStyle", [
      { label: "Calm", value: "calm" },
      { label: "Balanced", value: "balanced" },
      { label: "Energetic", value: "energetic" }
    ]),
    radioGroup("Sensitivity", "sensitivity", [
      { label: "Low", value: "low" },
      { label: "Medium", value: "medium" },
      { label: "High", value: "high" }
    ]),
    radioGroup("Glow Strength", "glowStrength", [
      { label: "Soft", value: "soft" },
      { label: "Medium", value: "medium" },
      { label: "Strong", value: "strong" }
    ])
  ];
}

function buildPolarisMenuItems() {
  const polarisSettings = visualizerSettings.polaris || {};
  const radioGroup = (label, key, options) => ({
    label,
    submenu: options.map((option) => ({
      label: option.label,
      type: "radio",
      checked: polarisSettings[key] === option.value,
      click: () => updateSettings({ polaris: { [key]: option.value } })
    }))
  });

  return [
    {
      label: "Polaris Settings",
      enabled: false
    },
    radioGroup("Color Temperature", "colorStyle", [
      { label: "Polar Night", value: "polar" },
      { label: "Glacial", value: "glacial" },
      { label: "Twilight", value: "twilight" }
    ]),
    radioGroup("Ambient Intensity", "intensity", [
      { label: "Low", value: "low" },
      { label: "Medium", value: "medium" },
      { label: "High", value: "high" }
    ]),
    radioGroup("Mist Density", "density", [
      { label: "Low", value: "low" },
      { label: "Medium", value: "medium" },
      { label: "High", value: "high" }
    ]),
    radioGroup("Movement Speed", "motionStyle", [
      { label: "Calm", value: "calm" },
      { label: "Balanced", value: "balanced" },
      { label: "Energetic", value: "energetic" }
    ]),
    radioGroup("Frost Particles", "frostParticles", [
      { label: "Off", value: "off" },
      { label: "Subtle", value: "subtle" },
      { label: "Medium", value: "medium" },
      { label: "Rich", value: "rich" }
    ])
  ];
}

function buildFrostbiteMenuItems() {
  const frostSettings = visualizerSettings.frostbite || {};
  const radioGroup = (label, key, options) => ({
    label,
    submenu: options.map((option) => ({
      label: option.label,
      type: "radio",
      checked: frostSettings[key] === option.value,
      click: () => updateSettings({ frostbite: { [key]: option.value } })
    }))
  });
  const levels = [
    { label: "Low", value: "low" },
    { label: "Medium", value: "medium" },
    { label: "High", value: "high" }
  ];

  return [
    {
      label: "Frostbite Settings",
      enabled: false
    },
    radioGroup("Ice Tint", "colorStyle", [
      { label: "Glacier", value: "glacier" },
      { label: "Silver", value: "silver" },
      { label: "Midnight", value: "midnight" }
    ]),
    radioGroup("Frost Density", "density", levels),
    radioGroup("Expansion Intensity", "expansion", [
      { label: "Subtle", value: "subtle" },
      { label: "Balanced", value: "balanced" },
      { label: "Bold", value: "bold" }
    ]),
    radioGroup("Maximum Inward Reach", "reach", [
      { label: "Subtle", value: "subtle" },
      { label: "Medium", value: "medium" },
      { label: "Deep", value: "deep" }
    ]),
    radioGroup("Ice Glow", "glowStrength", [
      { label: "Soft", value: "soft" },
      { label: "Medium", value: "medium" },
      { label: "Strong", value: "strong" }
    ]),
    radioGroup("Audio Sensitivity", "sensitivity", levels)
  ];
}

function buildEventHorizonMenuItems() {
  const horizonSettings = visualizerSettings.eventHorizon || {};
  const radioGroup = (label, key, options) => ({
    label,
    submenu: options.map((option) => ({
      label: option.label,
      type: "radio",
      checked: horizonSettings[key] === option.value,
      click: () => updateSettings({ eventHorizon: { [key]: option.value } })
    }))
  });
  return [
    {
      label: "Event Horizon Settings",
      enabled: false
    },
    radioGroup("Color Style", "colorStyle", [
      { label: "Gargantua", value: "gargantua" },
      { label: "Singularity", value: "singularity" },
      { label: "Crimson Nova", value: "crimsonNova" },
      { label: "Monolith", value: "monolith" }
    ]),
    radioGroup("Edge Mode", "edgeMode", [
      { label: "Bottom", value: "bottom" },
      { label: "Top", value: "top" },
      { label: "Top & Bottom", value: "both" }
    ]),
    radioGroup("Horizon Scale", "horizonScale", [
      { label: "Subtle", value: "subtle" },
      { label: "Medium", value: "medium" },
      { label: "Grand", value: "grand" }
    ]),
    radioGroup("Sensitivity", "sensitivity", [
      { label: "Low", value: "low" },
      { label: "Medium", value: "medium" },
      { label: "High", value: "high" }
    ]),
    radioGroup("Motion Style", "motionStyle", [
      { label: "Calm", value: "calm" },
      { label: "Balanced", value: "balanced" },
      { label: "Energetic", value: "energetic" }
    ]),
    radioGroup("Glow Strength", "glowStrength", [
      { label: "Soft", value: "soft" },
      { label: "Medium", value: "medium" },
      { label: "Strong", value: "strong" }
    ])
  ];
}
function buildLiquidChromeMenuItems() {
  const chromeSettings = visualizerSettings.liquidChrome || {};
  const radioGroup = (label, key, options) => ({
    label,
    submenu: options.map((option) => ({
      label: option.label,
      type: "radio",
      checked: chromeSettings[key] === option.value,
      click: () => updateSettings({ liquidChrome: { [key]: option.value } })
    }))
  });
  return [
    {
      label: "Liquid Chrome Settings",
      enabled: false
    },
    radioGroup("Color Style", "colorStyle", [
      { label: "Iridescent", value: "iridescent" },
      { label: "Mercury", value: "mercury" },
      { label: "Obsidian Chrome", value: "obsidianChrome" },
      { label: "Rose Titanium", value: "roseTitanium" }
    ]),
    radioGroup("Edge Mode", "edgeMode", [
      { label: "Bottom", value: "bottom" },
      { label: "Top", value: "top" },
      { label: "Top & Bottom", value: "both" },
      { label: "Sides", value: "sides" }
    ]),
    radioGroup("Border Thickness", "borderThickness", [
      { label: "Thin", value: "thin" },
      { label: "Medium", value: "medium" },
      { label: "Thick", value: "thick" }
    ]),
    radioGroup("Motion Style", "motionStyle", [
      { label: "Calm", value: "calm" },
      { label: "Balanced", value: "balanced" },
      { label: "Energetic", value: "energetic" }
    ]),
    radioGroup("Sensitivity", "sensitivity", [
      { label: "Low", value: "low" },
      { label: "Medium", value: "medium" },
      { label: "High", value: "high" }
    ]),
    radioGroup("Glow Strength", "glowStrength", [
      { label: "Soft", value: "soft" },
      { label: "Medium", value: "medium" },
      { label: "Strong", value: "strong" }
    ]),
    radioGroup("Body Opacity", "bodyOpacity", [
      { label: "Clear", value: "clear" },
      { label: "Soft", value: "soft" },
      { label: "Medium", value: "medium" },
      { label: "Solid", value: "solid" }
    ])
  ];
}
function buildBioluminescenceMenuItems() {
  const bioSettings = visualizerSettings.bioluminescence || {};
  const radioGroup = (label, key, options) => ({
    label,
    submenu: options.map((option) => ({
      label: option.label,
      type: "radio",
      checked: bioSettings[key] === option.value,
      click: () => updateSettings({ bioluminescence: { [key]: option.value } })
    }))
  });
  return [
    {
      label: "Bioluminescence Settings",
      enabled: false
    },
    radioGroup("Color Style", "colorStyle", [
      { label: "Abyssal", value: "abyssal" },
      { label: "Seafoam", value: "seafoam" },
      { label: "Coral Violet", value: "coralViolet" },
      { label: "Moon Jelly", value: "moonJelly" }
    ]),
    radioGroup("Edge Mode", "edgeMode", [
      { label: "Bottom", value: "bottom" },
      { label: "Top", value: "top" },
      { label: "Top & Bottom", value: "both" },
      { label: "Sides", value: "sides" }
    ]),
    radioGroup("Veil Density", "density", [
      { label: "Low", value: "low" },
      { label: "Medium", value: "medium" },
      { label: "High", value: "high" }
    ]),
    radioGroup("Motion Style", "motionStyle", [
      { label: "Calm", value: "calm" },
      { label: "Balanced", value: "balanced" },
      { label: "Energetic", value: "energetic" }
    ]),
    radioGroup("Sensitivity", "sensitivity", [
      { label: "Low", value: "low" },
      { label: "Medium", value: "medium" },
      { label: "High", value: "high" }
    ]),
    radioGroup("Glow Strength", "glowStrength", [
      { label: "Soft", value: "soft" },
      { label: "Medium", value: "medium" },
      { label: "Strong", value: "strong" }
    ])
  ];
}
function buildActiveThemeMenuItems() {
  if (visualizerSettings.selectedTheme === "polaris") {
    return buildPolarisMenuItems();
  }

  if (visualizerSettings.selectedTheme === "frostbite") {
    return buildFrostbiteMenuItems();
  }
  if (visualizerSettings.selectedTheme === "eventHorizon") {
    return buildEventHorizonMenuItems();
  }
  if (visualizerSettings.selectedTheme === "liquidChrome") {
    return buildLiquidChromeMenuItems();
  }
  if (visualizerSettings.selectedTheme === "bioluminescence") {
    return buildBioluminescenceMenuItems();
  }

  if (visualizerSettings.selectedTheme === "patronusMist") {
    return buildPatronusMistMenuItems();
  }

  if (visualizerSettings.selectedTheme === "bloodlines") {
    return buildBloodlinesMenuItems();
  }

  if (visualizerSettings.selectedTheme === "reactiveBorder") {
    return buildReactiveBorderMenuItems();
  }

  if (visualizerSettings.selectedTheme === "flowBorder") {
    return buildFlowBorderMenuItems();
  }

  if (visualizerSettings.selectedTheme === "sideBars") {
    return buildSideBarsMenuItems();
  }

  if (visualizerSettings.selectedTheme === "flatRipples") {
    return buildFlatRipplesMenuItems();
  }

  if (visualizerSettings.selectedTheme === "dotParticles") {
    return buildDotParticlesMenuItems();
  }

  if (visualizerSettings.selectedTheme === "rippleFlow") {
    return buildRippleFlowMenuItems();
  }

  if (visualizerSettings.selectedTheme === "snowBubbleParticles") {
    return buildSnowBubbleParticlesMenuItems();
  }

  if (visualizerSettings.selectedTheme === "edgeCrystals") {
    return buildEdgeCrystalsMenuItems();
  }

  if (visualizerSettings.selectedTheme === "sideBraids") {
    return buildSideBraidsMenuItems();
  }

  if (visualizerSettings.selectedTheme === "auroraDrift") {
    return []; // No settings in Phase 1
  }

  if (visualizerSettings.selectedTheme === "crimsonDusk") {
    return []; // No settings in Phase 1
  }

  return buildAmbientWaveMenuItems();
}

function refreshTrayMenu() {
  if (!tray) {
    return;
  }

  const bridgeStatus = audioBridge ? audioBridge.getStatus() : {
    mode: "simulated",
    reason: "Audio bridge not started."
  };
  const helperConnected = bridgeStatus.mode === "helper";

  const menu = Menu.buildFromTemplate([
    {
      label: "Open Settings",
      click: () => createSettingsWindow()
    },
    { type: "separator" },
    {
      label: `Paraline ${APP_VERSION}`,
      enabled: false
    },
    {
      label: helperConnected ? "Audio Capture: Live" : "Audio Capture: Fallback",
      enabled: false
    },
    { type: "separator" },
    {
      label: isPaused ? "Resume Visualizer" : "Pause Visualizer",
      click: () => togglePaused()
    },
    {
      label: isHidden ? "Show Visualizer" : "Hide Visualizer",
      click: () => toggleHidden()
    },
    {
      label: "Reload Visualizer",
      click: () => reloadVisualizer()
    },
    {
      label: "Launch on Startup",
      type: "checkbox",
      checked: !!visualizerSettings.launchOnStartup,
      click: () => updateSettings({ launchOnStartup: !visualizerSettings.launchOnStartup })
    },
    {
      label: "Always on Top",
      type: "checkbox",
      checked: visualizerSettings.alwaysOnTop !== false,
      click: () => updateSettings({ alwaysOnTop: visualizerSettings.alwaysOnTop === false })
    },
    {
      label: "Focus Mode",
      type: "checkbox",
      checked: !!(visualizerSettings.focusMode && visualizerSettings.focusMode.enabled),
      click: () => updateSettings({ focusMode: { ...visualizerSettings.focusMode, enabled: !(visualizerSettings.focusMode && visualizerSettings.focusMode.enabled) } })
    },
    {
      label: "Desktop Lyrics (Beta)",
      type: "checkbox",
      checked: !!(visualizerSettings.desktopLyrics && visualizerSettings.desktopLyrics.enabled),
      click: () => updateSettings({ desktopLyrics: { ...visualizerSettings.desktopLyrics, enabled: !(visualizerSettings.desktopLyrics && visualizerSettings.desktopLyrics.enabled) } })
    },
    { type: "separator" },
    {
      label: "Visualizer Mode",
      submenu: buildMainThemeMenuItems()
    },
    { type: "separator" },
    ...buildActiveThemeMenuItems(),
    { type: "separator" },
    {
      label: `Reset ${THEME_LABELS[visualizerSettings.selectedTheme]} Settings`,
      click: () => resetCurrentThemeSettings()
    },
    {
      label: "Reset All Settings",
      click: () => resetAllSettings()
    },
    { type: "separator" },
    {
      label: "Contact & Feedback",
      click: () => openContactInSettings()
    },
    {
      label: "Open Landing Page",
      click: () => openExternalUrl(LANDING_URL)
    },
    {
      label: "View GitHub Repository",
      click: () => openExternalUrl(PROJECT_URL)
    },
    { type: "separator" },
    {
      label: "Quit App",
      click: () => app.quit()
    }
  ]);

  // We render the context menu in the HTML page to achieve the macOS glassmorphic look
  // tray.setContextMenu(menu);
  tray.setToolTip(`Paraline Visualizer - ${THEME_LABELS[visualizerSettings.selectedTheme]}`);
}

function showCustomContextMenu() {
  const cursorPoint = screen.getCursorScreenPoint();
  const targetDisplay = screen.getDisplayNearestPoint(cursorPoint);
  let overlayWindow = overlayWindows.get(targetDisplay.id);

  if (!overlayWindow || overlayWindow.isDestroyed()) {
    reconcileOverlayWindows();
    overlayWindow = overlayWindows.get(targetDisplay.id);
  }

  // Fallback to any active overlay window if target display has no overlay (e.g. primary-only targetMode)
  if (!overlayWindow || overlayWindow.isDestroyed()) {
    const active = getActiveOverlayWindows();
    overlayWindow = active[0];
  }

  if (!overlayWindow || overlayWindow.isDestroyed() || overlayWindow.webContents.isLoading()) {
    return;
  }

  for (const activeWindow of getActiveOverlayWindows()) {
    if (activeWindow !== overlayWindow && overlayMenuWindowIds.has(activeWindow.id)) {
      overlayMenuWindowIds.delete(activeWindow.id);
      applyOverlayClickThrough(activeWindow);
    }
  }

  // Force Windows to refresh the window's z-order relative to other topmost windows
  // (like the tray overflow panel) by toggling setAlwaysOnTop and calling moveTop()
  overlayWindow.setAlwaysOnTop(false);
  overlayWindow.setAlwaysOnTop(true, "screen-saver");
  overlayWindow.moveTop();
  applyOverlayClickThrough(overlayWindow);

  const winBounds = overlayWindow.getBounds();
  const localX = Math.max(10, Math.min(winBounds.width - 240, cursorPoint.x - winBounds.x));
  const localY = Math.max(10, Math.min(winBounds.height - 200, cursorPoint.y - winBounds.y));

  // Renderer enables mouse interception only after the menu and shield actually render.
  overlayWindow.webContents.send("show-context-menu", {
    x: localX,
    y: localY
  });
}

function createTray() {
  tray = new Tray(createTrayIcon());
  tray.on("click", () => {
    showCustomContextMenu();
  });
  tray.on("right-click", () => {
    showCustomContextMenu();
  });
  refreshTrayMenu();
}

app.whenReady().then(() => {
  Menu.setApplicationMenu(null);
  settingsStore = createSettingsStore(app.getPath("userData"));
  visualizerSettings = settingsStore.save(settingsStore.load());
  applyStartupSettings(visualizerSettings.launchOnStartup);
  registerGlobalShortcuts();
  reconcileWallpaperColorSource();

  if (app.isPackaged) {
    autoUpdater.checkForUpdatesAndNotify();
  }

  nativeTheme.on("updated", () => {
    sendVisualizerSettings();
  });
  systemPreferences.on("accent-color-changed", () => {
    sendVisualizerSettings();
  });
  systemPreferences.on("color-changed", () => {
    sendVisualizerSettings();
  });

  // --- NEW: Start Theme Automation Agent ---
  themeAgent = new ThemeAgent(settingsStore, (themeName) => {
    updateSettings({ selectedTheme: themeName });
  });
  
  themeAgent.start();
  // -----------------------------------------

  powerMonitor.on("suspend", () => {
    wasPausedBeforeSleep = isPaused;
    isPaused = true;
    clearLyricsPauseTimer();
    sendVisualizerSettings();
    refreshTrayMenu();
  });

  powerMonitor.on("resume", () => {
    isPaused = wasPausedBeforeSleep;
    if (themeAgent && typeof themeAgent.checkNow === "function") {
      themeAgent.checkNow();
    }
    sendVisualizerSettings();
    refreshTrayMenu();
    setTimeout(() => {
      refreshOverlayZOrder();
      syncBottomWindowsWithBridge();
    }, 500);
  });

  powerMonitor.on("unlock-screen", () => {
    setTimeout(() => {
      refreshOverlayZOrder();
      syncBottomWindowsWithBridge();
    }, 300);
  });

  ipcMain.handle("audio-bridge-status", () => {
    if (!audioBridge) {
      return {
        mode: "simulated",
        reason: "Audio bridge not created yet."
      };
    }

    return audioBridge.getStatus();
  });

  ipcMain.handle("visualizer-settings:get", (event) => {
    let displayId = null;
    if (event && event.sender) {
      for (const [id, win] of overlayWindows.entries()) {
        if (!win.isDestroyed() && win.webContents === event.sender) {
          displayId = id;
          break;
        }
      }
    }
    return getRendererSettings(displayId);
  });

  ipcMain.handle("displays:get-info", () => {
    return getDisplaysInfoPayload();
  });

  ipcMain.handle("lyrics:get-state", () => {
    return buildLyricsStatePayload();
  });

  ipcMain.handle("lyrics:get-status", () => {
    return buildLyricsStatusPayload();
  });

  ipcMain.on("visualizer-action", (event, { action, data }) => {
    if (action === "toggle-paused") {
      togglePaused();
    } else if (action === "toggle-hide") {
      toggleHidden();
    } else if (action === "reload") {
      reloadVisualizer();
    } else if (action === "reset-theme") {
      resetCurrentThemeSettings();
    } else if (action === "reset-all") {
      resetAllSettings();
    } else if (action === "open-url") {
      openExternalUrl(data);
    } else if (action === "open-settings") {
      createSettingsWindow();
    } else if (action === "open-contact") {
      openContactInSettings();
    } else if (action === "quit") {
      app.quit();
    }
  });

  ipcMain.on("set-ignore-mouse-events", (event, ignore) => {
    const overlayWindow = getOverlayWindowFromWebContents(event.sender);

    if (!overlayWindow) {
      return;
    }

    if (ignore) {
      overlayMenuWindowIds.delete(overlayWindow.id);
      applyOverlayClickThrough(overlayWindow);
      overlayWindow.blur();
    } else if (!isHidden) {
      overlayMenuWindowIds.add(overlayWindow.id);
      overlayWindow.setIgnoreMouseEvents(false);
    }
  });

  ipcMain.handle("visualizer-settings:update", (_event, patch) => {
    updateSettings(patch);
    return getRendererSettings();
  });

  ipcMain.handle("app:toggle-pause", () => {
    togglePaused();
    return isPaused;
  });

  ipcMain.handle("app:toggle-hide", () => {
    toggleHidden();
    return isHidden;
  });

  ipcMain.handle("app:reload-visualizer", () => {
    reloadVisualizer();
  });

  ipcMain.handle("theme-profiles:get", () => {
    return getThemeProfiles();
  });

  ipcMain.handle("theme-profiles:save", (_event, profileName) => {
    return saveThemeProfile(profileName);
  });

  ipcMain.handle("theme-profiles:load", (_event, profileName) => {
    return loadThemeProfile(profileName);
  });

  ipcMain.handle("theme-profiles:delete", (_event, profileName) => {
    return deleteThemeProfile(profileName);
  });

  ipcMain.handle("theme-profiles:reset", () => {
    resetAllSettings();
    return getRendererSettings();
  });

  ipcMain.handle("theme-profiles:duplicate", async (_, profileName) => {
    return duplicateThemeProfile(profileName);
  });

  ipcMain.handle("theme-profiles:reset-current", () => {
    resetCurrentThemeSettings();
    return getRendererSettings();
  });

  ipcMain.handle("shortcuts:suspend", (_event, suspend) => {
    globalShortcutsSuspended = suspend;
    if (suspend) {
      globalShortcut.unregisterAll();
    } else {
      registerGlobalShortcuts();
    }
  });

  ipcMain.handle("theme-profiles:export", async (_event, profileName) => {
    const profiles = settingsStore.loadProfiles();

    if (!profiles[profileName]) {
      return { success: false };
    }

    const dialogParent = settingsWindow && !settingsWindow.isDestroyed()
      ? settingsWindow
      : BrowserWindow.getFocusedWindow();
    const result = await dialog.showSaveDialog(dialogParent, {
      title: "Export Theme Profile",
      defaultPath: `${profileName}.json`,
      filters: [
        {
          name: "JSON Files",
          extensions: ["json"]
        }
      ]
    });

    if (result.canceled || !result.filePath) {
      return { success: false };
    }

    try {
      require("fs").writeFileSync(
        result.filePath,
        JSON.stringify(profiles[profileName], null, 2)
      );
      return { success: true };
    } catch (err) {
      return { success: false, error: err && err.message ? err.message : "Failed to write file" };
    }
  });

  ipcMain.handle("settings:export-all", async () => {
    const backup = {
        version: 1,
        settings: settingsStore.load(),
        profiles: settingsStore.loadProfiles()
    };
    const dialogParent = settingsWindow && !settingsWindow.isDestroyed()
      ? settingsWindow
      : BrowserWindow.getFocusedWindow();
    const result = await dialog.showSaveDialog(dialogParent, {
      title: "Export Settings Backup",
      defaultPath: "paraline-settings-backup.json",
      filters: [
        {
          name: "JSON Files",
          extensions: ["json"]
        }
      ]
    });

    if (result.canceled || !result.filePath) {
      return { success: false };
    }

    try {
      require("fs").writeFileSync(
        result.filePath,
        JSON.stringify(backup, null, 2)
      );
      return { success: true };
    } catch (err) {
      return { success: false, error: err && err.message ? err.message : "Failed to write file" };
    }
  });
  ipcMain.handle("theme-profiles:import", async () => {
    try {
      const dialogParent = settingsWindow && !settingsWindow.isDestroyed()
        ? settingsWindow
        : BrowserWindow.getFocusedWindow();
      const result = await dialog.showOpenDialog(dialogParent, {
        title: "Import Theme Profile",
        filters: [
          {
            name: "JSON Files",
            extensions: ["json"]
          }
        ],
        properties: ["openFile"]
      });

      if (result.canceled || result.filePaths.length === 0) {
        return { success: false };
      }

      const filePath = result.filePaths[0];

      // Check file size (100KB limit to prevent DoS attacks)
      const stats = fs.statSync(filePath);
      const MAX_FILE_SIZE = 100 * 1024; // 100KB
      if (stats.size > MAX_FILE_SIZE) {
        return { success: false, error: "File too large. Maximum size is 100KB." };
      }

      const importedProfile = JSON.parse(
        require("fs").readFileSync(filePath, "utf8")
      );

      // Validate imported profile structure
      if (!importedProfile || typeof importedProfile !== "object" || Array.isArray(importedProfile)) {
        return { success: false, error: "Invalid theme profile format" };
      }

      // Sanitize the imported profile to prevent prototype pollution and arbitrary property injection
      const sanitizedProfile = sanitizeSettings(importedProfile);

      const rawProfileName = path.basename(filePath, ".json");
      if (!isValidProfileName(rawProfileName)) {
        return { success: false, error: "Invalid profile name: The filename contains unsupported characters. Please rename the file using only letters, numbers, spaces, hyphens, underscores, and parentheses (maximum 64 characters)." };
      }
      const profileName = rawProfileName;
      const profiles = settingsStore.loadProfiles();

      profiles[profileName] = sanitizedProfile;
      settingsStore.saveProfiles(profiles);

      return {
        success: true,
        profileName
      };
    } catch (error) {
      console.error("Failed to import theme profile:", error);
      return { success: false, error: error.message };
    }
  });
  
  ipcMain.handle("settings:import-all", async () => {
    try {
      const dialogParent = settingsWindow && !settingsWindow.isDestroyed()
        ? settingsWindow
        : BrowserWindow.getFocusedWindow();

      const result = await dialog.showOpenDialog(dialogParent, {
        title: "Import Settings Backup",
        filters: [
          {
            name: "JSON Files",
            extensions: ["json"]
          }
        ],
        properties: ["openFile"]
      });

      if (result.canceled || result.filePaths.length === 0) {
        return { success: false };
      }

      const filePath = result.filePaths[0];

      // Check file size (100KB limit to prevent DoS attacks)
      const stats = fs.statSync(filePath);
      const MAX_FILE_SIZE = 100 * 1024; // 100KB
      if (stats.size > MAX_FILE_SIZE) {
        return { success: false, error: "File too large. Maximum size is 100KB." };
      }

      const importedBackup = JSON.parse(
          require("fs").readFileSync(filePath, "utf8")
      );

      if (
          !importedBackup ||
          typeof importedBackup !== "object" ||
          Array.isArray(importedBackup)
      ) {
          return { success: false, error: "Invalid backup format" };
      }
      const cleanSettings = sanitizeSettings(
          importedBackup.settings || {}
      );

      settingsStore.save(cleanSettings);

    const safeProfiles = sanitizeBackupProfiles(importedBackup.profiles);

    settingsStore.saveProfiles(safeProfiles);

      visualizerSettings = cleanSettings;

      applyStartupSettings(visualizerSettings.launchOnStartup);
      applyFocusModeState();

      if (themeAgent) {
          themeAgent.start();
      }

      registerGlobalShortcuts();
      reconcileDesktopLyricsState();
      sendVisualizerSettings();
      refreshTrayMenu();
      reconcileWallpaperColorSource();

      return {                                    
        success: true,
      };
    }
    catch (error) {
      console.error("Failed to import settings backup:", error);
      return { success: false, error: error.message };
    }
  });
  
  ipcMain.handle("app:open-external", (_event, url) => {
    openExternalUrl(url);
  });

  ipcMain.handle("contact:submit", async (_event, payload) => {
    return submitContactMessage(payload, APP_VERSION);
  });

  reconcileOverlayWindows();
  
  ipcMain.handle("onboarding:dismiss", (_event, payload = {}) => {
    dismissOnboarding(!!payload.dontShowAgain);
    return { success: true };
  });

  const showOnboarding = shouldShowOnboarding();
  console.log(
    "[Paraline] onboarding check:",
    showOnboarding,
    "onboardingSeen:",
    visualizerSettings ? visualizerSettings.onboardingSeen : undefined
  );

  if (showOnboarding) {
    createOnboardingWindow();
  }

  createTray();
  sendVisualizerSettings();

  // Start Focus Mode polling if it was previously enabled
  applyFocusModeState();

  // Start the simulated fallback first so any real helper level can immediately disable it.
  startSimulatedAudioFallback();

  audioBridge = createAudioBridge((value, bands) => {
    stopSimulatedAudioFallback();
    sendAudioLevel(value, "helper", bands);
  }, handleAudioBridgeStatusChange, (colors) => {
    updateWallpaperColors(colors);
  }, (media) => {
    handleMediaSessionUpdate(media);
  });
  reconcileWallpaperColorSource();
  lyricsService = createLyricsService({ userDataPath: app.getPath("userData") });
  reconcileDesktopLyricsState();

  // Defer starting the audio bridge to prevent startup resource contention and SmartScreen lags from blocking Electron initialization
  setTimeout(() => {
    if (!isQuitting) {
      audioBridge.start();
    }
  }, 4000);

  refreshTrayMenu();

  screen.on("display-metrics-changed", handleDisplayMetricsChanged);
  screen.on("display-added", handleDisplayAdded);
  screen.on("display-removed", handleDisplayRemoved);

  app.on("activate", () => {
    if (!hasActiveOverlayWindows()) {
      reconcileOverlayWindows();
    }
  });
});

app.on("second-instance", () => {
  reconcileOverlayWindows();
  sendVisualizerSettings();
});

app.on("before-quit", () => {
  isQuitting = true;
  stopSimulatedAudioFallback();
  destroyAllOverlayWindows();
  destroyAllLyricsWindows();
  stopFocusModePolling();

  if (themeAgent) {
    themeAgent.stop();
  }

  if (wallpaperPollInterval) {
    clearInterval(wallpaperPollInterval);
    wallpaperPollInterval = null;
  }

  if (audioBridge) {
    audioBridge.stop();
  }
});

app.on("will-quit", () => {
  stopSimulatedAudioFallback();
  globalShortcut.unregisterAll();
});

app.on("window-all-closed", () => {
  if (!isQuitting && screen.getAllDisplays().length === 0) {
    return;
  }

  isQuitting = true;
  stopSimulatedAudioFallback();
  stopFocusModePolling();

  if (audioBridge) {
    audioBridge.stop();
  }

  if (process.platform !== "darwin") {
    app.quit();
  }
});

module.exports = {
  _sanitizeBackupProfiles: sanitizeBackupProfiles
};
