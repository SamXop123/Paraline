/**
 * multiMonitorHelper.js
 * 
 * Provides pure, testable geometry and multi-monitor context calculations:
 * 1. filterDisplays: Selects which displays should run overlay windows based on targetMode.
 * 2. computeDisplayContexts: Calculates desk symmetry mirroring, seam suppression,
 *    and theme assignment per display.
 */

/**
 * Filters the active displays according to the multi-monitor target mode configuration.
 *
 * @param {Array<Object>} displays - Array of Electron display objects.
 * @param {Object|null} primaryDisplay - Primary Electron display object.
 * @param {Object} multiMonitorConfig - Sanitized multiMonitor configuration object.
 * @returns {Array<Object>} Filtered list of displays to host visualizer overlay windows.
 */
function filterDisplays(displays = [], primaryDisplay = null, multiMonitorConfig = {}) {
  if (!Array.isArray(displays) || displays.length === 0) {
    return [];
  }

  // Single display setup always uses the only display available
  if (displays.length === 1) {
    return displays;
  }

  const primaryId = primaryDisplay ? primaryDisplay.id : (displays[0] ? displays[0].id : null);
  const targetMode = multiMonitorConfig.targetMode || "all";

  switch (targetMode) {
    case "primary": {
      const primary = displays.find((d) => d.id === primaryId);
      return primary ? [primary] : [displays[0]];
    }

    case "secondary": {
      const secondaries = displays.filter((d) => d.id !== primaryId);
      // Fallback to primary if no secondary monitors exist
      if (secondaries.length > 0) {
        return secondaries;
      }
      const primary = displays.find((d) => d.id === primaryId);
      return primary ? [primary] : [displays[0]];
    }

    case "custom": {
      const customIds = new Set(
        Array.isArray(multiMonitorConfig.customDisplayIds)
          ? multiMonitorConfig.customDisplayIds.map((id) => String(id))
          : []
      );

      const matched = displays.filter((d) => customIds.has(String(d.id)));
      // Safe fallback: never leave the user with zero visualizer overlays
      if (matched.length > 0) {
        return matched;
      }
      const primary = displays.find((d) => d.id === primaryId);
      return primary ? [primary] : [displays[0]];
    }

    case "all":
    default:
      return displays;
  }
}

/**
 * Computes the multi-monitor visualizer context for each display.
 *
 * @param {Array<Object>} activeDisplays - Displays currently hosting overlays.
 * @param {Object|null} primaryDisplay - The system primary display.
 * @param {Object} multiMonitorConfig - Sanitized multiMonitor settings.
 * @param {string} mainTheme - Active selected visualizer theme.
 * @param {string} secondaryTheme - Secondary theme configured in dualTheme.
 * @returns {Map<string|number, Object>} Map of displayId -> { isMirrored, suppressedEdges, assignedTheme }
 */
function computeDisplayContexts(
  activeDisplays = [],
  primaryDisplay = null,
  multiMonitorConfig = {},
  mainTheme = "ambientWave",
  secondaryTheme = "none"
) {
  const contexts = new Map();

  if (!Array.isArray(activeDisplays) || activeDisplays.length === 0) {
    return contexts;
  }

  const primaryId = primaryDisplay ? primaryDisplay.id : (activeDisplays[0] ? activeDisplays[0].id : null);
  const isMulti = activeDisplays.length > 1;

  // Initialize default context for each display
  for (const display of activeDisplays) {
    contexts.set(display.id, {
      isMirrored: false,
      suppressedEdges: {
        left: false,
        right: false,
        top: false,
        bottom: false
      },
      assignedTheme: null,
      panoramic: null
    });
  }

  // 1. Desk Symmetry (Mirrored Flow Direction)
  if (multiMonitorConfig.mirrorMode && isMulti) {
    let minX = Infinity;
    let maxX = -Infinity;

    for (const d of activeDisplays) {
      if (d.bounds) {
        if (d.bounds.x < minX) minX = d.bounds.x;
        const rightX = d.bounds.x + d.bounds.width;
        if (rightX > maxX) maxX = rightX;
      }
    }

    const deskCenterX = (minX + maxX) / 2;

    for (const d of activeDisplays) {
      if (d.bounds) {
        const displayCenterX = d.bounds.x + d.bounds.width / 2;
        // Displays positioned strictly on the right half of the desk are mirrored
        if (displayCenterX > deskCenterX + 1) {
          const ctx = contexts.get(d.id);
          if (ctx) {
            ctx.isMirrored = true;
          }
        }
      }
    }
  }

  // 2. Seamless Panoramic Span (Adjoining Edge Suppression)
  if (multiMonitorConfig.seamSuppression && isMulti) {
    const ADJACENCY_TOLERANCE_PX = 25;

    for (let i = 0; i < activeDisplays.length; i++) {
      for (let j = 0; j < activeDisplays.length; j++) {
        if (i === j) continue;

        const a = activeDisplays[i];
        const b = activeDisplays[j];
        if (!a.bounds || !b.bounds) continue;

        const ctxA = contexts.get(a.id);
        const ctxB = contexts.get(b.id);
        if (!ctxA || !ctxB) continue;

        // Check horizontal touch: A's right edge touches B's left edge
        const xDistance = Math.abs((a.bounds.x + a.bounds.width) - b.bounds.x);
        if (xDistance <= ADJACENCY_TOLERANCE_PX) {
          const overlapY = Math.max(
            0,
            Math.min(a.bounds.y + a.bounds.height, b.bounds.y + b.bounds.height) -
              Math.max(a.bounds.y, b.bounds.y)
          );
          const minHeight = Math.min(a.bounds.height, b.bounds.height);

          // Overlap check: at least 50px or 20% of the shorter display's height
          if (overlapY >= 50 || overlapY >= minHeight * 0.2) {
            ctxA.suppressedEdges.right = true;
            ctxB.suppressedEdges.left = true;
          }
        }

        // Check vertical touch: A's bottom edge touches B's top edge
        const yDistance = Math.abs((a.bounds.y + a.bounds.height) - b.bounds.y);
        if (yDistance <= ADJACENCY_TOLERANCE_PX) {
          const overlapX = Math.max(
            0,
            Math.min(a.bounds.x + a.bounds.width, b.bounds.x + b.bounds.width) -
              Math.max(a.bounds.x, b.bounds.x)
          );
          const minWidth = Math.min(a.bounds.width, b.bounds.width);

          // Overlap check: at least 50px or 20% of the shorter display's width
          if (overlapX >= 50 || overlapX >= minWidth * 0.2) {
            ctxA.suppressedEdges.bottom = true;
            ctxB.suppressedEdges.top = true;
          }
        }
      }
    }

    // Compute panoramic perimeter and edge mapping across horizontally adjoined displays
    computePanoramicHorizontalEdges(activeDisplays, contexts);
    // If not horizontally adjoined, check vertically stacked displays
    computePanoramicVerticalEdges(activeDisplays, contexts);
  }

  // 3. Display Split Theme (Theme per screen)
  if (multiMonitorConfig.splitTheme && isMulti) {
    const effectiveSecondaryTheme = (secondaryTheme && secondaryTheme !== "none")
      ? secondaryTheme
      : mainTheme;

    for (const d of activeDisplays) {
      const ctx = contexts.get(d.id);
      if (ctx) {
        if (d.id === primaryId) {
          ctx.assignedTheme = mainTheme;
        } else {
          ctx.assignedTheme = effectiveSecondaryTheme;
        }
      }
    }
  }

  return contexts;
}

/**
 * Computes panoramic geometry and continuous edge offsets across horizontally adjoined displays.
 *
 * @param {Array<Object>} activeDisplays - Active display array.
 * @param {Map} contexts - Contexts map to mutate.
 */
function computePanoramicHorizontalEdges(activeDisplays = [], contexts) {
  const displaysWithBounds = activeDisplays
    .filter((d) => d && d.bounds && typeof d.bounds.x === "number" && typeof d.bounds.width === "number")
    .sort((a, b) => a.bounds.x - b.bounds.x);

  if (displaysWithBounds.length < 2) {
    return;
  }

  const ADJACENCY_TOLERANCE_PX = 25;
  for (let i = 0; i < displaysWithBounds.length - 1; i++) {
    const a = displaysWithBounds[i];
    const b = displaysWithBounds[i + 1];
    const xDist = Math.abs((a.bounds.x + a.bounds.width) - b.bounds.x);
    if (xDist > ADJACENCY_TOLERANCE_PX) {
      return;
    }
  }

  const sumWidth = displaysWithBounds.reduce((sum, d) => sum + d.bounds.width, 0);
  const firstHeight = displaysWithBounds[0].bounds.height || 1080;
  const lastHeight = displaysWithBounds[displaysWithBounds.length - 1].bounds.height || 1080;
  const perimeter = 2 * sumWidth + firstHeight + lastHeight;

  let currentTop = 0;
  for (let i = 0; i < displaysWithBounds.length; i++) {
    const d = displaysWithBounds[i];
    const isFirst = i === 0;
    const isLast = i === displaysWithBounds.length - 1;

    const topStart = currentTop;
    currentTop += d.bounds.width;

    const rightStart = sumWidth;

    let bottomOffsetFromRight = 0;
    for (let k = displaysWithBounds.length - 1; k > i; k--) {
      bottomOffsetFromRight += displaysWithBounds[k].bounds.width;
    }
    const bottomStart = sumWidth + lastHeight + bottomOffsetFromRight;

    const leftStart = 2 * sumWidth + lastHeight;

    const ctx = contexts.get(d.id);
    if (ctx) {
      ctx.panoramic = {
        enabled: true,
        xOffset: topStart,
        spanWidth: sumWidth,
        perimeter,
        edges: {
          top: { startDistance: topStart },
          right: isLast ? { startDistance: rightStart } : null,
          bottom: { startDistance: bottomStart },
          left: isFirst ? { startDistance: leftStart } : null
        }
      };
    }
  }
}

/**
 * Computes panoramic geometry and continuous edge offsets across vertically stacked displays.
 *
 * @param {Array<Object>} activeDisplays - Active display array.
 * @param {Map} contexts - Contexts map to mutate.
 */
function computePanoramicVerticalEdges(activeDisplays = [], contexts) {
  const displaysWithBounds = activeDisplays
    .filter((d) => d && d.bounds && typeof d.bounds.y === "number" && typeof d.bounds.height === "number")
    .sort((a, b) => a.bounds.y - b.bounds.y);

  if (displaysWithBounds.length < 2) {
    return;
  }

  // If any display already received a horizontal panoramic context, skip
  for (const d of displaysWithBounds) {
    const ctx = contexts.get(d.id);
    if (ctx && ctx.panoramic) return;
  }

  const ADJACENCY_TOLERANCE_PX = 25;
  for (let i = 0; i < displaysWithBounds.length - 1; i++) {
    const a = displaysWithBounds[i];
    const b = displaysWithBounds[i + 1];
    const yDist = Math.abs((a.bounds.y + a.bounds.height) - b.bounds.y);
    if (yDist > ADJACENCY_TOLERANCE_PX) {
      return;
    }
  }

  const sumHeight = displaysWithBounds.reduce((sum, d) => sum + d.bounds.height, 0);
  const firstWidth = displaysWithBounds[0].bounds.width || 1920;
  const lastWidth = displaysWithBounds[displaysWithBounds.length - 1].bounds.width || 1920;
  const perimeter = firstWidth + lastWidth + 2 * sumHeight;

  let currentRight = firstWidth;
  let currentYOffset = 0;
  for (let i = 0; i < displaysWithBounds.length; i++) {
    const d = displaysWithBounds[i];
    const isFirst = i === 0;
    const isLast = i === displaysWithBounds.length - 1;
    const yOffset = currentYOffset;
    currentYOffset += d.bounds.height;

    const topStart = 0;
    const rightStart = currentRight;
    currentRight += d.bounds.height;
    const bottomStart = firstWidth + sumHeight;

    let leftOffsetFromBottom = 0;
    for (let k = displaysWithBounds.length - 1; k > i; k--) {
      leftOffsetFromBottom += displaysWithBounds[k].bounds.height;
    }
    const leftStart = firstWidth + sumHeight + lastWidth + leftOffsetFromBottom;

    const ctx = contexts.get(d.id);
    if (ctx) {
      ctx.panoramic = {
        enabled: true,
        orientation: "vertical",
        xOffset: 0,
        yOffset,
        spanHeight: sumHeight,
        perimeter,
        edges: {
          top: isFirst ? { startDistance: topStart } : null,
          right: { startDistance: rightStart },
          bottom: isLast ? { startDistance: bottomStart } : null,
          left: { startDistance: leftStart }
        }
      };
    }
  }
}

const STANDARD_RESOLUTIONS = Object.freeze([
  [1280, 720],
  [1280, 800],
  [1366, 768],
  [1440, 900],
  [1600, 900],
  [1680, 1050],
  [1920, 1080],
  [1920, 1200],
  [2160, 1440],
  [2256, 1504],
  [2560, 1440],
  [2560, 1600],
  [2880, 1800],
  [3000, 2000],
  [3200, 1800],
  [3440, 1440],
  [3840, 2160],
  [3840, 2400],
  [5120, 1440],
  [5120, 2880]
]);

/**
 * Snaps raw computed physical pixels to common display resolutions if within ±3 pixels,
 * resolving fractional rounding differences from DPI scaling (e.g. 1920 / 1.4 -> 1372 -> 1921).
 */
function snapToStandardResolution(width, height) {
  for (const [stdW, stdH] of STANDARD_RESOLUTIONS) {
    if (Math.abs(width - stdW) <= 3 && Math.abs(height - stdH) <= 3) {
      return [stdW, stdH];
    }
  }
  return [width, height];
}

/**
 * Formats a clean, user-facing label for a display, showing true physical resolution
 * (accounting for Windows/OS DPI scaling) and refresh rate when available.
 *
 * @param {Object} d - Electron display object
 * @param {number} [index=0] - 0-based display index
 * @returns {string} Formatted label (e.g. "Display 1 (1920×1080 @ 144Hz)")
 */
function formatDisplayLabel(d, index = 0) {
  if (!d) return `Display ${index + 1}`;

  const scale = typeof d.scaleFactor === "number" && d.scaleFactor > 0 ? d.scaleFactor : 1;
  const rawW = Math.round((d.bounds?.width || 0) * scale);
  const rawH = Math.round((d.bounds?.height || 0) * scale);
  const [physicalWidth, physicalHeight] = snapToStandardResolution(rawW, rawH);

  const resStr = physicalWidth > 0 && physicalHeight > 0 ? `${physicalWidth}×${physicalHeight}` : "";
  const freqStr = d.displayFrequency && d.displayFrequency > 0 ? ` @ ${d.displayFrequency}Hz` : "";

  let baseName = d.label && typeof d.label === "string" && d.label.trim().length > 0
    ? d.label.trim()
    : `Display ${index + 1}`;

  // If baseName already includes the resolution (some drivers include "1920x1080" in the model name)
  if (resStr && (baseName.includes(resStr) || baseName.includes(`${physicalWidth}x${physicalHeight}`) || baseName.includes(`${physicalWidth}X${physicalHeight}`))) {
    return freqStr && !baseName.includes("Hz") ? `${baseName}${freqStr}` : baseName;
  }

  const specParts = [resStr, freqStr.trim()].filter(Boolean);
  if (specParts.length === 0) {
    return baseName;
  }

  return `${baseName} (${resStr}${freqStr})`;
}

module.exports = {
  filterDisplays,
  computeDisplayContexts,
  computePanoramicHorizontalEdges,
  computePanoramicVerticalEdges,
  snapToStandardResolution,
  formatDisplayLabel
};
