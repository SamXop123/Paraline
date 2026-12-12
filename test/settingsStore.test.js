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

test("settingsStore - polaris is listed first in every theme picker", () => {
  const root = path.join(__dirname, "..");
  const read = (file) => fs.readFileSync(path.join(root, file), "utf8");

  // settings.html: theme, dual secondary (after "None"), day and night selects.
  const html = read("settings.html");
  for (const id of ["theme-selector", "secondary-theme-selector", "dayThemeSelect", "nightThemeSelect"]) {
    const select = new RegExp(`<select[^>]*id="${id}"[^>]*>([\\s\\S]*?)</select>`).exec(html);
    assert.ok(select, id);
    const values = [...select[1].matchAll(/<option value="([^"]+)"/g)].map((m) => m[1]).filter((v) => v !== "none");
    assert.strictEqual(values[0], "polaris", `${id} starts with ${values[0]}`);
    assert.strictEqual(values.filter((v) => v === "polaris").length, 1);
  }

  // Tray menu, theme cycling, labels, the renderer context menu, settings schema, onboarding.
  const main = read("main.js");
  assert.match(main, /const themeOptions = \[\s*\{ value: "polaris", label: "Polaris" \}/);
  assert.match(main, /const themes = \["polaris",/);
  assert.match(main, /const THEME_LABELS = \{\s*polaris: "Polaris"/);
  assert.match(read("renderer.js"), /const THEME_INFOS = \{\s*polaris: \{\s*label: "Polaris"/);
  assert.match(read("settings.js"), /const THEMES_SCHEMA = \{\s*polaris: \{/);
  assert.match(read("onboarding.js"), /const THEMES = \[\s*\{\s*id: "polaris"/);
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
    assert.deepStrictEqual(values.slice(0, 2), ["polaris", "frostbite"], id);
  }
  const main = read("main.js");
  assert.match(main, /const themes = \["polaris", "frostbite", "ambientWave"/);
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
