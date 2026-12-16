const { contextBridge, ipcRenderer, webFrame } = require("electron");

// Reset zoom factor and disable zoom completely to prevent layout distortion in the visualizer and settings windows
try {
  webFrame.setZoomFactor(1.0);
  webFrame.setZoomLevel(0);
  webFrame.setVisualZoomLevelLimits(1, 1);
} catch (err) {
  console.warn("Failed to set webFrame zoom limits:", err);
}

// Block Ctrl/Cmd + zoom keyboard shortcuts (+, -, 0)
window.addEventListener("keydown", (e) => {
  const isCmdOrCtrl = e.ctrlKey || e.metaKey;
  if (isCmdOrCtrl) {
    const key = e.key;
    if (key === "=" || key === "-" || key === "+" || key === "0" || key === "_" || e.keyCode === 187 || e.keyCode === 189 || e.keyCode === 48) {
      e.preventDefault();
      e.stopPropagation();
    }
  }
}, { capture: true });

// Block Ctrl/Cmd + mouse wheel zoom
window.addEventListener("wheel", (e) => {
  if (e.ctrlKey || e.metaKey) {
    e.preventDefault();
  }
}, { passive: false });

contextBridge.exposeInMainWorld("audioBridge", {
  onLevel(listener) {
    const wrapped = (_event, payload) => listener(payload);
    ipcRenderer.on("audio-level", wrapped);

    return () => {
      ipcRenderer.removeListener("audio-level", wrapped);
    };
  },
  onStatus(listener) {
    const wrapped = (_event, payload) => listener(payload);
    ipcRenderer.on("audio-bridge-status", wrapped);

    return () => {
      ipcRenderer.removeListener("audio-bridge-status", wrapped);
    };
  },
  getStatus() {
    return ipcRenderer.invoke("audio-bridge-status");
  }
});

contextBridge.exposeInMainWorld("visualizerSettings", {
  onChange(listener) {
    const wrapped = (_event, payload) => listener(payload);
    ipcRenderer.on("visualizer-settings", wrapped);

    return () => {
      ipcRenderer.removeListener("visualizer-settings", wrapped);
    };
  },
  get() {
    return ipcRenderer.invoke("visualizer-settings:get");
  },
  update(patch) {
    return ipcRenderer.invoke("visualizer-settings:update", patch);
  },
  action(action, data) {
    ipcRenderer.send("visualizer-action", { action, data });
  },
  setIgnoreMouseEvents(ignore) {
    ipcRenderer.send("set-ignore-mouse-events", ignore);
  },
  onShowMenu(listener) {
    const wrapped = (_event, payload) => listener(payload);
    ipcRenderer.on("show-context-menu", wrapped);

    return () => {
      ipcRenderer.removeListener("show-context-menu", wrapped);
    };
  },
  onFocusModeOpacity(listener) {
    const wrapped = (_event, payload) => listener(payload);
    ipcRenderer.on("focus-mode-opacity", wrapped);

    return () => {
      ipcRenderer.removeListener("focus-mode-opacity", wrapped);
    };
  }
});

contextBridge.exposeInMainWorld("paralineOnboarding", {
  dismiss(dontShowAgain) {
    return ipcRenderer.invoke("onboarding:dismiss", { dontShowAgain: !!dontShowAgain });
  }
});

contextBridge.exposeInMainWorld("paralineApp", {
  togglePause: () => ipcRenderer.invoke("app:toggle-pause"),
  toggleHide: () => ipcRenderer.invoke("app:toggle-hide"),
  reloadVisualizer: () => ipcRenderer.invoke("app:reload-visualizer"),
  openExternal: (url) => ipcRenderer.invoke("app:open-external", url),
  suspendGlobalShortcuts: (suspend) => ipcRenderer.invoke("shortcuts:suspend", suspend),

  getThemeProfiles: () => ipcRenderer.invoke("theme-profiles:get"),

  saveThemeProfile: (profileName) =>
    ipcRenderer.invoke("theme-profiles:save", profileName),

  loadThemeProfile: (profileName) =>
    ipcRenderer.invoke("theme-profiles:load", profileName),

  deleteThemeProfile: (profileName) =>
    ipcRenderer.invoke("theme-profiles:delete", profileName),

  duplicateThemeProfile: (profileName) =>
    ipcRenderer.invoke("theme-profiles:duplicate", profileName),

  exportThemeProfile: (profileName) =>
    ipcRenderer.invoke("theme-profiles:export", profileName),

  importThemeProfile: () =>
    ipcRenderer.invoke("theme-profiles:import"),

  resetThemeSettings: () =>
    ipcRenderer.invoke("theme-profiles:reset"),

  resetActiveThemeSettings: () =>
    ipcRenderer.invoke("theme-profiles:reset-current"),

  exportAllSettings: () =>
    ipcRenderer.invoke("settings:export-all"),

  importAllSettings: () =>
    ipcRenderer.invoke("settings:import-all"),

  getDisplaysInfo: () =>
    ipcRenderer.invoke("displays:get-info"),

  onDisplaysChanged: (listener) => {
    const wrapped = (_event, payload) => listener(payload);
    ipcRenderer.on("displays:changed", wrapped);
    return () => {
      ipcRenderer.removeListener("displays:changed", wrapped);
    };
  },

  sendContactMessage: (payload) =>
    ipcRenderer.invoke("contact:submit", payload),

  onOpenContact: (listener) => {
    const wrapped = (_event, payload) => listener(payload);
    ipcRenderer.on("settings:open-contact", wrapped);
    return () => {
      ipcRenderer.removeListener("settings:open-contact", wrapped);
    };
  }
});

contextBridge.exposeInMainWorld("paralineLyrics", {
  getState: () => ipcRenderer.invoke("lyrics:get-state"),
  getStatus: () => ipcRenderer.invoke("lyrics:get-status"),
  onStateUpdate: (listener) => {
    const wrapped = (_event, payload) => listener(payload);
    ipcRenderer.on("lyrics:state", wrapped);
    return () => {
      ipcRenderer.removeListener("lyrics:state", wrapped);
    };
  },
  onSyncUpdate: (listener) => {
    const wrapped = (_event, payload) => listener(payload);
    ipcRenderer.on("lyrics:sync", wrapped);
    return () => {
      ipcRenderer.removeListener("lyrics:sync", wrapped);
    };
  },
  onStatusUpdate: (listener) => {
    const wrapped = (_event, payload) => listener(payload);
    ipcRenderer.on("lyrics:status", wrapped);
    return () => {
      ipcRenderer.removeListener("lyrics:status", wrapped);
    };
  },
  onAudioLevel: (listener) => {
    const wrapped = (_event, payload) => listener(payload);
    ipcRenderer.on("audio-level", wrapped);
    return () => {
      ipcRenderer.removeListener("audio-level", wrapped);
    };
  }
});
