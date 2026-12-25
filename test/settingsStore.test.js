const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const {
  DEFAULT_SETTINGS,
  createDefaultSettings,
  createThemeDefaults,
  createSettingsStore,
  sanitizeSettings,
  sanitizeProfiles
} = require("../settingsStore");

const Module = require("module");
const originalRequire = Module.prototype.require;
Module.prototype.require = function (id) {
  if (id === "electron") {
    return {
      app: {
        getVersion: () => "0.0.0-test",
        requestSingleInstanceLock: () => true,
        whenReady: () => ({ then: () => {} }),
        on: () => {},
        quit: () => {},
        isPackaged: false
      },
      BrowserWindow: { getFocusedWindow: () => null },
      ipcMain: { handle: () => {}, on: () => {} },
      Menu: {},
      Tray: function Tray() {},
      nativeImage: {},
      screen: {},
      shell: {},
      dialog: {},
      nativeTheme: {},
      systemPreferences: {},
      powerMonitor: {},
      globalShortcut: {}
    };
  }

  if (id === "electron-updater") {
    return { autoUpdater: { checkForUpdatesAndNotify: () => {} } };
  }

  return originalRequire.apply(this, arguments);
};
const { _sanitizeBackupProfiles } = require("../main");
Module.prototype.require = originalRequire;

test("settingsStore - Default Settings Creation", () => {
  const defaults = createDefaultSettings();
  assert.ok(defaults.onboardingSeen === false);
  assert.ok(defaults.selectedTheme === "ambientWave");
  assert.strictEqual(defaults.alwaysOnTop, true);
  assert.deepStrictEqual(defaults.ambientWave.tone, "blue");
});

test("settingsStore - sanitizeSettings with empty/invalid inputs", () => {
  const sanitized = sanitizeSettings({});
  assert.strictEqual(sanitized.onboardingSeen, false);
  assert.strictEqual(sanitized.selectedTheme, "ambientWave");
  assert.strictEqual(sanitized.alwaysOnTop, true);
  assert.deepStrictEqual(sanitized.customColors, ["#00f2fe", "#4facfe", "#8ee2ff"]);
  assert.strictEqual(sanitized.themeAutomation.enabled, false);
});

test("settingsStore - alwaysOnTop setting validation and fallback", () => {
  assert.strictEqual(DEFAULT_SETTINGS.alwaysOnTop, true);
  assert.strictEqual(createDefaultSettings().alwaysOnTop, true);

  const sanitizedTrue = sanitizeSettings({ alwaysOnTop: true });
  assert.strictEqual(sanitizedTrue.alwaysOnTop, true);

  const sanitizedFalse = sanitizeSettings({ alwaysOnTop: false });
  assert.strictEqual(sanitizedFalse.alwaysOnTop, false);

  const sanitizedInvalid = sanitizeSettings({ alwaysOnTop: "yes" });
  assert.strictEqual(sanitizedInvalid.alwaysOnTop, true);

  const sanitizedNull = sanitizeSettings({ alwaysOnTop: null });
  assert.strictEqual(sanitizedNull.alwaysOnTop, true);
});

test("settingsStore - sanitizeSettings clamps custom thickness, gap, sensitivity, speed", () => {
  const input = {
    selectedTheme: "ambientWave",
    sideBars: {
      customThickness: 100,      // should clamp to 20
      customGap: 0,             // should clamp to 2
      customSensitivity: -50,   // should clamp to 1
    },
    sideBraids: {
      customSpeed: 500          // should clamp to 100
    }
  };
  const sanitized = sanitizeSettings(input);
  assert.strictEqual(sanitized.sideBars.customThickness, 20);
  assert.strictEqual(sanitized.sideBars.customGap, 2);
  assert.strictEqual(sanitized.sideBars.customSensitivity, 1);
  assert.strictEqual(sanitized.sideBraids.customSpeed, 100);
});

test("settingsStore - sanitizeSettings validates customColors array length and format", () => {
  // Test invalid length
  const inputInvalidLen = {
    selectedTheme: "ambientWave",
    customColors: ["#ffffff", "#000000"]
  };
  const sanitized1 = sanitizeSettings(inputInvalidLen);
  assert.deepStrictEqual(sanitized1.customColors, DEFAULT_SETTINGS.customColors);

  // Test invalid hex format
  const inputInvalidHex = {
    selectedTheme: "ambientWave",
    customColors: ["#ffffff", "#000000", "invalid"]
  };
  const sanitized2 = sanitizeSettings(inputInvalidHex);
  assert.deepStrictEqual(sanitized2.customColors, DEFAULT_SETTINGS.customColors);

  // Test valid hex format
  const inputValid = {
    selectedTheme: "ambientWave",
    customColors: ["#111111", "#222222", "#333333"]
  };
  const sanitized3 = sanitizeSettings(inputValid);
  assert.deepStrictEqual(sanitized3.customColors, ["#111111", "#222222", "#333333"]);
});

test("settingsStore - Legacy Migration (edgeFlutter to edgeCrystals)", () => {
  const legacyInput = {
    selectedTheme: "edgeFlutter",
    edgeFlutter: {
      flutterStyle: "energetic",
      density: "high"
    }
  };
  const sanitized = sanitizeSettings(legacyInput);
  assert.strictEqual(sanitized.selectedTheme, "edgeCrystals");
  assert.strictEqual(sanitized.edgeCrystals.flutterStyle, "energetic");
  assert.strictEqual(sanitized.edgeCrystals.density, "high");
});

test("settingsStore - Legacy Theme Automation Migration", () => {
  const input = {
    selectedTheme: "ambientWave",
    themeAutomation: {
      enabled: true,
      checkIntervalMinutes: 200, // should clamp to 120
      dayStartHour: 25,          // should fall back to default
      nightStartHour: -2         // should fall back to default
    }
  };
  const sanitized = sanitizeSettings(input);
  assert.strictEqual(sanitized.themeAutomation.enabled, true);
  assert.strictEqual(sanitized.themeAutomation.checkIntervalMinutes, 120);
  assert.strictEqual(sanitized.themeAutomation.dayStartHour, DEFAULT_SETTINGS.themeAutomation.dayStartHour);
  assert.strictEqual(sanitized.themeAutomation.nightStartHour, DEFAULT_SETTINGS.themeAutomation.nightStartHour);
});

test("settingsStore - Theme Automation rejects invalid mode and falls back to default", () => {
  const input = {
    selectedTheme: "ambientWave",
    themeAutomation: {
      enabled: true,
      mode: "randomMode" // invalid, should fall back to default ("dayNight")
    }
  };
  const sanitized = sanitizeSettings(input);
  assert.strictEqual(sanitized.themeAutomation.enabled, true);
  assert.strictEqual(sanitized.themeAutomation.mode, DEFAULT_SETTINGS.themeAutomation.mode);

  // Also cover non-string / missing values
  const cases = [undefined, null, 123, {}, [], ""];
  for (const mode of cases) {
    const result = sanitizeSettings({
      selectedTheme: "ambientWave",
      themeAutomation: { mode }
    });
    assert.strictEqual(result.themeAutomation.mode, DEFAULT_SETTINGS.themeAutomation.mode);
  }

  // Valid mode should pass through unchanged
  const validResult = sanitizeSettings({
    selectedTheme: "ambientWave",
    themeAutomation: { mode: "dayNight" }
  });
  assert.strictEqual(validResult.themeAutomation.mode, "dayNight");
});

test("settingsStore - Theme Automation parses and clamps check interval strings", () => {
  const cases = [
    ["15", 15],
    [15, 15],
    ["0", 1],
    ["99999", 120],
    ["abc", DEFAULT_SETTINGS.themeAutomation.checkIntervalMinutes],
    [null, DEFAULT_SETTINGS.themeAutomation.checkIntervalMinutes],
    [{}, DEFAULT_SETTINGS.themeAutomation.checkIntervalMinutes],
    [[], DEFAULT_SETTINGS.themeAutomation.checkIntervalMinutes]
  ];

  for (const [checkIntervalMinutes, expected] of cases) {
    const sanitized = sanitizeSettings({
      selectedTheme: "ambientWave",
      themeAutomation: { checkIntervalMinutes }
    });
    assert.strictEqual(sanitized.themeAutomation.checkIntervalMinutes, expected);
    assert.strictEqual(typeof sanitized.themeAutomation.checkIntervalMinutes, "number");
  }
});

test("settingsStore - Theme Automation avoids equal hours", () => {
  const input = {
    themeAutomation: {
      dayStartHour: 10,
      nightStartHour: 10
    }
  };
  const sanitized = sanitizeSettings(input);
  assert.strictEqual(sanitized.themeAutomation.dayStartHour, DEFAULT_SETTINGS.themeAutomation.dayStartHour);
  assert.strictEqual(sanitized.themeAutomation.nightStartHour, DEFAULT_SETTINGS.themeAutomation.nightStartHour);
});

test("settingsStore - Legacy Theme conversion (sensitivity mapping)", () => {
  const legacy = {
    theme: "rainbow",
    sensitivity: 5.0
  };
  const sanitized = sanitizeSettings(legacy);
  assert.strictEqual(sanitized.selectedTheme, "reactiveBorder");
  assert.strictEqual(sanitized.reactiveBorder.intensity, "high");
});

test("settingsStore - dotParticles beat reactiveness settings validation and fallback", () => {
  const defaults = sanitizeSettings({ selectedTheme: "dotParticles" });
  assert.strictEqual(defaults.dotParticles.customBeatSensitivity, 50);
  assert.strictEqual(defaults.dotParticles.customReverseStrength, 50);
  assert.strictEqual(defaults.dotParticles.customSwitchCooldown, 50);

  const custom = sanitizeSettings({
    selectedTheme: "dotParticles",
    dotParticles: {
      customBeatSensitivity: 80,
      customReverseStrength: 95,
      customSwitchCooldown: 20
    }
  });
  assert.strictEqual(custom.dotParticles.customBeatSensitivity, 80);
  assert.strictEqual(custom.dotParticles.customReverseStrength, 95);
  assert.strictEqual(custom.dotParticles.customSwitchCooldown, 20);

  const clamped = sanitizeSettings({
    selectedTheme: "dotParticles",
    dotParticles: {
      customBeatSensitivity: -10,
      customReverseStrength: 999,
      customSwitchCooldown: "invalid"
    }
  });
  assert.strictEqual(clamped.dotParticles.customBeatSensitivity, 1);
  assert.strictEqual(clamped.dotParticles.customReverseStrength, 100);
  assert.strictEqual(clamped.dotParticles.customSwitchCooldown, 50);
});

test("settingsStore - Focus Mode sanitization and clamping", () => {
  const input = {
    selectedTheme: "ambientWave",
    focusMode: {
      enabled: true,
      dimOpacity: 1.5,          // should clamp to 1
      idleTimeout: 75,         // should clamp to 60
      transitionDuration: 15    // should clamp to 10
    }
  };
  const sanitized = sanitizeSettings(input);
  assert.strictEqual(sanitized.focusMode.enabled, true);
  assert.strictEqual(sanitized.focusMode.dimOpacity, 1);
  assert.strictEqual(sanitized.focusMode.idleTimeout, 60);
  assert.strictEqual(sanitized.focusMode.transitionDuration, 10);

  const inputMin = {
    selectedTheme: "ambientWave",
    focusMode: {
      enabled: false,
      dimOpacity: -0.5,        // should clamp to 0
      idleTimeout: 0,          // should clamp to 1
      transitionDuration: 0.05 // should clamp to 0.1
    }
  };
  const sanitizedMin = sanitizeSettings(inputMin);
  assert.strictEqual(sanitizedMin.focusMode.enabled, false);
  assert.strictEqual(sanitizedMin.focusMode.dimOpacity, 0);
  assert.strictEqual(sanitizedMin.focusMode.idleTimeout, 1);
  assert.strictEqual(sanitizedMin.focusMode.transitionDuration, 0.1);
});

test("settingsStore - Dual Theme sanitization and clamping", () => {
  const input = {
    selectedTheme: "ambientWave",
    dualTheme: {
      enabled: true,
      secondaryTheme: "dotParticles",
      opacity: 1.5 // should clamp to 1.0
    }
  };
  const sanitized = sanitizeSettings(input);
  assert.strictEqual(sanitized.dualTheme.enabled, true);
  assert.strictEqual(sanitized.dualTheme.secondaryTheme, "dotParticles");
  assert.strictEqual(sanitized.dualTheme.opacity, 1.0);

  const inputInvalid = {
    selectedTheme: "ambientWave",
    dualTheme: {
      enabled: false,
      secondaryTheme: "nonExistentTheme", // should fallback to "none"
      opacity: -0.2 // should clamp to 0.1
    }
  };
  const sanitizedInvalid = sanitizeSettings(inputInvalid);
  assert.strictEqual(sanitizedInvalid.dualTheme.enabled, false);
  assert.strictEqual(sanitizedInvalid.dualTheme.secondaryTheme, "none");
  assert.strictEqual(sanitizedInvalid.dualTheme.opacity, 0.1);
});

test("settingsStore - Multi-Monitor sanitization and defaults", () => {
  // Test defaults
  const def = createDefaultSettings();
  assert.deepStrictEqual(def.multiMonitor, {
    targetMode: "all",
    customDisplayIds: [],
    mirrorMode: false,
    seamSuppression: false,
    splitTheme: false
  });

  // Test valid custom settings
  const inputValid = {
    multiMonitor: {
      targetMode: "custom",
      customDisplayIds: [1, "254", "  ", null, 3],
      mirrorMode: true,
      seamSuppression: true,
      splitTheme: true
    }
  };
  const sanitizedValid = sanitizeSettings(inputValid);
  assert.strictEqual(sanitizedValid.multiMonitor.targetMode, "custom");
  assert.deepStrictEqual(sanitizedValid.multiMonitor.customDisplayIds, ["1", "254", "3"]);
  assert.strictEqual(sanitizedValid.multiMonitor.mirrorMode, true);
  assert.strictEqual(sanitizedValid.multiMonitor.seamSuppression, true);
  assert.strictEqual(sanitizedValid.multiMonitor.splitTheme, true);

  // Test invalid targetMode fallback and non-boolean sanitization
  const inputInvalid = {
    multiMonitor: {
      targetMode: "superWideOnly", // invalid -> fallback to "all"
      customDisplayIds: "not-an-array", // fallback to []
      mirrorMode: "yes", // invalid -> fallback to false
      seamSuppression: null, // invalid -> fallback to false
      splitTheme: 123 // invalid -> fallback to false
    }
  };
  const sanitizedInvalid = sanitizeSettings(inputInvalid);
  assert.strictEqual(sanitizedInvalid.multiMonitor.targetMode, "all");
  assert.deepStrictEqual(sanitizedValid.multiMonitor.customDisplayIds.length, 3);
  assert.deepStrictEqual(sanitizedInvalid.multiMonitor.customDisplayIds, []);
  assert.strictEqual(sanitizedInvalid.multiMonitor.mirrorMode, false);
  assert.strictEqual(sanitizedInvalid.multiMonitor.seamSuppression, false);
  assert.strictEqual(sanitizedInvalid.multiMonitor.splitTheme, false);
});

test("settingsStore - Color Modulation sanitization and clamping", () => {
  const input = {
    selectedTheme: "ambientWave",
    colorModulation: {
      enabled: true,
      mode: "invalid_mode", // should clamp/fallback to "amplitude"
      sensitivity: 6.5,      // should clamp to 5.0
      transitionSpeed: 1.5   // should clamp to 1.0
    }
  };
  const sanitized = sanitizeSettings(input);
  assert.strictEqual(sanitized.colorModulation.enabled, true);
  assert.strictEqual(sanitized.colorModulation.mode, "amplitude");
  assert.strictEqual(sanitized.colorModulation.sensitivity, 5.0);
  assert.strictEqual(sanitized.colorModulation.transitionSpeed, 1.0);

  const inputMin = {
    selectedTheme: "ambientWave",
    colorModulation: {
      enabled: false,
      mode: "beat",
      sensitivity: 0.5,      // should clamp to 1.0
      transitionSpeed: 0.001  // should clamp to 0.01
    }
  };
  const sanitizedMin = sanitizeSettings(inputMin);
  assert.strictEqual(sanitizedMin.colorModulation.enabled, false);
  assert.strictEqual(sanitizedMin.colorModulation.mode, "beat");
  assert.strictEqual(sanitizedMin.colorModulation.sensitivity, 1.0);
  assert.strictEqual(sanitizedMin.colorModulation.transitionSpeed, 0.01);
});

test("settingsStore - Synthwave Horizon sanitization and clamping", () => {
  const input = {
    selectedTheme: "synthwaveHorizon",
    synthwaveHorizon: {
      colorStyle: "sunset",
      speed: "energetic",
      horizonHeight: "tall",
      sunPulse: "off",
      glowStrength: "strong",
      customThickness: 100,
      customGlowStrength: 100,
      customSpeed: 100,
      customColors: ["#ff007f", "#00f2fe", "#ffe600"]
    }
  };
  const sanitized = sanitizeSettings(input);
  assert.strictEqual(sanitized.selectedTheme, "synthwaveHorizon");
  assert.strictEqual(sanitized.synthwaveHorizon.colorStyle, "sunset");
  assert.strictEqual(sanitized.synthwaveHorizon.speed, "energetic");
  assert.strictEqual(sanitized.synthwaveHorizon.horizonHeight, "tall");
  assert.strictEqual(sanitized.synthwaveHorizon.sunPulse, "off");
  assert.strictEqual(sanitized.synthwaveHorizon.glowStrength, "strong");
  assert.strictEqual(sanitized.synthwaveHorizon.customThickness, 20); // clamped to max 20
  assert.strictEqual(sanitized.synthwaveHorizon.customGlowStrength, 100);
  assert.strictEqual(sanitized.synthwaveHorizon.customSpeed, 100);
  assert.deepStrictEqual(sanitized.synthwaveHorizon.customColors, ["#ff007f", "#00f2fe", "#ffe600"]);

  // Test invalid fallbacks
  const inputInvalid = {
    selectedTheme: "synthwaveHorizon",
    synthwaveHorizon: {
      colorStyle: "bogus",
      speed: "ultra",
      horizonHeight: "giant",
      sunPulse: "maybe",
      glowStrength: "extreme",
      customGlowStrength: -10
    }
  };
  const sanitizedInvalid = sanitizeSettings(inputInvalid);
  assert.strictEqual(sanitizedInvalid.synthwaveHorizon.colorStyle, "outrun");
  assert.strictEqual(sanitizedInvalid.synthwaveHorizon.speed, "balanced");
  assert.strictEqual(sanitizedInvalid.synthwaveHorizon.horizonHeight, "medium");
  assert.strictEqual(sanitizedInvalid.synthwaveHorizon.sunPulse, "on");
  assert.strictEqual(sanitizedInvalid.synthwaveHorizon.glowStrength, "medium");
  assert.strictEqual(sanitizedInvalid.synthwaveHorizon.customGlowStrength, 1); // clamped to min 1
});
test("settingsStore - wallpaperColors sanitization", () => {
  // Test invalid length
  const inputInvalidLen = {
    selectedTheme: "ambientWave",
    wallpaperColors: ["#ffffff", "#000000"]
  };
  const sanitized1 = sanitizeSettings(inputInvalidLen);
  assert.deepStrictEqual(sanitized1.wallpaperColors, undefined); // should be stripped or fallback, but not invalid array

  // Test invalid hex format
  const inputInvalidHex = {
    selectedTheme: "ambientWave",
    wallpaperColors: ["#ffffff", "#000000", "invalid"]
  };
  const sanitized2 = sanitizeSettings(inputInvalidHex);
  assert.deepStrictEqual(sanitized2.wallpaperColors, undefined);

  // Test valid hex format
  const inputValid = {
    selectedTheme: "ambientWave",
    wallpaperColors: ["#111111", "#222222", "#333333"]
  };
  const sanitized3 = sanitizeSettings(inputValid);
  assert.deepStrictEqual(sanitized3.wallpaperColors, ["#111111", "#222222", "#333333"]);
});

test("settingsStore - shortcuts normalize any casing of \"none\" to \"None\"", () => {
  const input = {
    selectedTheme: "ambientWave",
    shortcuts: {
      togglePause: "none",
      toggleHide: "NONE",
      cycleTheme: " NoNe "
    }
  };
  const sanitized = sanitizeSettings(input);
  assert.strictEqual(sanitized.shortcuts.togglePause, "None");
  assert.strictEqual(sanitized.shortcuts.toggleHide, "None");
  assert.strictEqual(sanitized.shortcuts.cycleTheme, "None");
});

test("settingsStore - shortcuts leave real accelerators and canonical None untouched", () => {
  const input = {
    selectedTheme: "ambientWave",
    shortcuts: {
      togglePause: "Ctrl+Alt+P",
      toggleHide: "None",
      cycleTheme: "Ctrl+Alt+T"
    }
  };
  const sanitized = sanitizeSettings(input);
  assert.strictEqual(sanitized.shortcuts.togglePause, "Ctrl+Alt+P");
  assert.strictEqual(sanitized.shortcuts.toggleHide, "None");
  assert.strictEqual(sanitized.shortcuts.cycleTheme, "Ctrl+Alt+T");
});


test("settings backup import profiles - validates names and sanitizes valid profiles", () => {
  const importedProfiles = JSON.parse(`{
    "Clean Profile": {
      "selectedTheme": "sideBars",
      "sideBars": {
        "customThickness": 100,
        "customGap": 0,
        "customSensitivity": -50
      }
    },
    "bad/profile:name": {
      "selectedTheme": "reactiveBorder"
    },
    "__proto__": {
      "selectedTheme": "auroraDrift"
    },
    "constructor": {
      "selectedTheme": "flowBorder"
    },
    "prototype": {
      "selectedTheme": "dotParticles"
    }
  }`);

  const safeProfiles = _sanitizeBackupProfiles(importedProfiles);

  assert.deepStrictEqual(Object.keys(safeProfiles), ["Clean Profile"]);
  assert.strictEqual(safeProfiles["Clean Profile"].selectedTheme, "sideBars");
  assert.strictEqual(safeProfiles["Clean Profile"].sideBars.customThickness, 20);
  assert.strictEqual(safeProfiles["Clean Profile"].sideBars.customGap, 2);
  assert.strictEqual(safeProfiles["Clean Profile"].sideBars.customSensitivity, 1);
  assert.strictEqual(Object.prototype.hasOwnProperty.call(safeProfiles, "bad/profile:name"), false);
  assert.strictEqual(Object.prototype.hasOwnProperty.call(safeProfiles, "__proto__"), false);
  assert.strictEqual(Object.prototype.hasOwnProperty.call(safeProfiles, "constructor"), false);
  assert.strictEqual(Object.prototype.hasOwnProperty.call(safeProfiles, "prototype"), false);
});

test("settingsStore - sanitizeProfiles rejects non-object input", () => {
  assert.deepStrictEqual(sanitizeProfiles(null), {});
  assert.deepStrictEqual(sanitizeProfiles(undefined), {});
  assert.deepStrictEqual(sanitizeProfiles([]), {});
  assert.deepStrictEqual(sanitizeProfiles("not an object"), {});
  assert.deepStrictEqual(sanitizeProfiles(42), {});
});

test("settingsStore - sanitizeProfiles drops invalid names and non-object values, sanitizes the rest", () => {
  const input = {
    "Clean Profile": {
      selectedTheme: "sideBars",
      sideBars: { customThickness: 100, customGap: 0, customSensitivity: -50 }
    },
    "bad/profile:name": { selectedTheme: "reactiveBorder" },
    "__proto__": { selectedTheme: "auroraDrift" },
    "constructor": { selectedTheme: "flowBorder" },
    "prototype": { selectedTheme: "dotParticles" },
    "": { selectedTheme: "ambientWave" },
    "Null Value": null,
    "Array Value": []
  };

  const safeProfiles = sanitizeProfiles(input);

  assert.deepStrictEqual(Object.keys(safeProfiles), ["Clean Profile"]);
  assert.strictEqual(safeProfiles["Clean Profile"].selectedTheme, "sideBars");
  assert.strictEqual(safeProfiles["Clean Profile"].sideBars.customThickness, 20);
  assert.strictEqual(safeProfiles["Clean Profile"].sideBars.customGap, 2);
  assert.strictEqual(safeProfiles["Clean Profile"].sideBars.customSensitivity, 1);
});

test("settingsStore - loadProfiles sanitizes profiles read from themeProfiles.json on disk", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "paraline-test-"));
  try {
    const store = createSettingsStore(tmpDir);

    const rawProfiles = {
      "Clean Profile": {
        selectedTheme: "sideBars",
        sideBars: { customThickness: 100, customGap: 0, customSensitivity: -50 }
      },
      "bad/profile:name": { selectedTheme: "reactiveBorder" },
      "__proto__": { selectedTheme: "auroraDrift" },
      "constructor": { selectedTheme: "flowBorder" },
      "prototype": { selectedTheme: "dotParticles" }
    };

    fs.mkdirSync(path.dirname(store.profilesPath), { recursive: true });
    fs.writeFileSync(store.profilesPath, JSON.stringify(rawProfiles, null, 2));

    const safeProfiles = store.loadProfiles();

    assert.deepStrictEqual(Object.keys(safeProfiles), ["Clean Profile"]);
    assert.strictEqual(safeProfiles["Clean Profile"].selectedTheme, "sideBars");
    assert.strictEqual(safeProfiles["Clean Profile"].sideBars.customThickness, 20);
    assert.strictEqual(safeProfiles["Clean Profile"].sideBars.customGap, 2);
    assert.strictEqual(safeProfiles["Clean Profile"].sideBars.customSensitivity, 1);
    assert.strictEqual(Object.prototype.hasOwnProperty.call(safeProfiles, "bad/profile:name"), false);
    assert.strictEqual(Object.prototype.hasOwnProperty.call(safeProfiles, "__proto__"), false);
    assert.strictEqual(Object.prototype.hasOwnProperty.call(safeProfiles, "constructor"), false);
    assert.strictEqual(Object.prototype.hasOwnProperty.call(safeProfiles, "prototype"), false);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("settingsStore - loadProfiles returns {} when file is missing or corrupted", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "paraline-test-"));
  try {
    const store = createSettingsStore(tmpDir);

    // No file on disk yet.
    assert.deepStrictEqual(store.loadProfiles(), {});

    // Corrupted JSON should also fall back to {}.
    fs.mkdirSync(path.dirname(store.profilesPath), { recursive: true });
    fs.writeFileSync(store.profilesPath, "{ this is not valid json");
    assert.deepStrictEqual(store.loadProfiles(), {});
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("settingsStore - flowBorder borderThickness defaults, presets, and fallback", () => {
  assert.strictEqual(DEFAULT_SETTINGS.flowBorder.borderThickness, "medium");
  assert.strictEqual(createDefaultSettings().flowBorder.borderThickness, "medium");
  assert.strictEqual(sanitizeSettings({}).flowBorder.borderThickness, "medium");

  // Saved settings from older versions have no borderThickness at all.
  const legacy = sanitizeSettings({
    selectedTheme: "flowBorder",
    flowBorder: { direction: "anticlockwise", speedMode: "calm", segmentLength: "long", glowStrength: "strong", colorStyle: "warm" }
  });
  assert.strictEqual(legacy.flowBorder.borderThickness, "medium");
  assert.strictEqual(legacy.flowBorder.direction, "anticlockwise");
  assert.strictEqual(legacy.flowBorder.speedMode, "calm");
  assert.strictEqual(legacy.flowBorder.segmentLength, "long");
  assert.strictEqual(legacy.flowBorder.glowStrength, "strong");
  assert.strictEqual(legacy.flowBorder.colorStyle, "warm");

  for (const preset of ["thin", "medium", "thick", "custom"]) {
    assert.strictEqual(sanitizeSettings({ flowBorder: { borderThickness: preset } }).flowBorder.borderThickness, preset);
  }

  for (const invalid of ["huge", "", null, 12, { value: "thin" }]) {
    assert.strictEqual(sanitizeSettings({ flowBorder: { borderThickness: invalid } }).flowBorder.borderThickness, "medium");
  }
});

test("settingsStore - flowBorder customThickness, customGap, and customGlowStrength clamping", () => {
  const flow = (input) => sanitizeSettings({ flowBorder: input }).flowBorder;

  assert.strictEqual(flow({}).customThickness, 4);
  assert.strictEqual(flow({ customThickness: 0 }).customThickness, 1);
  assert.strictEqual(flow({ customThickness: -5 }).customThickness, 1);
  assert.strictEqual(flow({ customThickness: 100 }).customThickness, 20);
  assert.strictEqual(flow({ customThickness: "12" }).customThickness, 12);
  assert.strictEqual(flow({ customThickness: "abc" }).customThickness, 4);
  assert.strictEqual(flow({ customThickness: 20 }).customThickness, 20);

  assert.strictEqual(flow({}).customGap, 7);
  assert.strictEqual(flow({ customGap: 0 }).customGap, 2);
  assert.strictEqual(flow({ customGap: 99 }).customGap, 30);

  assert.strictEqual(flow({}).customGlowStrength, 30);
  assert.strictEqual(flow({ glowStrength: "custom", customGlowStrength: 250 }).customGlowStrength, 100);
  assert.strictEqual(flow({ customGlow: "45" }).customGlowStrength, 45);
  assert.strictEqual(flow({ customGlowStrength: "abc" }).customGlowStrength, 30);
});

test("settingsStore - flowBorder legacy custom segment length migrates off customThickness", () => {
  const flow = (input) => sanitizeSettings({ flowBorder: input }).flowBorder;

  // Old: segment length = customThickness * 10 px. New: customGap * 2.5 px.
  const migrated = flow({ segmentLength: "custom", customThickness: 5 });
  assert.strictEqual(migrated.customGap, 20);
  assert.strictEqual(migrated.customThickness, 5);
  assert.strictEqual(migrated.borderThickness, "medium");

  // Out-of-range legacy values clamp to the gap range.
  assert.strictEqual(flow({ segmentLength: "custom", customThickness: 20 }).customGap, 30);

  // An explicit customGap always wins, and non-custom segment lengths are untouched.
  assert.strictEqual(flow({ segmentLength: "custom", customThickness: 5, customGap: 9 }).customGap, 9);
  assert.strictEqual(flow({ segmentLength: "medium", customThickness: 5 }).customGap, 7);

  // Re-sanitizing is stable.
  const once = flow({ segmentLength: "custom", customThickness: 3 });
  assert.deepStrictEqual(flow(once), once);
});

test("settingsStore - snowBubbleParticles keeps and clamps custom sliders", () => {
  const snow = (input) => sanitizeSettings({ snowBubbleParticles: input }).snowBubbleParticles;

  const defaults = snow({});
  assert.strictEqual(defaults.customThickness, 4);
  assert.strictEqual(defaults.customGap, 7);
  assert.strictEqual(defaults.customSensitivity, 30);
  assert.strictEqual(defaults.customSpeed, 30);
  assert.strictEqual(defaults.customGlowStrength, 30);
  assert.ok(!("customColors" in defaults), "no customColors means the default winter palette");

  const custom = snow({
    density: "custom",
    motionStyle: "custom",
    glowStrength: "custom",
    particleSize: "custom",
    customThickness: 12,
    customGap: 15,
    customSensitivity: 55,
    customSpeed: 70,
    customGlowStrength: 80,
    customColors: ["#112233", "#445566", "#778899"]
  });
  assert.strictEqual(custom.density, "custom");
  assert.strictEqual(custom.motionStyle, "custom");
  assert.strictEqual(custom.glowStrength, "custom");
  assert.strictEqual(custom.particleSize, "custom");
  assert.strictEqual(custom.customThickness, 12);
  assert.strictEqual(custom.customGap, 15);
  assert.strictEqual(custom.customSensitivity, 55);
  assert.strictEqual(custom.customSpeed, 70);
  assert.strictEqual(custom.customGlowStrength, 80);
  assert.deepStrictEqual(custom.customColors, ["#112233", "#445566", "#778899"]);

  const clamped = snow({ customThickness: 100, customGap: 0, customSensitivity: 500, customSpeed: -5, customGlowStrength: 250 });
  assert.strictEqual(clamped.customThickness, 20);
  assert.strictEqual(clamped.customGap, 2);
  assert.strictEqual(clamped.customSensitivity, 100);
  assert.strictEqual(clamped.customSpeed, 1);
  assert.strictEqual(clamped.customGlowStrength, 100);

  const parsed = snow({ customThickness: "0", customGap: "99", customSensitivity: "abc", customGlow: "45" });
  assert.strictEqual(parsed.customThickness, 1);
  assert.strictEqual(parsed.customGap, 30);
  assert.strictEqual(parsed.customSensitivity, 30);
  assert.strictEqual(parsed.customGlowStrength, 45);

  for (const customColors of [["invalid-hex", null, 123], ["#112233", "#445566"], "#112233", ["#112233", "#445566", "#7788"]]) {
    assert.ok(!("customColors" in snow({ customColors })), JSON.stringify(customColors));
  }

  // Invalid presets fall back.
  const invalid = snow({ fallArea: "sideways", density: "huge", motionStyle: "wild", glowStrength: "max", particleSize: "xl" });
  assert.strictEqual(invalid.fallArea, "middle");
  assert.strictEqual(invalid.density, "medium");
  assert.strictEqual(invalid.motionStyle, "balanced");
  assert.strictEqual(invalid.glowStrength, "medium");
  assert.strictEqual(invalid.particleSize, "medium");
});

test("settingsStore - edgeCrystals keeps and clamps customGlowStrength", () => {
  const crystals = (input) => sanitizeSettings({ edgeCrystals: input }).edgeCrystals;

  assert.strictEqual(crystals({}).customGlowStrength, 30);
  assert.strictEqual(crystals({ glowStrength: "custom", customGlowStrength: 75 }).customGlowStrength, 75);
  assert.strictEqual(crystals({ glowStrength: "custom", customGlowStrength: 75 }).glowStrength, "custom");
  assert.strictEqual(crystals({ customGlowStrength: 250 }).customGlowStrength, 100);
  assert.strictEqual(crystals({ customGlowStrength: -4 }).customGlowStrength, 1);
  assert.strictEqual(crystals({ customGlowStrength: "abc" }).customGlowStrength, 30);
  assert.strictEqual(crystals({ customGlow: "45" }).customGlowStrength, 45);
  assert.strictEqual(crystals({ customGlowStrength: 60, customGlow: 10 }).customGlowStrength, 60);

  // Legacy edgeFlutter settings still migrate and get the default.
  const legacy = sanitizeSettings({ selectedTheme: "edgeFlutter", edgeFlutter: { flutterStyle: "soft" } });
  assert.strictEqual(legacy.edgeCrystals.flutterStyle, "soft");
  assert.strictEqual(legacy.edgeCrystals.customGlowStrength, 30);
});

test("settingsStore - patronusMist defaults and theme registration", () => {
  const expected = {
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
  };
  assert.deepStrictEqual(createDefaultSettings().patronusMist, expected);
  assert.deepStrictEqual(createThemeDefaults().patronusMist, expected);
  assert.deepStrictEqual(sanitizeSettings({}).patronusMist, expected);

  // Defaults are copies: mutating one settings object never leaks into the next.
  const first = createDefaultSettings();
  first.patronusMist.edgeMode = "sides";
  first.patronusMist.customColors[0] = "#000000";
  assert.strictEqual(createDefaultSettings().patronusMist.edgeMode, "bottom");
  assert.strictEqual(createDefaultSettings().patronusMist.customColors[0], "#f8fbff");
  assert.strictEqual(DEFAULT_SETTINGS.patronusMist.customColors[0], "#f8fbff");

  // Accepted as the main theme and as a dual-theme secondary layer.
  assert.strictEqual(sanitizeSettings({ selectedTheme: "patronusMist" }).selectedTheme, "patronusMist");
  const dual = sanitizeSettings({
    selectedTheme: "ambientWave",
    dualTheme: { enabled: true, secondaryTheme: "patronusMist", opacity: 0.5 }
  });
  assert.strictEqual(dual.dualTheme.secondaryTheme, "patronusMist");
});

test("settingsStore - patronusMist validates enums and keeps every valid option", () => {
  const mist = (input) => sanitizeSettings({ patronusMist: input }).patronusMist;

  for (const colorStyle of ["silver", "iceBlue", "moonlight", "twilight", "custom"]) {
    assert.strictEqual(mist({ colorStyle }).colorStyle, colorStyle);
  }
  for (const edgeMode of ["bottom", "top", "both", "sides"]) {
    assert.strictEqual(mist({ edgeMode }).edgeMode, edgeMode);
  }
  for (const level of ["low", "medium", "high", "custom"]) {
    assert.strictEqual(mist({ density: level }).density, level);
    assert.strictEqual(mist({ sensitivity: level }).sensitivity, level);
  }
  for (const motionStyle of ["calm", "balanced", "energetic", "custom"]) {
    assert.strictEqual(mist({ motionStyle }).motionStyle, motionStyle);
  }
  for (const glowStrength of ["soft", "medium", "strong", "custom"]) {
    assert.strictEqual(mist({ glowStrength }).glowStrength, glowStrength);
  }

  const invalid = mist({
    colorStyle: "stag",
    edgeMode: "left",
    density: "max",
    sensitivity: 5,
    motionStyle: "fast",
    glowStrength: null
  });
  assert.strictEqual(invalid.colorStyle, "silver");
  assert.strictEqual(invalid.edgeMode, "bottom");
  assert.strictEqual(invalid.density, "medium");
  assert.strictEqual(invalid.sensitivity, "medium");
  assert.strictEqual(invalid.motionStyle, "balanced");
  assert.strictEqual(invalid.glowStrength, "medium");
  assert.deepStrictEqual(sanitizeSettings({ patronusMist: "broken" }).patronusMist, sanitizeSettings({}).patronusMist);
});

test("settingsStore - patronusMist clamps custom sliders and validates custom colors", () => {
  const mist = (input) => sanitizeSettings({ patronusMist: input }).patronusMist;

  // Density gap: 2-30.
  assert.strictEqual(mist({ density: "custom", customGap: 12 }).customGap, 12);
  assert.strictEqual(mist({ customGap: 1 }).customGap, 2);
  assert.strictEqual(mist({ customGap: 99 }).customGap, 30);
  assert.strictEqual(mist({ customGap: "15" }).customGap, 15);
  assert.strictEqual(mist({ customGap: "abc" }).customGap, 7);

  // Sensitivity: 1-100.
  assert.strictEqual(mist({ sensitivity: "custom", customSensitivity: 64 }).customSensitivity, 64);
  assert.strictEqual(mist({ customSensitivity: 0 }).customSensitivity, 1);
  assert.strictEqual(mist({ customSensitivity: 500 }).customSensitivity, 100);
  assert.strictEqual(mist({ customSensitivity: NaN }).customSensitivity, 30);

  // Movement speed: 1-100.
  assert.strictEqual(mist({ motionStyle: "custom", customSpeed: 75 }).customSpeed, 75);
  assert.strictEqual(mist({ customSpeed: -10 }).customSpeed, 1);
  assert.strictEqual(mist({ customSpeed: 1000 }).customSpeed, 100);
  assert.strictEqual(mist({ customSpeed: "40" }).customSpeed, 40);
  assert.strictEqual(mist({ customSpeed: null }).customSpeed, 30);

  // Glow strength: 1-100, with the legacy customGlow key as a fallback.
  assert.strictEqual(mist({ glowStrength: "custom", customGlowStrength: 80 }).customGlowStrength, 80);
  assert.strictEqual(mist({ customGlowStrength: 250 }).customGlowStrength, 100);
  assert.strictEqual(mist({ customGlowStrength: -4 }).customGlowStrength, 1);
  assert.strictEqual(mist({ customGlowStrength: "abc" }).customGlowStrength, 30);
  assert.strictEqual(mist({ customGlow: "45" }).customGlowStrength, 45);
  assert.strictEqual(mist({ customGlowStrength: 60, customGlow: 10 }).customGlowStrength, 60);

  // Custom colors: exactly three valid hex colors, otherwise the defaults.
  const defaults = ["#f8fbff", "#bae6fd", "#60a5fa"];
  assert.deepStrictEqual(
    mist({ colorStyle: "custom", customColors: ["#ffffff", "#a5f3fc", "#1e40af"] }).customColors,
    ["#ffffff", "#a5f3fc", "#1e40af"]
  );
  assert.deepStrictEqual(mist({ customColors: ["#ffffff", "#a5f3fc"] }).customColors, defaults);
  assert.deepStrictEqual(mist({ customColors: ["#ffffff", "expecto", "#1e40af"] }).customColors, defaults);
  assert.deepStrictEqual(mist({ customColors: "#ffffff" }).customColors, defaults);
});

test("settingsStore - bloodlines defaults and theme registration", () => {
  const expected = {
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
  };
  assert.deepStrictEqual(createDefaultSettings().bloodlines, expected);
  assert.deepStrictEqual(createThemeDefaults().bloodlines, expected);
  assert.deepStrictEqual(sanitizeSettings({}).bloodlines, expected);

  // Defaults are copies: mutating one settings object never leaks into the next.
  const first = createDefaultSettings();
  first.bloodlines.edgeMode = "perimeter";
  first.bloodlines.customColors[0] = "#000000";
  assert.strictEqual(createDefaultSettings().bloodlines.edgeMode, "bottom");
  assert.strictEqual(createDefaultSettings().bloodlines.customColors[0], "#580c17");
  assert.strictEqual(DEFAULT_SETTINGS.bloodlines.customColors[0], "#580c17");

  // Accepted as the main theme, a dual-theme secondary layer, and a day/night theme.
  assert.strictEqual(sanitizeSettings({ selectedTheme: "bloodlines" }).selectedTheme, "bloodlines");
  const dual = sanitizeSettings({
    selectedTheme: "ambientWave",
    dualTheme: { enabled: true, secondaryTheme: "bloodlines", opacity: 0.5 }
  });
  assert.strictEqual(dual.dualTheme.secondaryTheme, "bloodlines");
  const dualSelf = sanitizeSettings({
    selectedTheme: "bloodlines",
    dualTheme: { enabled: true, secondaryTheme: "patronusMist", opacity: 0.4 }
  });
  assert.strictEqual(dualSelf.selectedTheme, "bloodlines");
  assert.strictEqual(dualSelf.dualTheme.secondaryTheme, "patronusMist");
  const automation = sanitizeSettings({ themeAutomation: { enabled: true, dayTheme: "bloodlines", nightTheme: "bloodlines" } }).themeAutomation;
  assert.strictEqual(automation.dayTheme, "bloodlines");
  assert.strictEqual(automation.nightTheme, "bloodlines");
});

test("settingsStore - bloodlines validates enums and keeps every valid option", () => {
  const blood = (input) => sanitizeSettings({ bloodlines: input }).bloodlines;

  for (const colorStyle of ["bloodline", "winterBlood", "wildfire", "obsidianGold", "custom"]) {
    assert.strictEqual(blood({ colorStyle }).colorStyle, colorStyle);
  }
  for (const edgeMode of ["bottom", "sides", "perimeter"]) {
    assert.strictEqual(blood({ edgeMode }).edgeMode, edgeMode);
  }
  for (const level of ["low", "medium", "high", "custom"]) {
    assert.strictEqual(blood({ density: level }).density, level);
    assert.strictEqual(blood({ sensitivity: level }).sensitivity, level);
  }
  for (const motionStyle of ["calm", "balanced", "energetic", "custom"]) {
    assert.strictEqual(blood({ motionStyle }).motionStyle, motionStyle);
  }
  for (const glowStrength of ["soft", "medium", "strong", "custom"]) {
    assert.strictEqual(blood({ glowStrength }).glowStrength, glowStrength);
  }

  const invalid = blood({
    colorStyle: "lannister",
    edgeMode: "top",
    density: "max",
    motionStyle: "fast",
    sensitivity: 5,
    glowStrength: null
  });
  assert.strictEqual(invalid.colorStyle, "bloodline");
  assert.strictEqual(invalid.edgeMode, "bottom");
  assert.strictEqual(invalid.density, "medium");
  assert.strictEqual(invalid.motionStyle, "balanced");
  assert.strictEqual(invalid.sensitivity, "medium");
  assert.strictEqual(invalid.glowStrength, "medium");
  assert.deepStrictEqual(sanitizeSettings({ bloodlines: "broken" }).bloodlines, sanitizeSettings({}).bloodlines);
});

test("settingsStore - bloodlines clamps custom sliders and validates custom colors", () => {
  const blood = (input) => sanitizeSettings({ bloodlines: input }).bloodlines;

  // Density gap: 2-30.
  assert.strictEqual(blood({ density: "custom", customGap: 12 }).customGap, 12);
  assert.strictEqual(blood({ customGap: 1 }).customGap, 2);
  assert.strictEqual(blood({ customGap: 99 }).customGap, 30);
  assert.strictEqual(blood({ customGap: "15" }).customGap, 15);
  assert.strictEqual(blood({ customGap: "abc" }).customGap, 7);

  // Sensitivity: 1-100.
  assert.strictEqual(blood({ sensitivity: "custom", customSensitivity: 64 }).customSensitivity, 64);
  assert.strictEqual(blood({ customSensitivity: 0 }).customSensitivity, 1);
  assert.strictEqual(blood({ customSensitivity: 500 }).customSensitivity, 100);
  assert.strictEqual(blood({ customSensitivity: NaN }).customSensitivity, 30);

  // Movement speed: 1-100.
  assert.strictEqual(blood({ motionStyle: "custom", customSpeed: 75 }).customSpeed, 75);
  assert.strictEqual(blood({ customSpeed: -10 }).customSpeed, 1);
  assert.strictEqual(blood({ customSpeed: 1000 }).customSpeed, 100);
  assert.strictEqual(blood({ customSpeed: "40" }).customSpeed, 40);
  assert.strictEqual(blood({ customSpeed: null }).customSpeed, 30);

  // Glow strength: 1-100, with the legacy customGlow key as a fallback.
  assert.strictEqual(blood({ glowStrength: "custom", customGlowStrength: 80 }).customGlowStrength, 80);
  assert.strictEqual(blood({ customGlowStrength: 250 }).customGlowStrength, 100);
  assert.strictEqual(blood({ customGlowStrength: -4 }).customGlowStrength, 1);
  assert.strictEqual(blood({ customGlowStrength: "abc" }).customGlowStrength, 30);
  assert.strictEqual(blood({ customGlow: "45" }).customGlowStrength, 45);
  assert.strictEqual(blood({ customGlowStrength: 60, customGlow: 10 }).customGlowStrength, 60);

  // Custom colors: exactly three valid hex colors, otherwise the defaults.
  const defaults = ["#580c17", "#be123c", "#f59e0b"];
  assert.deepStrictEqual(
    blood({ colorStyle: "custom", customColors: ["#1c1917", "#7f1d1d", "#fbbf24"] }).customColors,
    ["#1c1917", "#7f1d1d", "#fbbf24"]
  );
  assert.deepStrictEqual(blood({ customColors: ["#1c1917", "#7f1d1d"] }).customColors, defaults);
  assert.deepStrictEqual(blood({ customColors: ["#1c1917", "dracarys", "#fbbf24"] }).customColors, defaults);
  assert.deepStrictEqual(blood({ customColors: "#1c1917" }).customColors, defaults);
});

test("settingsStore - polaris defaults and theme registration", () => {
  const expected = {
    colorStyle: "polar",
    intensity: "medium",
    density: "medium",
    motionStyle: "balanced",
    frostParticles: "subtle",
    customColors: ["#1e3a8a", "#38bdf8", "#e0f2fe"],
    customGap: 7,
    customSensitivity: 30,
    customSpeed: 30
  };
  assert.deepStrictEqual(createDefaultSettings().polaris, expected);
  assert.deepStrictEqual(createThemeDefaults().polaris, expected);
  assert.deepStrictEqual(sanitizeSettings({}).polaris, expected);

  // Defaults are copies: mutating one settings object never leaks into the next.
  const first = createDefaultSettings();
  first.polaris.frostParticles = "rich";
  first.polaris.customColors[0] = "#000000";
  assert.strictEqual(createDefaultSettings().polaris.frostParticles, "subtle");
  assert.strictEqual(createDefaultSettings().polaris.customColors[0], "#1e3a8a");

  // Main theme, dual-theme layer (either side) and day/night automation.
  assert.strictEqual(sanitizeSettings({ selectedTheme: "polaris" }).selectedTheme, "polaris");
  const dual = sanitizeSettings({ selectedTheme: "ambientWave", dualTheme: { enabled: true, secondaryTheme: "polaris", opacity: 0.5 } });
  assert.strictEqual(dual.dualTheme.secondaryTheme, "polaris");
  const automation = sanitizeSettings({ themeAutomation: { enabled: true, dayTheme: "polaris", nightTheme: "polaris" } }).themeAutomation;
  assert.strictEqual(automation.dayTheme, "polaris");
  assert.strictEqual(automation.nightTheme, "polaris");
});

test("settingsStore - polaris validates enums and clamps its sliders", () => {
  const polaris = (input) => sanitizeSettings({ polaris: input }).polaris;

  for (const colorStyle of ["polar", "glacial", "twilight", "custom"]) {
    assert.strictEqual(polaris({ colorStyle }).colorStyle, colorStyle);
  }
  for (const level of ["low", "medium", "high", "custom"]) {
    assert.strictEqual(polaris({ intensity: level }).intensity, level);
    assert.strictEqual(polaris({ density: level }).density, level);
  }
  for (const motionStyle of ["calm", "balanced", "energetic", "custom"]) {
    assert.strictEqual(polaris({ motionStyle }).motionStyle, motionStyle);
  }
  for (const frostParticles of ["off", "subtle", "medium", "rich"]) {
    assert.strictEqual(polaris({ frostParticles }).frostParticles, frostParticles);
  }
  const invalid = polaris({ colorStyle: "aurora", intensity: 4, density: "max", motionStyle: "fast", frostParticles: "custom" });
  assert.deepStrictEqual(
    [invalid.colorStyle, invalid.intensity, invalid.density, invalid.motionStyle, invalid.frostParticles],
    ["polar", "medium", "medium", "balanced", "subtle"]
  );
  assert.deepStrictEqual(sanitizeSettings({ polaris: "broken" }).polaris, sanitizeSettings({}).polaris);

  // Ambient Intensity (customSensitivity) 1-100, Mist Density gap 2-30, Movement Speed 1-100.
  assert.strictEqual(polaris({ intensity: "custom", customSensitivity: 64 }).customSensitivity, 64);
  assert.strictEqual(polaris({ customSensitivity: 0 }).customSensitivity, 1);
  assert.strictEqual(polaris({ customSensitivity: 500 }).customSensitivity, 100);
  assert.strictEqual(polaris({ customSensitivity: "abc" }).customSensitivity, 30);
  assert.strictEqual(polaris({ density: "custom", customGap: 12 }).customGap, 12);
  assert.strictEqual(polaris({ customGap: 1 }).customGap, 2);
  assert.strictEqual(polaris({ customGap: 99 }).customGap, 30);
  assert.strictEqual(polaris({ customGap: "15" }).customGap, 15);
  assert.strictEqual(polaris({ motionStyle: "custom", customSpeed: 75 }).customSpeed, 75);
  assert.strictEqual(polaris({ customSpeed: -10 }).customSpeed, 1);
  assert.strictEqual(polaris({ customSpeed: 1000 }).customSpeed, 100);
  assert.strictEqual(polaris({ customSpeed: null }).customSpeed, 30);

  // Custom colors: exactly three valid hex colors, otherwise the defaults.
  const defaults = ["#1e3a8a", "#38bdf8", "#e0f2fe"];
  assert.deepStrictEqual(polaris({ customColors: ["#0f172a", "#7dd3fc", "#f8fafc"] }).customColors, ["#0f172a", "#7dd3fc", "#f8fafc"]);
  assert.deepStrictEqual(polaris({ customColors: ["#0f172a", "#7dd3fc"] }).customColors, defaults);
  assert.deepStrictEqual(polaris({ customColors: ["#0f172a", "frost", "#f8fafc"] }).customColors, defaults);
  assert.deepStrictEqual(polaris({ customColors: "#0f172a" }).customColors, defaults);
});

test("settingsStore - polaris and v3 themes are listed at the bottom in every theme picker", () => {
  const root = path.join(__dirname, "..");
  const read = (file) => fs.readFileSync(path.join(root, file), "utf8");

  // settings.html: theme, dual secondary (after "None"), day and night selects.
  const html = read("settings.html");
  for (const id of ["theme-selector", "secondary-theme-selector", "dayThemeSelect", "nightThemeSelect"]) {
    const select = new RegExp(`<select[^>]*id="${id}"[^>]*>([\\s\\S]*?)</select>`).exec(html);
    assert.ok(select, id);
    const values = [...select[1].matchAll(/<option value="([^"]+)"/g)].map((m) => m[1]).filter((v) => v !== "none");
    assert.deepStrictEqual(values.slice(-7), ["polaris", "frostbite", "eventHorizon", "liquidChrome", "bioluminescence", "patronusMist", "bloodlines"], `${id} ends with ${values.slice(-7)}`);
    assert.strictEqual(values.filter((v) => v === "polaris").length, 1);
  }

  // Tray menu, theme cycling, labels, the renderer context menu, settings schema, onboarding.
  const main = read("main.js");
  assert.match(main, /const themeOptions = \[[\s\S]*?\{ value: "polaris", label: "Polaris" \}/);
  assert.match(main, /const themes = \[[^\]]*"polaris",/);
  assert.match(main, /const THEME_LABELS = \{[\s\S]*?polaris: "Polaris"/);
  assert.match(read("renderer.js"), /const THEME_INFOS = \{[\s\S]*?polaris: \{\s*label: "Polaris"/);
  assert.match(read("settings.js"), /const THEMES_SCHEMA = \{[\s\S]*?polaris: \{/);
  assert.match(read("onboarding.js"), /const THEMES = \[[\s\S]*?\{\s*id: "polaris"/);
  assert.ok(fs.existsSync(path.join(root, "previews", "polaris-preview.svg")));
  assert.match(read("index.html"), /<script src="themes\/polaris\.js" defer><\/script>[\s\S]*rendererLoop\.js/);
});

test("settingsStore - frostbite defaults, registration and placement after Polaris", () => {
  const expected = {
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
  };
  assert.deepStrictEqual(createDefaultSettings().frostbite, expected);
  assert.deepStrictEqual(createThemeDefaults().frostbite, expected);
  assert.deepStrictEqual(sanitizeSettings({}).frostbite, expected);
  const first = createDefaultSettings();
  first.frostbite.customColors[0] = "#000000";
  assert.strictEqual(createDefaultSettings().frostbite.customColors[0], "#4f8fc6");

  assert.strictEqual(sanitizeSettings({ selectedTheme: "frostbite" }).selectedTheme, "frostbite");
  assert.strictEqual(sanitizeSettings({ dualTheme: { enabled: true, secondaryTheme: "frostbite", opacity: 0.5 } }).dualTheme.secondaryTheme, "frostbite");
  const automation = sanitizeSettings({ themeAutomation: { enabled: true, dayTheme: "frostbite", nightTheme: "frostbite" } }).themeAutomation;
  assert.deepStrictEqual([automation.dayTheme, automation.nightTheme], ["frostbite", "frostbite"]);

  // Second in every picker, right after the flagship Polaris.
  const root = path.join(__dirname, "..");
  const read = (file) => fs.readFileSync(path.join(root, file), "utf8");
  const html = read("settings.html");
  for (const id of ["theme-selector", "secondary-theme-selector", "dayThemeSelect", "nightThemeSelect"]) {
    const select = new RegExp(`<select[^>]*id="${id}"[^>]*>([\\s\\S]*?)</select>`).exec(html);
    const values = [...select[1].matchAll(/<option value="([^"]+)"/g)].map((m) => m[1]).filter((v) => v !== "none");
    assert.deepStrictEqual(values.slice(-7, -5), ["polaris", "frostbite"], id);
  }
  const main = read("main.js");
  assert.match(main, /const themes = \[[^\]]*"polaris", "frostbite", /);
  assert.match(main, /\{ value: "polaris", label: "Polaris" \},\s*\{ value: "frostbite", label: "Frostbite" \}/);
  assert.match(main, /frostbite: "Frostbite"/);
  assert.match(main, /selectedTheme === "frostbite"\) \{\s*return buildFrostbiteMenuItems\(\);/);
  assert.match(main, /radioGroup\("Maximum Inward Reach", "reach"/);
  assert.match(read("renderer.js"), /label: "Polaris",[\s\S]*?\n  \},\r?\n  frostbite: \{\s*label: "Frostbite"/);
  assert.match(read("renderer.js"), /key: "expansion",\s*label: "Expansion Intensity"/);
  assert.match(read("settings.js"), /frostbite: \{\s*colorStyle: \{ label: "Ice Tint"[\s\S]*?reach: \{ label: "Maximum Inward Reach"/);
  assert.match(read("onboarding.js"), /id: "polaris"[\s\S]*?\},\s*\{\s*id: "frostbite"/);
  assert.ok(fs.existsSync(path.join(root, "previews", "frostbite-preview.svg")));
  assert.match(read("index.html"), /themes\/polaris\.js" defer><\/script>\s*<script src="themes\/frostbite\.js" defer><\/script>[\s\S]*rendererLoop\.js/);
});

test("settingsStore - frostbite validates enums, sliders and custom colors", () => {
  const frost = (input) => sanitizeSettings({ frostbite: input }).frostbite;
  for (const colorStyle of ["glacier", "silver", "midnight", "custom"]) assert.strictEqual(frost({ colorStyle }).colorStyle, colorStyle);
  for (const level of ["low", "medium", "high", "custom"]) {
    assert.strictEqual(frost({ density: level }).density, level);
    assert.strictEqual(frost({ sensitivity: level }).sensitivity, level);
  }
  for (const expansion of ["subtle", "balanced", "bold"]) assert.strictEqual(frost({ expansion }).expansion, expansion);
  for (const reach of ["subtle", "medium", "deep"]) assert.strictEqual(frost({ reach }).reach, reach);
  for (const glowStrength of ["soft", "medium", "strong", "custom"]) assert.strictEqual(frost({ glowStrength }).glowStrength, glowStrength);
  const invalid = frost({ colorStyle: "neon", density: "max", expansion: "custom", reach: "full", glowStrength: 9, sensitivity: null });
  assert.deepStrictEqual(
    [invalid.colorStyle, invalid.density, invalid.expansion, invalid.reach, invalid.glowStrength, invalid.sensitivity],
    ["glacier", "medium", "balanced", "medium", "medium", "medium"]
  );
  assert.deepStrictEqual(sanitizeSettings({ frostbite: "broken" }).frostbite, sanitizeSettings({}).frostbite);
  assert.strictEqual("motionStyle" in frost({ motionStyle: "calm" }), false, "old Growth Speed setting is dropped");

  assert.strictEqual(frost({ customGap: 1 }).customGap, 2);
  assert.strictEqual(frost({ customGap: 99 }).customGap, 30);
  assert.strictEqual(frost({ customGap: "12" }).customGap, 12);
  assert.strictEqual(frost({ customSensitivity: 0 }).customSensitivity, 1);
  assert.strictEqual(frost({ customSensitivity: 500 }).customSensitivity, 100);
  assert.strictEqual(frost({ customGlowStrength: 250 }).customGlowStrength, 100);
  assert.strictEqual(frost({ customGlow: "45" }).customGlowStrength, 45);
  assert.strictEqual(frost({ customGlowStrength: 60, customGlow: 10 }).customGlowStrength, 60);

  const defaults = ["#4f8fc6", "#8fd0f5", "#eef9ff"];
  assert.deepStrictEqual(frost({ customColors: ["#000814", "#9ec9ff", "#ffffff"] }).customColors, ["#000814", "#9ec9ff", "#ffffff"]);
  assert.deepStrictEqual(frost({ customColors: ["#000814", "#9ec9ff"] }).customColors, defaults);
  assert.deepStrictEqual(frost({ customColors: ["#000814", "ice", "#ffffff"] }).customColors, defaults);
});
test("settingsStore - eventHorizon defaults, registration and placement after Frostbite", () => {
  const expected = {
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
  };
  assert.deepStrictEqual(createDefaultSettings().eventHorizon, expected);
  assert.deepStrictEqual(createThemeDefaults().eventHorizon, expected);
  assert.deepStrictEqual(sanitizeSettings({}).eventHorizon, expected);
  assert.ok(Object.isFrozen(DEFAULT_SETTINGS.eventHorizon) && Object.isFrozen(DEFAULT_SETTINGS.eventHorizon.customColors));
  const first = createDefaultSettings();
  first.eventHorizon.customColors[0] = "#000000";
  assert.strictEqual(createDefaultSettings().eventHorizon.customColors[0], "#fff7ed");
  assert.strictEqual(sanitizeSettings({ selectedTheme: "eventHorizon" }).selectedTheme, "eventHorizon");
  assert.strictEqual(sanitizeSettings({ dualTheme: { enabled: true, secondaryTheme: "eventHorizon", opacity: 0.5 } }).dualTheme.secondaryTheme, "eventHorizon");
  const automation = sanitizeSettings({ themeAutomation: { enabled: true, dayTheme: "eventHorizon", nightTheme: "eventHorizon" } }).themeAutomation;
  assert.deepStrictEqual([automation.dayTheme, automation.nightTheme], ["eventHorizon", "eventHorizon"]);

  // Third in every picker, after Polaris and Frostbite, and wired end to end.
  const root = path.join(__dirname, "..");
  const read = (file) => fs.readFileSync(path.join(root, file), "utf8");
  const html = read("settings.html");
  for (const id of ["theme-selector", "secondary-theme-selector", "dayThemeSelect", "nightThemeSelect"]) {
    const select = new RegExp(`<select[^>]*id="${id}"[^>]*>([\\s\\S]*?)</select>`).exec(html);
    const values = [...select[1].matchAll(/<option value="([^"]+)"/g)].map((m) => m[1]).filter((v) => v !== "none");
    assert.deepStrictEqual(values.slice(-7, -4), ["polaris", "frostbite", "eventHorizon"], id);
  }
  const main = read("main.js");
  assert.match(main, /const themes = \[[^\]]*"polaris", "frostbite", "eventHorizon", "liquidChrome"/);
  assert.match(main, /\{ value: "frostbite", label: "Frostbite" \},\s*\{ value: "eventHorizon", label: "Event Horizon" \}/);
  assert.match(main, /eventHorizon: "Event Horizon"/);
  assert.match(main, /selectedTheme === "eventHorizon"\) \{\s*return buildEventHorizonMenuItems\(\);/);
  assert.match(main, /function buildEventHorizonMenuItems\(\)[\s\S]*?radioGroup\("Horizon Scale", "horizonScale"/);
  const renderer = read("renderer.js");
  assert.match(renderer, /window\.ParalineEventHorizon \|\| \{\}/);
  assert.match(renderer, /themeId === "eventHorizon" && drawEventHorizon/);
  assert.match(renderer, /themeId === "eventHorizon" && getEventHorizonAudioMultiplier/);
  assert.match(renderer, /themeId === "eventHorizon"[^)]*\) \{\s*return FLOW_FRAME_INTERVAL;/);
  assert.match(renderer, /"polaris", "frostbite", "eventHorizon"[^\]]*\]\.includes\(themeId\)/);
  assert.match(renderer, /label: "Frostbite",[\s\S]*?\n  \},\r?\n  eventHorizon: \{\s*label: "Event Horizon"/);
  assert.match(renderer, /eventHorizon: \{\s*\.\.\.visualizerState\.eventHorizon,\s*\.\.\.\(nextSettings\?\.eventHorizon \|\| \{\}\)/);
  assert.match(read("settings.js"), /eventHorizon: \{\s*colorStyle: \{ label: "Color Style", options: \["gargantua", "singularity", "crimsonNova", "monolith", "custom"\] \},\s*edgeMode: \{ label: "Edge Mode", options: \["bottom", "top", "both"\] \},\s*horizonScale: \{ label: "Horizon Scale", options: \["subtle", "medium", "grand"\] \}/);
  assert.match(read("index.html"), /themes\/frostbite\.js" defer><\/script>\s*<script src="themes\/eventHorizon\.js" defer><\/script>[\s\S]*rendererLoop\.js/);
});

test("settingsStore - eventHorizon validates enums, sliders and custom colors", () => {
  const horizon = (input) => sanitizeSettings({ eventHorizon: input }).eventHorizon;
  for (const colorStyle of ["gargantua", "singularity", "crimsonNova", "monolith", "custom"]) assert.strictEqual(horizon({ colorStyle }).colorStyle, colorStyle);
  for (const edgeMode of ["bottom", "top", "both"]) assert.strictEqual(horizon({ edgeMode }).edgeMode, edgeMode);
  for (const horizonScale of ["subtle", "medium", "grand"]) assert.strictEqual(horizon({ horizonScale }).horizonScale, horizonScale);
  for (const sensitivity of ["low", "medium", "high", "custom"]) assert.strictEqual(horizon({ sensitivity }).sensitivity, sensitivity);
  for (const motionStyle of ["calm", "balanced", "energetic", "custom"]) assert.strictEqual(horizon({ motionStyle }).motionStyle, motionStyle);
  for (const glowStrength of ["soft", "medium", "strong", "custom"]) assert.strictEqual(horizon({ glowStrength }).glowStrength, glowStrength);
  const invalid = horizon({ colorStyle: "neon", edgeMode: "sides", horizonScale: "huge", sensitivity: 4, motionStyle: "warp", glowStrength: null });
  assert.deepStrictEqual(
    [invalid.colorStyle, invalid.edgeMode, invalid.horizonScale, invalid.sensitivity, invalid.motionStyle, invalid.glowStrength],
    ["gargantua", "bottom", "medium", "medium", "balanced", "medium"]
  );
  assert.deepStrictEqual(sanitizeSettings({ eventHorizon: "broken" }).eventHorizon, sanitizeSettings({}).eventHorizon);
  assert.strictEqual("density" in horizon({ density: "high" }), false, "no density setting");
  assert.strictEqual(horizon({ customSensitivity: 0 }).customSensitivity, 1);
  assert.strictEqual(horizon({ customSensitivity: 500 }).customSensitivity, 100);
  assert.strictEqual(horizon({ customSpeed: 0 }).customSpeed, 1);
  assert.strictEqual(horizon({ customSpeed: 250 }).customSpeed, 100);
  assert.strictEqual(horizon({ customGlowStrength: 250 }).customGlowStrength, 100);
  assert.strictEqual(horizon({ customGlow: "45" }).customGlowStrength, 45);
  const defaults = ["#fff7ed", "#f59e0b", "#ea580c"];
  assert.deepStrictEqual(horizon({ customColors: ["#ffffff", "#22d3ee", "#6366f1"] }).customColors, ["#ffffff", "#22d3ee", "#6366f1"]);
  assert.deepStrictEqual(horizon({ customColors: ["#ffffff", "#22d3ee"] }).customColors, defaults);
  assert.deepStrictEqual(horizon({ customColors: ["#ffffff", "plasma", "#6366f1"] }).customColors, defaults);
});


test("settingsStore - liquidChrome defaults, registration and wiring", () => {
  const expected = {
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
  };
  assert.deepStrictEqual(createDefaultSettings().liquidChrome, expected);
  assert.deepStrictEqual(createThemeDefaults().liquidChrome, expected);
  assert.deepStrictEqual(sanitizeSettings({}).liquidChrome, expected);
  assert.ok(Object.isFrozen(DEFAULT_SETTINGS.liquidChrome) && Object.isFrozen(DEFAULT_SETTINGS.liquidChrome.customColors));
  const first = createDefaultSettings();
  first.liquidChrome.customColors[0] = "#000000";
  assert.strictEqual(createDefaultSettings().liquidChrome.customColors[0], "#f8fafc");
  assert.strictEqual(sanitizeSettings({ selectedTheme: "liquidChrome" }).selectedTheme, "liquidChrome");
  assert.strictEqual(sanitizeSettings({ dualTheme: { enabled: true, secondaryTheme: "liquidChrome", opacity: 0.5 } }).dualTheme.secondaryTheme, "liquidChrome");
  const automation = sanitizeSettings({ themeAutomation: { enabled: true, dayTheme: "liquidChrome", nightTheme: "liquidChrome" } }).themeAutomation;
  assert.deepStrictEqual([automation.dayTheme, automation.nightTheme], ["liquidChrome", "liquidChrome"]);

  const root = path.join(__dirname, "..");
  const read = (file) => fs.readFileSync(path.join(root, file), "utf8");
  const html = read("settings.html");
  for (const id of ["theme-selector", "secondary-theme-selector", "dayThemeSelect", "nightThemeSelect"]) {
    const select = new RegExp(`<select[^>]*id="${id}"[^>]*>([\\s\\S]*?)</select>`).exec(html);
    const values = [...select[1].matchAll(/<option value="([^"]+)"/g)].map((m) => m[1]);
    assert.strictEqual(values.indexOf("liquidChrome"), values.indexOf("eventHorizon") + 1, id);
  }
  const main = read("main.js");
  assert.match(main, /const themes = \[[^\]]*"eventHorizon", "liquidChrome"/);
  assert.match(main, /\{ value: "eventHorizon", label: "Event Horizon" \},\s*\{ value: "liquidChrome", label: "Liquid Chrome" \}/);
  assert.match(main, /liquidChrome: "Liquid Chrome"/);
  assert.match(main, /selectedTheme === "liquidChrome"\) \{\s*return buildLiquidChromeMenuItems\(\);/);
  assert.match(main, /function buildLiquidChromeMenuItems\(\)[\s\S]*?radioGroup\("Border Thickness", "borderThickness"[\s\S]*?radioGroup\("Body Opacity", "bodyOpacity"/);
  assert.match(read("renderer.js"), /key: "bodyOpacity",\s*label: "Body Opacity"/);
  assert.match(read("settings.html"), /id="container-customBodyOpacity"[\s\S]*?id="customBodyOpacity" min="1" max="100" value="30"/);
  assert.match(read("settings.js"), /bodyOpacity: \{ label: "Body Opacity", options: \["clear", "soft", "medium", "solid", "custom"\] \}/);
  assert.match(read("settings.js"), /customBodyOpacity/);
  const renderer = read("renderer.js");
  assert.match(renderer, /window\.ParalineLiquidChrome \|\| \{\}/);
  assert.match(renderer, /themeId === "liquidChrome" && drawLiquidChrome/);
  assert.match(renderer, /themeId === "liquidChrome" && getLiquidChromeAudioMultiplier/);
  assert.match(renderer, /themeId === "liquidChrome"[^)]*\) \{\s*return FLOW_FRAME_INTERVAL;/);
  assert.match(renderer, /"liquidChrome"[^\]]*\]\.includes\(themeId\)/);
  assert.match(renderer, /"liquidChrome"[^\]]*\]\.includes\(visualizerState\.selectedTheme\)/);
  assert.match(renderer, /liquidChrome: \{\s*label: "Liquid Chrome",\s*settingsHeader: "Liquid Chrome Settings"/);
  assert.match(renderer, /liquidChrome: \{\s*\.\.\.visualizerState\.liquidChrome,\s*\.\.\.\(nextSettings\?\.liquidChrome \|\| \{\}\)/);
  assert.match(read("settings.js"), /liquidChrome: \{\s*colorStyle: \{ label: "Color Style", options: \["iridescent", "mercury", "obsidianChrome", "roseTitanium", "custom"\] \},\s*edgeMode: \{ label: "Edge Mode", options: \["bottom", "top", "both", "sides"\] \},\s*borderThickness: \{ label: "Border Thickness", options: \["thin", "medium", "thick", "custom"\] \}/);
  assert.match(read("index.html"), /themes\/liquidChrome\.js" defer><\/script>[\s\S]*rendererLoop\.js/);
});

test("settingsStore - liquidChrome validates enums, sliders and custom colors", () => {
  const chrome = (input) => sanitizeSettings({ liquidChrome: input }).liquidChrome;
  for (const colorStyle of ["iridescent", "mercury", "obsidianChrome", "roseTitanium", "custom"]) assert.strictEqual(chrome({ colorStyle }).colorStyle, colorStyle);
  for (const edgeMode of ["bottom", "top", "both", "sides"]) assert.strictEqual(chrome({ edgeMode }).edgeMode, edgeMode);
  for (const borderThickness of ["thin", "medium", "thick", "custom"]) assert.strictEqual(chrome({ borderThickness }).borderThickness, borderThickness);
  for (const motionStyle of ["calm", "balanced", "energetic", "custom"]) assert.strictEqual(chrome({ motionStyle }).motionStyle, motionStyle);
  for (const sensitivity of ["low", "medium", "high", "custom"]) assert.strictEqual(chrome({ sensitivity }).sensitivity, sensitivity);
  for (const glowStrength of ["soft", "medium", "strong", "custom"]) assert.strictEqual(chrome({ glowStrength }).glowStrength, glowStrength);
  for (const bodyOpacity of ["clear", "soft", "medium", "solid", "custom"]) assert.strictEqual(chrome({ bodyOpacity }).bodyOpacity, bodyOpacity);
  const invalid = chrome({ colorStyle: "gold", edgeMode: "perimeter", borderThickness: "huge", motionStyle: 3, sensitivity: "max", glowStrength: null, bodyOpacity: "glass" });
  assert.deepStrictEqual(
    [invalid.colorStyle, invalid.edgeMode, invalid.borderThickness, invalid.motionStyle, invalid.sensitivity, invalid.glowStrength, invalid.bodyOpacity],
    ["iridescent", "bottom", "medium", "balanced", "medium", "medium", "soft"]
  );
  assert.strictEqual(chrome({ customBodyOpacity: 0 }).customBodyOpacity, 1);
  assert.strictEqual(chrome({ customBodyOpacity: 500 }).customBodyOpacity, 100);
  assert.strictEqual(chrome({ customBodyOpacity: "65" }).customBodyOpacity, 65);
  assert.strictEqual(chrome({ customBodyOpacity: "x" }).customBodyOpacity, 30);
  assert.deepStrictEqual(sanitizeSettings({ liquidChrome: "broken" }).liquidChrome, sanitizeSettings({}).liquidChrome);
  assert.strictEqual(chrome({ customThickness: 0 }).customThickness, 1);
  assert.strictEqual(chrome({ customThickness: 99 }).customThickness, 20);
  assert.strictEqual(chrome({ customThickness: "8" }).customThickness, 8);
  assert.strictEqual(chrome({ customSensitivity: 500 }).customSensitivity, 100);
  assert.strictEqual(chrome({ customSpeed: 0 }).customSpeed, 1);
  assert.strictEqual(chrome({ customGlowStrength: 250 }).customGlowStrength, 100);
  assert.strictEqual(chrome({ customGlow: "45" }).customGlowStrength, 45);
  const defaults = ["#f8fafc", "#67e8f9", "#c084fc"];
  assert.deepStrictEqual(chrome({ customColors: ["#ffffff", "#22d3ee", "#6366f1"] }).customColors, ["#ffffff", "#22d3ee", "#6366f1"]);
  assert.deepStrictEqual(chrome({ customColors: ["#ffffff", "#22d3ee"] }).customColors, defaults);
  assert.deepStrictEqual(chrome({ customColors: ["#ffffff", "mercury", "#6366f1"] }).customColors, defaults);
});

test("settingsStore - bioluminescence defaults, registration and wiring", () => {
  const expected = {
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
  };
  assert.deepStrictEqual(createDefaultSettings().bioluminescence, expected);
  assert.deepStrictEqual(createThemeDefaults().bioluminescence, expected);
  assert.deepStrictEqual(sanitizeSettings({}).bioluminescence, expected);
  assert.ok(Object.isFrozen(DEFAULT_SETTINGS.bioluminescence) && Object.isFrozen(DEFAULT_SETTINGS.bioluminescence.customColors));
  const first = createDefaultSettings();
  first.bioluminescence.customColors[0] = "#000000";
  assert.strictEqual(createDefaultSettings().bioluminescence.customColors[0], "#ecfeff");
  assert.strictEqual(sanitizeSettings({ selectedTheme: "bioluminescence" }).selectedTheme, "bioluminescence");
  assert.strictEqual(sanitizeSettings({ dualTheme: { enabled: true, secondaryTheme: "bioluminescence", opacity: 0.5 } }).dualTheme.secondaryTheme, "bioluminescence");
  const automation = sanitizeSettings({ themeAutomation: { enabled: true, dayTheme: "bioluminescence", nightTheme: "bioluminescence" } }).themeAutomation;
  assert.deepStrictEqual([automation.dayTheme, automation.nightTheme], ["bioluminescence", "bioluminescence"]);

  const root = path.join(__dirname, "..");
  const read = (file) => fs.readFileSync(path.join(root, file), "utf8");
  const html = read("settings.html");
  for (const id of ["theme-selector", "secondary-theme-selector", "dayThemeSelect", "nightThemeSelect"]) {
    const select = new RegExp(`<select[^>]*id="${id}"[^>]*>([\\s\\S]*?)</select>`).exec(html);
    const values = [...select[1].matchAll(/<option value="([^"]+)"/g)].map((m) => m[1]);
    assert.strictEqual(values.indexOf("bioluminescence"), values.indexOf("liquidChrome") + 1, id);
  }
  const main = read("main.js");
  assert.match(main, /const themes = \[[^\]]*"liquidChrome", "bioluminescence"/);
  assert.match(main, /\{ value: "liquidChrome", label: "Liquid Chrome" \},\s*\{ value: "bioluminescence", label: "Bioluminescence" \}/);
  assert.match(main, /bioluminescence: "Bioluminescence"/);
  assert.match(main, /selectedTheme === "bioluminescence"\) \{\s*return buildBioluminescenceMenuItems\(\);/);
  assert.match(main, /function buildBioluminescenceMenuItems\(\)[\s\S]*?radioGroup\("Veil Density", "density"/);
  const renderer = read("renderer.js");
  assert.match(renderer, /window\.ParalineBioluminescence \|\| \{\}/);
  assert.match(renderer, /themeId === "bioluminescence" && drawBioluminescence/);
  assert.match(renderer, /themeId === "bioluminescence" && getBioluminescenceAudioMultiplier/);
  assert.match(renderer, /themeId === "bioluminescence"[^)]*\) \{\s*return FLOW_FRAME_INTERVAL;/);
  assert.match(renderer, /"bioluminescence"[^\]]*\]\.includes\(themeId\)/);
  assert.match(renderer, /"bioluminescence"[^\]]*\]\.includes\(visualizerState\.selectedTheme\)/);
  assert.match(renderer, /bioluminescence: \{\s*label: "Bioluminescence",\s*settingsHeader: "Bioluminescence Settings"/);
  assert.match(renderer, /bioluminescence: \{\s*\.\.\.visualizerState\.bioluminescence,\s*\.\.\.\(nextSettings\?\.bioluminescence \|\| \{\}\)/);
  assert.match(read("settings.js"), /bioluminescence: \{\s*colorStyle: \{ label: "Color Style", options: \["abyssal", "seafoam", "coralViolet", "moonJelly", "custom"\] \},\s*edgeMode: \{ label: "Edge Mode", options: \["bottom", "top", "both", "sides"\] \},\s*density: \{ label: "Veil Density", options: \["low", "medium", "high", "custom"\] \}/);
  assert.match(read("index.html"), /themes\/bioluminescence\.js" defer><\/script>[\s\S]*rendererLoop\.js/);
});

test("settingsStore - bioluminescence validates enums, sliders and custom colors", () => {
  const bio = (input) => sanitizeSettings({ bioluminescence: input }).bioluminescence;
  for (const colorStyle of ["abyssal", "seafoam", "coralViolet", "moonJelly", "custom"]) assert.strictEqual(bio({ colorStyle }).colorStyle, colorStyle);
  for (const edgeMode of ["bottom", "top", "both", "sides"]) assert.strictEqual(bio({ edgeMode }).edgeMode, edgeMode);
  for (const level of ["low", "medium", "high", "custom"]) {
    assert.strictEqual(bio({ density: level }).density, level);
    assert.strictEqual(bio({ sensitivity: level }).sensitivity, level);
  }
  for (const motionStyle of ["calm", "balanced", "energetic", "custom"]) assert.strictEqual(bio({ motionStyle }).motionStyle, motionStyle);
  for (const glowStrength of ["soft", "medium", "strong", "custom"]) assert.strictEqual(bio({ glowStrength }).glowStrength, glowStrength);
  const invalid = bio({ colorStyle: "kraken", edgeMode: "perimeter", density: "max", motionStyle: 2, sensitivity: null, glowStrength: "blinding" });
  assert.deepStrictEqual(
    [invalid.colorStyle, invalid.edgeMode, invalid.density, invalid.motionStyle, invalid.sensitivity, invalid.glowStrength],
    ["abyssal", "bottom", "medium", "balanced", "medium", "medium"]
  );
  assert.deepStrictEqual(sanitizeSettings({ bioluminescence: "broken" }).bioluminescence, sanitizeSettings({}).bioluminescence);
  assert.strictEqual(bio({ customGap: 1 }).customGap, 2);
  assert.strictEqual(bio({ customGap: 99 }).customGap, 30);
  assert.strictEqual(bio({ customGap: "12" }).customGap, 12);
  assert.strictEqual(bio({ customSensitivity: 0 }).customSensitivity, 1);
  assert.strictEqual(bio({ customSpeed: 500 }).customSpeed, 100);
  assert.strictEqual(bio({ customGlowStrength: 250 }).customGlowStrength, 100);
  assert.strictEqual(bio({ customGlow: "45" }).customGlowStrength, 45);
  const defaults = ["#ecfeff", "#2dd4bf", "#4f46e5"];
  assert.deepStrictEqual(bio({ customColors: ["#ffffff", "#22d3ee", "#6366f1"] }).customColors, ["#ffffff", "#22d3ee", "#6366f1"]);
  assert.deepStrictEqual(bio({ customColors: ["#ffffff", "#22d3ee"] }).customColors, defaults);
  assert.deepStrictEqual(bio({ customColors: ["#ffffff", "plankton", "#6366f1"] }).customColors, defaults);
});

test("settingsStore - desktopLyrics exposes frozen defaults and sanitizes options safely", () => {
  const defaults = {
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
  };

  assert.deepStrictEqual(createDefaultSettings().desktopLyrics, defaults);
  assert.deepStrictEqual(sanitizeSettings({}).desktopLyrics, defaults);
  assert.ok(Object.isFrozen(DEFAULT_SETTINGS.desktopLyrics));
  assert.strictEqual(DEFAULT_SETTINGS.shortcuts.toggleLyrics, "Ctrl+Alt+L");

  const dl = (input) => sanitizeSettings({ desktopLyrics: input }).desktopLyrics;
  for (const style of [
    "kineticPop", "posterPunch", "depth3d", "frostedEditorial", "beatGlow",
    "liquidSweep", "minimalRail", "inkDrift"
  ]) {
    assert.strictEqual(dl({ style }).style, style);
  }
  for (const style of ["LiquidSweep", "minimal-rail", "inkdrift", "sweep"]) {
    assert.strictEqual(dl({ style }).style, "kineticPop");
  }
  const repoFile = (file) => fs.readFileSync(path.join(__dirname, "..", file), "utf8");
  for (const style of ["liquidSweep", "minimalRail", "inkDrift"]) {
    assert.match(repoFile("settings.html"), new RegExp(`<option value="${style}">`));
    assert.match(repoFile("lyrics.js"), new RegExp(`"${style}"`));
  }
  for (const position of ["center", "bottom", "top", "topLeft", "bottomLeft"]) {
    assert.strictEqual(dl({ position }).position, position);
  }
  for (const colorMode of ["matchTheme", "white", "warmGold", "cyan", "custom"]) {
    assert.strictEqual(dl({ colorMode }).colorMode, colorMode);
  }
  for (const displayMode of ["primary", "all"]) {
    assert.strictEqual(dl({ displayMode }).displayMode, displayMode);
  }

  for (const fontStyle of ["default", "serif", "condensed", "handwritten", "cursive", "cyber"]) {
    assert.strictEqual(dl({ fontStyle }).fontStyle, fontStyle);
  }
  for (const fontStyle of ["comicSans", "Serif", "", 3, null]) {
    assert.strictEqual(dl({ fontStyle }).fontStyle, "default");
  }

  const invalid = dl({
    enabled: "yes",
    style: "marquee3000",
    fontStyle: "comicSans",
    position: "floating",
    colorMode: "neon",
    customColor: "red",
    displayMode: "secondaryOnly",
    fontScale: 99,
    opacity: 0.05,
    audioReactive: 1,
    showTrackInfo: "true",
    timingOffsetMs: 12000,
    pauseHideSeconds: 999
  });
  assert.deepStrictEqual(invalid, {
    enabled: false,
    style: "kineticPop",
    fontStyle: "default",
    position: "center",
    colorMode: "matchTheme",
    customColor: "#ffffff",
    displayMode: "primary",
    fontScale: 1.8,
    opacity: 0.25,
    audioReactive: true,
    showTrackInfo: false,
    timingOffsetMs: 3000,
    pauseHideSeconds: 300
  });

  assert.strictEqual(dl({ fontScale: 0.1, opacity: 5, timingOffsetMs: -9999.4, pauseHideSeconds: -5, customColor: "#22d3ee" }).fontScale, 0.65);
  assert.strictEqual(dl({ fontScale: 0.1, opacity: 5, timingOffsetMs: -9999.4, pauseHideSeconds: -5, customColor: "#22d3ee" }).opacity, 1.0);
  assert.strictEqual(dl({ fontScale: 0.1, opacity: 5, timingOffsetMs: -9999.4, pauseHideSeconds: -5, customColor: "#22d3ee" }).timingOffsetMs, -3000);
  assert.strictEqual(dl({ pauseHideSeconds: -5 }).pauseHideSeconds, 0);
  assert.strictEqual(dl({ pauseHideSeconds: 30 }).pauseHideSeconds, 30);
  assert.strictEqual(dl({ customColor: "#22d3ee" }).customColor, "#22d3ee");
  assert.deepStrictEqual(sanitizeSettings({ desktopLyrics: "corrupted" }).desktopLyrics, defaults);

  assert.strictEqual(sanitizeSettings({ shortcuts: { toggleLyrics: " none " } }).shortcuts.toggleLyrics, "None");
  assert.strictEqual(
    sanitizeSettings({ shortcuts: { togglePause: "Ctrl+Alt+L", toggleLyrics: "Ctrl+Alt+L" } }).shortcuts.toggleLyrics,
    "None"
  );
});


test("desktop lyrics fonts - every font in fonts.css is bundled locally as WOFF2", () => {
  const fontsDir = path.join(__dirname, "..", "assets", "fonts");
  const css = fs.readFileSync(path.join(fontsDir, "fonts.css"), "utf8");
  const urls = [...css.matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)/g)].map((match) => match[1]);

  assert.strictEqual(urls.length, 8);
  for (const url of urls) {
    assert.match(url, /^\.\/[a-z0-9-]+\.woff2$/, `not a local font url: ${url}`);
    const bytes = fs.readFileSync(path.join(fontsDir, url));
    assert.strictEqual(bytes.subarray(0, 4).toString("latin1"), "wOF2", `bad WOFF2 header: ${url}`);
  }
});

test("settingsStore - createDefaultSettings clones nested arrays, accepts duplicate Copy names, and preserves partial non-legacy objects", () => {
  const d1 = createDefaultSettings();
  const d2 = createDefaultSettings();

  assert.ok(Array.isArray(d1.customColors) && d1.customColors.length === 3);
  d1.customColors[0] = "#123456";
  d1.sideBars.customColors[0] = "#abcdef";
  d1.sideBraids.customColors[0] = "#fedcba";
  d1.synthwaveHorizon.customColors[0] = "#111111";
  d1.auroraDrift.gradientStops[0].color = "#222222";

  assert.notStrictEqual(d2.customColors[0], "#123456");
  assert.notStrictEqual(d2.sideBars.customColors[0], "#abcdef");
  assert.notStrictEqual(d2.sideBraids.customColors[0], "#fedcba");
  assert.notStrictEqual(d2.synthwaveHorizon.customColors[0], "#111111");
  assert.notStrictEqual(d2.auroraDrift.gradientStops[0].color, "#222222");

  const dupProfiles = sanitizeProfiles({
    "Night Chill (Copy)": { selectedTheme: "polaris" },
    "bad/name": { selectedTheme: "ambientWave" }
  });
  assert.deepStrictEqual(Object.keys(dupProfiles), ["Night Chill (Copy)"]);

  const partial = sanitizeSettings({
    auroraDrift: { intensity: "vivid" },
    ambientWave: { sensitivity: "high" }
  });
  assert.strictEqual(partial.selectedTheme, "ambientWave");
  assert.strictEqual(partial.auroraDrift.intensity, "vivid");
  assert.strictEqual(partial.ambientWave.sensitivity, "high");
});

test("settingsStore - ambientWave opacity, customOpacity, and customGlowStrength defaults and clamping", () => {
  const defaults = createDefaultSettings();
  assert.strictEqual(defaults.ambientWave.opacity, "medium");
  assert.strictEqual(defaults.ambientWave.customOpacity, 60);
  assert.strictEqual(defaults.ambientWave.customGlowStrength, 30);

  const amb = (patch) => sanitizeSettings({ ambientWave: patch }).ambientWave;
  assert.strictEqual(amb({ opacity: "subtle" }).opacity, "subtle");
  assert.strictEqual(amb({ opacity: "high" }).opacity, "high");
  assert.strictEqual(amb({ opacity: "custom", customOpacity: 25 }).customOpacity, 25);
  assert.strictEqual(amb({ opacity: "invalid" }).opacity, "medium");
  assert.strictEqual(amb({ customOpacity: 250 }).customOpacity, 100);
  assert.strictEqual(amb({ customOpacity: -5 }).customOpacity, 1);
  assert.strictEqual(amb({ customOpacity: "abc" }).customOpacity, 60);

  assert.strictEqual(amb({ glowStrength: "custom", customGlowStrength: 15 }).customGlowStrength, 15);
  assert.strictEqual(amb({ glowStrength: "custom", customGlow: "45" }).customGlowStrength, 45);
  assert.strictEqual(amb({ customGlowStrength: 60, customGlow: 10 }).customGlowStrength, 60);
  assert.strictEqual(amb({ customGlowStrength: 250 }).customGlowStrength, 100);
  assert.strictEqual(amb({ customGlowStrength: "abc" }).customGlowStrength, 30);
});
