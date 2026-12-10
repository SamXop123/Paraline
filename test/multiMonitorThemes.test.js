const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");

function createMockContext() {
  const drawn = [];
  return {
    drawn,
    save() {},
    restore() {},
    beginPath() {},
    closePath() {},
    moveTo(x, y) { drawn.push(["moveTo", x, y]); },
    lineTo(x, y) { drawn.push(["lineTo", x, y]); },
    arc(x, y, r) { drawn.push(["arc", x, y, r]); },
    rect(x, y, w, h) { drawn.push(["rect", x, y, w, h]); },
    roundRect(x, y, w, h) { drawn.push(["roundRect", x, y, w, h]); },
    fill() {},
    stroke() {},
    createLinearGradient() { return { addColorStop() {} }; },
    createRadialGradient() { return { addColorStop() {} }; },
    setTransform() {}
  };
}

function loadTheme(fileName) {
  if (!global.window) {
    global.window = {};
  }
  const code = fs.readFileSync(path.join(__dirname, "..", "themes", fileName), "utf8");
  eval(code);
}

// Load shared primitives first
loadTheme("shared.js");

test("multiMonitorThemes - sideBars multi-monitor edge suppression and symmetry", () => {
  loadTheme("sideBars.js");

  // Single monitor: draws both left and right (202 drawn commands)
  const ctxSingle = createMockContext();
  window.ParalineSideBars.drawSideBars({
    context: ctxSingle,
    width: 1920,
    height: 1080,
    time: 1.0,
    smoothedLevel: 0.5,
    settings: {
      suppressedEdges: { left: false, right: false, top: false, bottom: false },
      isMirrored: false
    }
  });
  assert.strictEqual(ctxSingle.drawn.length, 202);

  // Dual monitor - Left: draws only left edge (101 commands)
  const ctxLeft = createMockContext();
  window.ParalineSideBars.drawSideBars({
    context: ctxLeft,
    width: 1920,
    height: 1080,
    time: 1.0,
    smoothedLevel: 0.5,
    settings: {
      suppressedEdges: { left: false, right: true, top: false, bottom: false },
      isMirrored: false
    }
  });
  assert.strictEqual(ctxLeft.drawn.length, 101);

  // Dual monitor - Right: draws only right edge (101 commands)
  const ctxRight = createMockContext();
  window.ParalineSideBars.drawSideBars({
    context: ctxRight,
    width: 1920,
    height: 1080,
    time: 1.0,
    smoothedLevel: 0.5,
    settings: {
      suppressedEdges: { left: true, right: false, top: false, bottom: false },
      isMirrored: true
    }
  });
  assert.strictEqual(ctxRight.drawn.length, 101);

  // 3-monitor setup - Center: both suppressed. Should NOT vanish, draws 202 commands!
  const ctxCenter = createMockContext();
  window.ParalineSideBars.drawSideBars({
    context: ctxCenter,
    width: 1920,
    height: 1080,
    time: 1.0,
    smoothedLevel: 0.5,
    settings: {
      suppressedEdges: { left: true, right: true, top: false, bottom: false },
      isMirrored: false
    }
  });
  assert.strictEqual(ctxCenter.drawn.length, 202);

  // Invalid customColors should not throw or crash
  const ctxInvalidColors = createMockContext();
  assert.doesNotThrow(() => {
    window.ParalineSideBars.drawSideBars({
      context: ctxInvalidColors,
      width: 1920,
      height: 1080,
      time: 1.0,
      smoothedLevel: 0.5,
      settings: {
        colorStyle: "custom",
        customColors: ["invalid-hex", null, 123]
      }
    });
  });
  assert.ok(ctxInvalidColors.drawn.length > 0);
});

test("multiMonitorThemes - flowBorder direction with desk symmetry and panoramic loop", () => {
  loadTheme("flowBorder.js");

  // Single monitor unmirrored: default clockwise (1)
  const dir1 = window.ParalineFlowBorder.getFlowDirectionValue({ isMirrored: false });
  assert.strictEqual(dir1, 1);

  // Dual monitor mirrored without panoramic (desk symmetry only): reversed (-1)
  const dir2 = window.ParalineFlowBorder.getFlowDirectionValue({ isMirrored: true });
  assert.strictEqual(dir2, -1);

  // Dual monitor mirrored WITH panoramic active: preserved consistent loop (1)
  const dir3 = window.ParalineFlowBorder.getFlowDirectionValue({
    isMirrored: true,
    panoramic: { perimeter: 9840 }
  });
  assert.strictEqual(dir3, 1);
});

test("multiMonitorThemes - ambientWave and shared wave functions preserve xOffset under symmetry", () => {
  loadTheme("ambientWave.js");

  const ctx = createMockContext();
  // Draw wave with xOffset and isMirrored
  assert.doesNotThrow(() => {
    window.ParalineShared.drawWave(ctx, {
      width: 1920,
      time: 1.0,
      yBase: 500,
      amplitude: 20,
      frequency: 0.01,
      speed: 0.3,
      color: "rgba(255, 255, 255, 0.5)",
      lineWidth: 1,
      opacity: 0.8,
      glowScale: 1,
      xOffset: 1920,
      isMirrored: true
    });
  });
  assert.ok(ctx.drawn.length > 0);
});

test("multiMonitorThemes - vertically stacked monitors suppress horizontal seams cleanly", () => {
  loadTheme("synthwaveHorizon.js");
  loadTheme("auroraDrift.js");
  loadTheme("snowBubbleParticles.js");

  // Synthwave Horizon on top display (bottom suppressed): draws 0 lines across the seam
  const ctxSynthTop = createMockContext();
  window.ParalineSynthwaveHorizon.drawSynthwaveHorizon({
    context: ctxSynthTop,
    width: 1920,
    height: 1080,
    time: 1.0,
    smoothedLevel: 0.5,
    settings: { suppressedEdges: { bottom: true } }
  });
  assert.strictEqual(ctxSynthTop.drawn.length, 0);

  // Aurora Drift on top display (bottom suppressed): draws 0 ribbons across the seam
  const ctxAuroraTop = createMockContext();
  window.ParalineAuroraDrift.drawAuroraDrift({
    context: ctxAuroraTop,
    width: 1920,
    height: 1080,
    time: 1.0,
    smoothedLevel: 0.5,
    settings: { suppressedEdges: { bottom: true } }
  });
  assert.strictEqual(ctxAuroraTop.drawn.length, 0);

  // Snow Bubble Particles on bottom display (top suppressed): draws 0 particles across ceiling seam
  const ctxSnowBottom = createMockContext();
  window.ParalineSnowBubbleParticles.drawSnowBubbleParticles({
    context: ctxSnowBottom,
    width: 1920,
    height: 1080,
    time: 1.0,
    smoothedLevel: 0.5,
    settings: { suppressedEdges: { top: true } }
  });
  assert.strictEqual(ctxSnowBottom.drawn.length, 0);
});

test("multiMonitorThemes - sideBraids and edgeCrystals 3-monitor center displays", () => {
  loadTheme("sideBraids.js");
  loadTheme("edgeCrystals.js");

  // Center display in 3-monitor setup retains strokes for sideBraids
  const ctxBraidsCenter = createMockContext();
  window.ParalineSideBraids.drawSideBraids({
    context: ctxBraidsCenter,
    width: 1920,
    height: 1080,
    time: 1.0,
    smoothedLevel: 0.5,
    settings: { suppressedEdges: { left: true, right: true, top: false, bottom: false } }
  });
  assert.ok(ctxBraidsCenter.drawn.length > 0);

  // Center display in 3-monitor setup retains strokes for edgeCrystals
  const ctxCrystalsCenter = createMockContext();
  window.ParalineEdgeCrystals.drawEdgeCrystals({
    context: ctxCrystalsCenter,
    width: 1920,
    height: 1080,
    time: 1.0,
    smoothedLevel: 0.5,
    settings: { suppressedEdges: { left: true, right: true, top: false, bottom: false } }
  });
  assert.ok(ctxCrystalsCenter.drawn.length > 0);
});

// --- Reactive Border ---

// Extends createMockContext() with recorded stroke state and gradient stops.
function createRecordingContext() {
  const ctx = createMockContext();
  ctx.globalAlpha = 1;
  ctx.shadowBlur = 0;
  ctx.lineWidth = 1;
  ctx.strokes = [];
  ctx.gradients = [];
  ctx.stroke = function stroke() {
    this.strokes.push({
      lineWidth: this.lineWidth,
      globalAlpha: this.globalAlpha,
      shadowBlur: this.shadowBlur,
      strokeStyle: this.strokeStyle
    });
  };
  ctx.createLinearGradient = (x1, y1, x2, y2) => {
    const gradient = {
      x1, y1, x2, y2,
      stops: [],
      addColorStop(position, color) { this.stops.push([position, color]); }
    };
    ctx.gradients.push(gradient);
    return gradient;
  };
  return ctx;
}

// Mirrors renderer.js layerContext: every globalAlpha write is scaled by layer opacity.
function createLayerProxy(target, layerOpacity) {
  const bound = new Map();
  return new Proxy(target, {
    get(obj, prop) {
      const val = obj[prop];
      if (typeof val === "function") {
        if (!bound.has(prop)) bound.set(prop, val.bind(obj));
        return bound.get(prop);
      }
      return val;
    },
    set(obj, prop, value) {
      obj[prop] = prop === "globalAlpha" ? Math.max(0, Math.min(1, value * layerOpacity)) : value;
      return true;
    }
  });
}

function drawReactive(ctx, overrides = {}) {
  window.ParalineReactiveBorder.drawReactiveBorder({
    context: ctx,
    width: 1920,
    height: 1080,
    time: 1.0,
    smoothedLevel: 0.5,
    performanceMode: "balanced",
    ...overrides,
    settings: {
      colorStyle: "rainbow",
      intensity: "medium",
      borderThickness: "thin",
      glowStrength: "medium",
      suppressedEdges: { left: false, right: false, top: false, bottom: false },
      isMirrored: false,
      panoramic: null,
      ...(overrides.settings || {})
    }
  });
}

function parseHue(color) {
  const match = /^hsla\(([-\d.]+),/.exec(color);
  return match ? Number(match[1]) : NaN;
}

function edgeSegments(ctx) {
  // Pairs of [moveTo, lineTo] for each stroked edge path.
  const segments = [];
  for (let i = 0; i < ctx.drawn.length - 1; i++) {
    if (ctx.drawn[i][0] === "moveTo" && ctx.drawn[i + 1][0] === "lineTo") {
      segments.push([ctx.drawn[i][1], ctx.drawn[i][2], ctx.drawn[i + 1][1], ctx.drawn[i + 1][2]]);
    }
  }
  return segments;
}

test("multiMonitorThemes - reactiveBorder single display insets all edges with layered glow", () => {
  loadTheme("reactiveBorder.js");

  const ctx = createRecordingContext();
  drawReactive(ctx);

  // thin (2.15) + 0.5 * 1.6 => 2.95; edgeOffset = max(1, 1.475) + 1.5
  const edgeOffset = 2.975;
  const rect = ctx.drawn.find((cmd) => cmd[0] === "rect");
  assert.ok(rect, "backing line uses rect() when all edges are active");
  assert.ok(Math.abs(rect[1] - edgeOffset) < 1e-9);
  assert.ok(Math.abs(rect[2] - edgeOffset) < 1e-9);
  assert.ok(Math.abs(rect[3] - (1920 - edgeOffset * 2)) < 1e-9);
  assert.ok(Math.abs(rect[4] - (1080 - edgeOffset * 2)) < 1e-9);

  // No edge sits on the canvas boundary (top/left halos are no longer clipped).
  for (const [x1, y1, x2, y2] of edgeSegments(ctx)) {
    for (const x of [x1, x2]) assert.ok(x >= edgeOffset - 1e-9 && x <= 1920 - edgeOffset + 1e-9);
    for (const y of [y1, y2]) assert.ok(y >= edgeOffset - 1e-9 && y <= 1080 - edgeOffset + 1e-9);
  }

  // 1 backing stroke + 3 glow passes x 4 edges, never using shadowBlur.
  assert.strictEqual(ctx.strokes.length, 13);
  assert.ok(ctx.strokes.every((s) => s.shadowBlur === 0));
  const [outer, inner, core] = [ctx.strokes[1], ctx.strokes[5], ctx.strokes[9]];
  assert.ok(outer.lineWidth > inner.lineWidth && inner.lineWidth > core.lineWidth);
  assert.ok(outer.globalAlpha < inner.globalAlpha && inner.globalAlpha < core.globalAlpha);
  assert.ok(Math.abs(core.lineWidth - 2.95) < 1e-9);

  // High-density gradient stops (64px spacing) on every edge.
  assert.strictEqual(ctx.gradients.length, 4);
  const topGradient = ctx.gradients[0];
  assert.ok(topGradient.stops.length >= Math.ceil((1920 - edgeOffset * 2) / 64) + 1);

  // Quality = 3 passes, performance = halo + core.
  const ctxQuality = createRecordingContext();
  drawReactive(ctxQuality, { performanceMode: "quality" });
  assert.strictEqual(ctxQuality.strokes.length, 13);
  const ctxPerf = createRecordingContext();
  drawReactive(ctxPerf, { performanceMode: "performance" });
  assert.strictEqual(ctxPerf.strokes.length, 9);
  assert.ok(ctxPerf.strokes.every((s) => s.shadowBlur === 0));

  // State is clean afterward.
  assert.strictEqual(ctx.globalAlpha, 1);
  assert.strictEqual(ctx.shadowBlur, 0);
});

test("multiMonitorThemes - reactiveBorder respects suppressedEdges and runs flush to seams", () => {
  loadTheme("reactiveBorder.js");

  // Left display of a pair: right edge is the seam.
  const ctxLeft = createRecordingContext();
  drawReactive(ctxLeft, { settings: { suppressedEdges: { right: true } } });
  assert.ok(!ctxLeft.drawn.some((cmd) => cmd[0] === "rect"));
  assert.strictEqual(ctxLeft.strokes.length, 1 + 3 * 3);
  const leftSegments = edgeSegments(ctxLeft);
  assert.ok(leftSegments.some(([x1, , x2]) => x1 === 1920 || x2 === 1920), "top/bottom reach the seam");
  assert.ok(!leftSegments.some(([x1, , x2]) => x1 === x2 && x1 > 1900), "no vertical line on the seam");

  // Center display of three: only top and bottom, both full width.
  const ctxCenter = createRecordingContext();
  drawReactive(ctxCenter, { settings: { suppressedEdges: { left: true, right: true } } });
  assert.strictEqual(ctxCenter.strokes.length, 1 + 3 * 2);
  for (const [x1, , x2] of edgeSegments(ctxCenter)) {
    assert.deepStrictEqual([Math.min(x1, x2), Math.max(x1, x2)], [0, 1920]);
  }

  // Everything suppressed draws nothing.
  const ctxNone = createRecordingContext();
  drawReactive(ctxNone, { settings: { suppressedEdges: { left: true, right: true, top: true, bottom: true } } });
  assert.strictEqual(ctxNone.drawn.length, 0);
  assert.strictEqual(ctxNone.strokes.length, 0);
});

test("multiMonitorThemes - reactiveBorder panoramic colors are continuous across the seam", () => {
  loadTheme("reactiveBorder.js");

  // Two 1920x1080 displays side by side (same mapping as multiMonitorHelper.js).
  const perimeter = 2 * 3840 + 1080 + 1080;
  const panoramicA = {
    enabled: true, perimeter, xOffset: 0,
    edges: { top: { startDistance: 0 }, right: null, bottom: { startDistance: 6840 }, left: { startDistance: 8760 } }
  };
  const panoramicB = {
    enabled: true, perimeter, xOffset: 1920,
    edges: { top: { startDistance: 1920 }, right: { startDistance: 3840 }, bottom: { startDistance: 4920 }, left: null }
  };

  const ctxA = createRecordingContext();
  drawReactive(ctxA, { time: 5, settings: { panoramic: panoramicA, suppressedEdges: { right: true }, isMirrored: false } });
  const ctxB = createRecordingContext();
  drawReactive(ctxB, { time: 5, settings: { panoramic: panoramicB, suppressedEdges: { left: true }, isMirrored: true } });

  assert.strictEqual(ctxA.gradients.length, 3);
  assert.strictEqual(ctxB.gradients.length, 3);

  const topA = ctxA.gradients[0];
  const topB = ctxB.gradients[0];
  assert.strictEqual(topA.x2, 1920);
  assert.strictEqual(topB.x1, 0);
  assert.strictEqual(topA.stops[topA.stops.length - 1][1], topB.stops[0][1]);

  // Bottom edges meet at the seam too (A starts at x=1920, B ends at x=0).
  const bottomA = ctxA.gradients[1];
  const bottomB = ctxB.gradients[2];
  assert.strictEqual(bottomA.x1, 1920);
  assert.strictEqual(bottomB.x2, 0);
  assert.strictEqual(bottomB.stops[bottomB.stops.length - 1][1], bottomA.stops[0][1]);
});

test("multiMonitorThemes - reactiveBorder hue flow accumulates forward without snapping", () => {
  loadTheme("reactiveBorder.js");

  function sampleTopHue(time, level, settings = {}) {
    const ctx = createRecordingContext();
    drawReactive(ctx, { time, smoothedLevel: level, settings });
    return parseHue(ctx.gradients[0].stops[0][1]);
  }

  // Large elapsed time with level swinging between silence and peaks.
  let time = 3600;
  let previous = sampleTopHue(time, 0);
  for (let frame = 1; frame <= 120; frame++) {
    time += 1 / 60;
    const hue = sampleTopHue(time, frame % 2 === 0 ? 0 : 1);
    const step = ((hue - previous) % 360 + 360) % 360;
    assert.ok(step > 0 && step < 10, `frame ${frame} stepped ${step} degrees`);
    previous = hue;
  }

  // Paused clock holds the colors still.
  assert.strictEqual(sampleTopHue(time, 0), previous);

  // Mirrored (no panoramic) flows the other way.
  let mirroredPrevious = sampleTopHue(time, 0.3, { isMirrored: true });
  for (let frame = 1; frame <= 30; frame++) {
    time += 1 / 60;
    const hue = sampleTopHue(time, 0.3, { isMirrored: true });
    const step = ((mirroredPrevious - hue) % 360 + 360) % 360;
    assert.ok(step > 0 && step < 10, `mirrored frame ${frame} stepped ${step} degrees`);
    mirroredPrevious = hue;
  }

  // Clock reset does not throw or produce invalid colors.
  const afterReset = sampleTopHue(0.5, 0.3);
  assert.ok(Number.isFinite(afterReset));
});

test("multiMonitorThemes - reactiveBorder handles invalid and custom colors", () => {
  loadTheme("reactiveBorder.js");

  const allStops = (ctx) => ctx.gradients.flatMap((g) => g.stops.map((s) => s[1]));

  // Invalid palette falls back to rainbow without NaN.
  const ctxInvalid = createRecordingContext();
  assert.doesNotThrow(() => {
    drawReactive(ctxInvalid, { settings: { colorStyle: "custom", customColors: ["invalid-hex", null, 123] } });
  });
  assert.ok(ctxInvalid.strokes.length > 0);
  assert.ok(allStops(ctxInvalid).every((c) => c.startsWith("hsla(") && !c.includes("NaN")));

  // Missing customColors also falls back safely.
  const ctxMissing = createRecordingContext();
  assert.doesNotThrow(() => drawReactive(ctxMissing, { settings: { colorStyle: "custom", customColors: undefined } }));
  assert.ok(allStops(ctxMissing).every((c) => !c.includes("NaN")));

  // Valid 3-color palette interpolates across all three colors.
  const palette = [[255, 0, 127], [0, 242, 254], [255, 230, 0]];
  const ctxCustom = createRecordingContext();
  drawReactive(ctxCustom, { settings: { colorStyle: "custom", customColors: ["#ff007f", "#00f2fe", "#ffe600"] } });
  const rgbStops = allStops(ctxCustom).map((c) => {
    const match = /^rgba\((\d+), (\d+), (\d+), ([\d.]+)\)$/.exec(c);
    assert.ok(match, `expected rgba stop, got ${c}`);
    return match.slice(1, 4).map(Number);
  });
  for (const target of palette) {
    const closest = Math.min(...rgbStops.map((rgb) => Math.hypot(rgb[0] - target[0], rgb[1] - target[1], rgb[2] - target[2])));
    assert.ok(closest < 16, `palette color ${target} reached within ${closest}`);
  }

  // Partially invalid palette keeps the valid colors.
  const ctxPartial = createRecordingContext();
  drawReactive(ctxPartial, { settings: { colorStyle: "custom", customColors: ["#ff007f", "nope", "#00f2fe"] } });
  assert.ok(allStops(ctxPartial).every((c) => c.startsWith("rgba(") && !c.includes("NaN")));

  // Preset styles and color modulation still resolve.
  for (const colorStyle of ["neonBlue", "neonPurple", "warmGlow", "unknownStyle"]) {
    const ctxPreset = createRecordingContext();
    drawReactive(ctxPreset, { settings: { colorStyle } });
    assert.ok(allStops(ctxPreset).every((c) => c.startsWith("hsla(") && !c.includes("NaN")));
  }
  const ctxModulated = createRecordingContext();
  drawReactive(ctxModulated, { colorModulation: { enabled: true }, dynamicHue: 210 });
  assert.ok(allStops(ctxModulated).every((c) => c.startsWith("hsla(210.0,")));
});

test("multiMonitorThemes - reactiveBorder glow strength and dual-layer opacity", () => {
  loadTheme("reactiveBorder.js");

  const outerHalo = (settings) => {
    const ctx = createRecordingContext();
    drawReactive(ctx, { performanceMode: "quality", settings });
    return ctx.strokes[1];
  };

  const soft = outerHalo({ glowStrength: "soft" });
  const medium = outerHalo({ glowStrength: "medium" });
  const strong = outerHalo({ glowStrength: "strong" });
  assert.ok(soft.globalAlpha < medium.globalAlpha && medium.globalAlpha < strong.globalAlpha);
  assert.ok(soft.lineWidth < medium.lineWidth && medium.lineWidth < strong.lineWidth);

  // Quality + medium matches the landing preview recipe (6x width, 0.12 alpha).
  const opacity = 0.54 + 0.5 * 0.22;
  assert.ok(Math.abs(medium.lineWidth - 2.95 * 6) < 1e-9);
  assert.ok(Math.abs(medium.globalAlpha - opacity * 0.12) < 1e-9);

  // Custom glow uses customGlowStrength (30 == medium).
  const customLow = outerHalo({ glowStrength: "custom", customGlowStrength: 10 });
  const customMid = outerHalo({ glowStrength: "custom", customGlowStrength: 30 });
  const customHigh = outerHalo({ glowStrength: "custom", customGlowStrength: 90 });
  assert.ok(customLow.globalAlpha < customHigh.globalAlpha);
  assert.ok(Math.abs(customMid.globalAlpha - medium.globalAlpha) < 1e-9);

  // Secondary layer: every alpha write is scaled by layer opacity.
  const target = createRecordingContext();
  const layer = createLayerProxy(target, 0.5);
  drawReactive(layer, { performanceMode: "quality" });
  assert.ok(target.strokes.length > 0);
  assert.ok(target.strokes.every((s) => s.globalAlpha <= 0.5 + 1e-9));
  const core = target.strokes[target.strokes.length - 1];
  assert.ok(Math.abs(core.globalAlpha - opacity * 0.5) < 1e-9);
  assert.strictEqual(target.strokes[0].globalAlpha, 0.5);
  assert.strictEqual(target.shadowBlur, 0);
});

// --- Flow Border ---

function drawFlow(ctx, overrides = {}) {
  window.ParalineFlowBorder.drawFlowBorder({
    context: ctx,
    width: 1920,
    height: 1080,
    smoothedLevel: 0,
    flowTravelDistance: 1234,
    performanceMode: "quality",
    ...overrides,
    settings: {
      direction: "clockwise",
      speedMode: "balanced",
      segmentLength: "medium",
      borderThickness: "medium",
      glowStrength: "medium",
      colorStyle: "rainbow",
      suppressedEdges: { left: false, right: false, top: false, bottom: false },
      isMirrored: false,
      panoramic: null,
      ...(overrides.settings || {})
    }
  });
}

test("multiMonitorThemes - flowBorder borderThickness presets and custom width", () => {
  loadTheme("flowBorder.js");
  const { getFlowBorderThickness, getFlowSegmentLength } = window.ParalineFlowBorder;

  assert.strictEqual(getFlowBorderThickness({ borderThickness: "thin" }), 1.5);
  assert.strictEqual(getFlowBorderThickness({ borderThickness: "medium" }), 2.2);
  assert.strictEqual(getFlowBorderThickness({ borderThickness: "thick" }), 3.5);
  assert.strictEqual(getFlowBorderThickness({}), 2.2);
  assert.strictEqual(getFlowBorderThickness({ borderThickness: "custom", customThickness: 1 }), 1);
  assert.ok(Math.abs(getFlowBorderThickness({ borderThickness: "custom", customThickness: 4 }) - 2.8) < 1e-9);
  assert.ok(Math.abs(getFlowBorderThickness({ borderThickness: "custom", customThickness: 20 }) - 12.4) < 1e-9);
  assert.ok(Math.abs(getFlowBorderThickness({ borderThickness: "custom", customThickness: 500 }) - 12.4) < 1e-9);
  assert.ok(Math.abs(getFlowBorderThickness({ borderThickness: "custom" }) - 2.8) < 1e-9);
  // customThickness only applies when borderThickness is "custom".
  assert.strictEqual(getFlowBorderThickness({ borderThickness: "thin", customThickness: 20 }), 1.5);

  // Segment length no longer reads customThickness.
  assert.strictEqual(getFlowSegmentLength({ segmentLength: "custom", customThickness: 20, customGap: 7 }), 17.5);
  assert.strictEqual(getFlowSegmentLength({ segmentLength: "custom", customThickness: 1, customGap: 7 }), 17.5);
  assert.strictEqual(getFlowSegmentLength({ segmentLength: "custom", customGap: 2 }), 8);
  assert.strictEqual(getFlowSegmentLength({ segmentLength: "custom", customGap: 30 }), 75);
  assert.strictEqual(getFlowSegmentLength({ segmentLength: "medium", customGap: 30 }), 18);

  // Rendered stroke widths follow the setting.
  const coreWidth = (settings) => {
    const ctx = createRecordingContext();
    drawFlow(ctx, { settings });
    assert.strictEqual(ctx.strokes.length, 4);
    return Math.min(...ctx.strokes.map((s) => s.lineWidth));
  };
  const thin = coreWidth({ borderThickness: "thin" });
  const medium = coreWidth({ borderThickness: "medium" });
  const thick = coreWidth({ borderThickness: "thick" });
  const custom1 = coreWidth({ borderThickness: "custom", customThickness: 1 });
  const custom20 = coreWidth({ borderThickness: "custom", customThickness: 20 });
  assert.ok(custom1 < thin && thin < medium && medium < thick && thick < custom20);

  // Changing Border Width does not change gradient stop spacing (customGap 7 => 17.5 px).
  // The edge itself gets slightly shorter as the inset grows, so compare spacing, not counts.
  for (const customThickness of [1, 4, 20]) {
    const ctx = createRecordingContext();
    drawFlow(ctx, { settings: { segmentLength: "custom", customGap: 7, borderThickness: "custom", customThickness } });
    const top = ctx.gradients[0];
    const edgeLength = Math.abs(top.x2 - top.x1);
    assert.strictEqual(top.stops.length, Math.ceil(edgeLength / 17.5) + 1, `customThickness ${customThickness}`);
  }

  // Custom glow strength drives the glow (30 == medium).
  const firstBlur = (settings) => {
    const ctx = createRecordingContext();
    drawFlow(ctx, { settings });
    return ctx.strokes[0].shadowBlur;
  };
  assert.ok(firstBlur({ glowStrength: "custom", customGlowStrength: 10 }) < firstBlur({ glowStrength: "custom", customGlowStrength: 90 }));
  assert.ok(Math.abs(firstBlur({ glowStrength: "custom", customGlowStrength: 30 }) - firstBlur({ glowStrength: "medium" })) < 1e-9);
});

test("multiMonitorThemes - flowBorder insets active edges and keeps suppressed seams flush", () => {
  loadTheme("flowBorder.js");

  // Widest case: max custom width, loud audio, strongest custom glow.
  const ctx = createRecordingContext();
  drawFlow(ctx, {
    smoothedLevel: 1,
    settings: { borderThickness: "custom", customThickness: 20, glowStrength: "custom", customGlowStrength: 100 }
  });
  const segments = edgeSegments(ctx);
  assert.strictEqual(segments.length, 4);
  assert.strictEqual(ctx.strokes.length, 4);
  segments.forEach(([x1, y1, x2, y2], index) => {
    const halfWidth = ctx.strokes[index].lineWidth / 2;
    const isHorizontal = y1 === y2;
    // Distance from the stroke centerline to the canvas edge it runs along.
    const clearance = isHorizontal ? Math.min(y1, 1080 - y1) : Math.min(x1, 1920 - x1);
    assert.ok(clearance > halfWidth, `edge ${index} clearance ${clearance} <= half width ${halfWidth}`);
    for (const x of [x1, x2]) assert.ok(x > 0 && x < 1920);
    for (const y of [y1, y2]) assert.ok(y > 0 && y < 1080);
  });

  // Top and left edges are inset just like bottom and right.
  const [topEdge, rightEdge, bottomEdge, leftEdge] = segments;
  assert.ok(Math.abs(topEdge[1] - (1080 - bottomEdge[1])) < 1e-9);
  assert.ok(Math.abs(leftEdge[0] - (1920 - rightEdge[0])) < 1e-9);

  // Left display of a pair: right edge is the seam.
  const ctxLeft = createRecordingContext();
  drawFlow(ctxLeft, { settings: { borderThickness: "thick", suppressedEdges: { right: true } } });
  const leftSegments = edgeSegments(ctxLeft);
  assert.strictEqual(leftSegments.length, 3);
  assert.ok(leftSegments.some(([x1, , x2]) => x1 === 1920 || x2 === 1920), "top/bottom reach the seam");
  assert.ok(!leftSegments.some(([x1, , x2]) => x1 === x2 && x1 > 1900), "no vertical line on the seam");
  assert.ok(leftSegments.some(([x1, , x2]) => x1 === x2 && x1 > 0 && x1 < 20), "left edge is inset");

  // Center display of three: only top and bottom, both full width.
  const ctxCenter = createRecordingContext();
  drawFlow(ctxCenter, { settings: { suppressedEdges: { left: true, right: true } } });
  const centerSegments = edgeSegments(ctxCenter);
  assert.strictEqual(centerSegments.length, 2);
  for (const [x1, y1, x2, y2] of centerSegments) {
    assert.deepStrictEqual([Math.min(x1, x2), Math.max(x1, x2)], [0, 1920]);
    assert.ok(y1 > 0 && y1 < 1080 && y1 === y2);
  }

  // Top display of a vertical stack: bottom is the seam, sides run flush to it.
  const ctxTop = createRecordingContext();
  drawFlow(ctxTop, { settings: { suppressedEdges: { bottom: true } } });
  const verticalEdges = edgeSegments(ctxTop).filter(([x1, , x2]) => x1 === x2);
  assert.strictEqual(verticalEdges.length, 2);
  for (const [, y1, , y2] of verticalEdges) {
    assert.strictEqual(Math.max(y1, y2), 1080);
  }
});

test("multiMonitorThemes - flowBorder panoramic direction and color flow stay continuous", () => {
  loadTheme("flowBorder.js");

  const perimeter = 2 * 3840 + 1080 + 1080;
  const panoramicA = {
    enabled: true, perimeter, xOffset: 0,
    edges: { top: { startDistance: 0 }, right: null, bottom: { startDistance: 6840 }, left: { startDistance: 8760 } }
  };
  const panoramicB = {
    enabled: true, perimeter, xOffset: 1920,
    edges: { top: { startDistance: 1920 }, right: { startDistance: 3840 }, bottom: { startDistance: 4920 }, left: null }
  };

  for (const borderThickness of ["thin", "thick"]) {
    const settingsA = { borderThickness, panoramic: panoramicA, suppressedEdges: { right: true }, isMirrored: false };
    const settingsB = { borderThickness, panoramic: panoramicB, suppressedEdges: { left: true }, isMirrored: true };

    // Mirrored desk symmetry does not reverse a panoramic loop.
    assert.strictEqual(window.ParalineFlowBorder.getFlowDirectionValue(settingsA), 1);
    assert.strictEqual(window.ParalineFlowBorder.getFlowDirectionValue(settingsB), 1);

    const ctxA = createRecordingContext();
    drawFlow(ctxA, { flowTravelDistance: 5000, smoothedLevel: 0.4, settings: settingsA });
    const ctxB = createRecordingContext();
    drawFlow(ctxB, { flowTravelDistance: 5000, smoothedLevel: 0.4, settings: settingsB });

    assert.strictEqual(ctxA.gradients.length, 3);
    assert.strictEqual(ctxB.gradients.length, 3);

    const topA = ctxA.gradients[0];
    const topB = ctxB.gradients[0];
    assert.strictEqual(topA.x2, 1920);
    assert.strictEqual(topB.x1, 0);
    assert.strictEqual(topA.stops[topA.stops.length - 1][1], topB.stops[0][1]);

    const bottomA = ctxA.gradients[1];
    const bottomB = ctxB.gradients[2];
    assert.strictEqual(bottomA.x1, 1920);
    assert.strictEqual(bottomB.x2, 0);
    assert.strictEqual(bottomB.stops[bottomB.stops.length - 1][1], bottomA.stops[0][1]);
  }

  // Single display: anticlockwise and mirrored still reverse the flow.
  assert.strictEqual(window.ParalineFlowBorder.getFlowDirectionValue({ direction: "anticlockwise" }), -1);
  assert.strictEqual(window.ParalineFlowBorder.getFlowDirectionValue({ direction: "anticlockwise", isMirrored: true }), 1);
});

// --- Pulse Lines (flatRipples) ---

function drawPulse(ctx, overrides = {}) {
  window.ParalineFlatRipples.drawFlatRipples({
    context: ctx,
    width: 1920,
    height: 1080,
    time: 1.0,
    smoothedLevel: 0.3,
    performanceMode: "quality",
    ...overrides,
    settings: {
      mode: "flatRipples",
      intensity: "medium",
      colorStyle: "blue",
      speed: "calm",
      suppressedEdges: { left: false, right: false, top: false, bottom: false },
      ...(overrides.settings || {})
    }
  });
}

// Advances the pulse so the front is mid-span (away from the birth fade at the center).
function warmUpPulse(settings = {}, startTime = 0, frames = 60, level = 0.3) {
  let time = startTime;
  for (let frame = 0; frame < frames; frame++) {
    time += 1 / 60;
    drawPulse(createMockContext(), { time, smoothedLevel: level, settings });
  }
  return time;
}

function pathPoints(ctx) {
  // Splits recorded moveTo/lineTo commands into separate paths.
  const paths = [];
  for (const cmd of ctx.drawn) {
    if (cmd[0] === "moveTo") paths.push([[cmd[1], cmd[2]]]);
    else if (cmd[0] === "lineTo" && paths.length) paths[paths.length - 1].push([cmd[1], cmd[2]]);
  }
  return paths;
}

test("multiMonitorThemes - pulseLines flatRipples mode renders smooth layered glow", () => {
  loadTheme("pulseLines.js");
  const time = warmUpPulse();

  const ctx = createRecordingContext();
  drawPulse(ctx, { time: time + 1 / 60, smoothedLevel: 0.3 });

  // Baseline + echo (3 passes) + primary (3 passes), no shadowBlur anywhere.
  assert.strictEqual(ctx.strokes.length, 7);
  assert.ok(ctx.strokes.every((s) => s.shadowBlur === 0));
  assert.strictEqual(ctx.strokes[0].strokeStyle, "rgba(255, 255, 255, 0.05)");
  assert.strictEqual(ctx.strokes[0].lineWidth, 1);

  const [outer, inner, core] = ctx.strokes.slice(4);
  assert.ok(Math.abs(outer.lineWidth - 2 * 7.5) < 1e-9 && outer.globalAlpha === 0.1);
  assert.ok(Math.abs(inner.lineWidth - 2 * 3.2) < 1e-9 && inner.globalAlpha === 0.3);
  assert.ok(core.lineWidth === 2 && core.globalAlpha === 1);

  // Blue preset: cyan primary, purple echo.
  assert.ok(core.strokeStyle.startsWith("rgba(34, 211, 238,"));
  assert.ok(ctx.strokes[1].strokeStyle.startsWith("rgba(168, 85, 247,"));

  // Step-4 sampling across the full width along the bottom edge.
  const paths = pathPoints(ctx);
  const wave = paths[paths.length - 1];
  assert.strictEqual(wave.length, Math.floor(1920 / 4) + 2);
  for (let i = 1; i < wave.length - 1; i++) {
    assert.ok(Math.abs(wave[i][0] - wave[i - 1][0] - 4) < 1e-9);
  }
  assert.strictEqual(wave[wave.length - 1][0], 1920);

  // Steady input: no beat, only a faint shimmer along the bottom edge.
  const baseY = 1080 - 4;
  const peak = Math.max(...wave.map(([, y]) => Math.abs(y - baseY)));
  assert.ok(peak > 0.5 && peak < 6, `idle peak displacement ${peak}`);
  assert.strictEqual(window.ParalineFlatRipples.getMotionSnapshot().activePulses, 0);

  // Center-origin radial glow + band fill along the bottom.
  const band = ctx.drawn.find((cmd) => cmd[0] === "rect");
  assert.ok(band && band[1] === 0 && band[3] === 1920 && band[2] + band[4] === 1080);

  // Performance mode: halo + core per wave.
  const ctxPerf = createRecordingContext();
  drawPulse(ctxPerf, { time: time + 2 / 60, performanceMode: "performance" });
  assert.strictEqual(ctxPerf.strokes.length, 5);

  assert.strictEqual(ctx.globalAlpha, 1);
  assert.strictEqual(ctx.shadowBlur, 0);
});

test("multiMonitorThemes - pulseLines sideRipples mode and suppressedEdges", () => {
  loadTheme("pulseLines.js");
  const sideSettings = { mode: "sideRipples" };
  let time = warmUpPulse(sideSettings);

  const ctxBoth = createRecordingContext();
  drawPulse(ctxBoth, { time: (time += 1 / 60), settings: sideSettings });
  assert.strictEqual(ctxBoth.strokes.length, 14);
  const sidePaths = pathPoints(ctxBoth).filter((p) => p.length > 2);
  assert.ok(sidePaths.some((p) => p.every(([x]) => x < 960)), "left edge drawn");
  assert.ok(sidePaths.some((p) => p.every(([x]) => x > 960)), "right edge drawn");
  // Vertical sampling covers the full height.
  assert.strictEqual(sidePaths[0][sidePaths[0].length - 1][1], 1080);

  // Left display of a pair: only the right edge.
  const ctxRight = createRecordingContext();
  drawPulse(ctxRight, { time: (time += 1 / 60), settings: { ...sideSettings, suppressedEdges: { left: true } } });
  assert.strictEqual(ctxRight.strokes.length, 7);
  assert.ok(pathPoints(ctxRight).every((p) => p.every(([x]) => x > 960)));

  // Center display of three: nothing drawn.
  const ctxCenter = createRecordingContext();
  drawPulse(ctxCenter, { time: (time += 1 / 60), settings: { ...sideSettings, suppressedEdges: { left: true, right: true } } });
  assert.strictEqual(ctxCenter.drawn.length, 0);
  assert.strictEqual(ctxCenter.strokes.length, 0);

  // Flat mode: bottom suppressed draws nothing; side suppression does not affect it.
  const ctxFlatSuppressed = createRecordingContext();
  drawPulse(ctxFlatSuppressed, { time: (time += 1 / 60), settings: { suppressedEdges: { bottom: true } } });
  assert.strictEqual(ctxFlatSuppressed.drawn.length, 0);
  const ctxFlatSides = createRecordingContext();
  drawPulse(ctxFlatSides, { time: (time += 1 / 60), settings: { suppressedEdges: { left: true, right: true } } });
  assert.strictEqual(ctxFlatSides.strokes.length, 7);
});

test("multiMonitorThemes - pulseLines colors handle presets, custom, and invalid input", () => {
  loadTheme("pulseLines.js");
  const time = warmUpPulse();

  const styles = (settings) => {
    const ctx = createRecordingContext();
    assert.doesNotThrow(() => drawPulse(ctx, { time: time + 1 / 60, settings }));
    const texts = [];
    for (const s of ctx.strokes) {
      if (typeof s.strokeStyle === "string") texts.push(s.strokeStyle);
      else s.strokeStyle.stops.forEach(([, c]) => texts.push(c));
    }
    assert.ok(texts.every((c) => !c.includes("NaN") && !c.includes("undefined")));
    return { ctx, echo: ctx.strokes[1].strokeStyle, primary: ctx.strokes[6].strokeStyle };
  };

  // Invalid custom colors used to throw; now they fall back to the blue preset.
  const invalid = styles({ colorStyle: "custom", customColors: ["invalid-hex", null, 123] });
  assert.ok(invalid.primary.startsWith("rgba(34, 211, 238,"));
  assert.ok(invalid.echo.startsWith("rgba(168, 85, 247,"));
  styles({ colorStyle: "custom", customColors: undefined });

  // Valid custom palette: primary blends color 1 (center) to color 3 (edges), echo uses color 2.
  const custom = styles({ colorStyle: "custom", customColors: ["#ff007f", "#00f2fe", "#ffe600"] });
  assert.strictEqual(typeof custom.primary, "object");
  const stops = custom.primary.stops;
  assert.ok(stops.find(([p]) => p === 0.5)[1].startsWith("rgba(255, 0, 127,"));
  assert.ok(stops.find(([p]) => p === 0)[1].startsWith("rgba(255, 230, 0,"));
  assert.ok(custom.echo.startsWith("rgba(0, 242, 254,"));

  // One valid color: solid primary and echo.
  const single = styles({ colorStyle: "custom", customColors: ["#123456", "nope", "#zz"] });
  assert.ok(single.primary.startsWith("rgba(18, 52, 86,"));
  assert.ok(single.echo.startsWith("rgba(18, 52, 86,"));

  // Presets stay distinct.
  const red = styles({ colorStyle: "red" });
  const white = styles({ colorStyle: "white" });
  assert.ok(red.primary.startsWith("rgba(255, 56, 96,") && red.echo.startsWith("rgba(255, 140, 66,"));
  assert.ok(white.primary.startsWith("rgba(245, 248, 255,") && white.echo.startsWith("rgba(150, 200, 255,"));
  const multi = styles({ colorStyle: "multicolor" });
  assert.ok(multi.primary.stops.find(([p]) => p === 0.5)[1].startsWith("rgba(34, 211, 238,"));
  assert.ok(multi.echo.stops.find(([p]) => p === 0.5)[1].startsWith("rgba(168, 85, 247,"));
  assert.ok(styles({ colorStyle: "unknown" }).primary.startsWith("rgba(34, 211, 238,"));
});

test("multiMonitorThemes - pulseLines motion pacing, pause, reset, and dual-layer alpha", () => {
  loadTheme("pulseLines.js");
  const { getPulseSweepSeconds, getMotionSnapshot } = window.ParalineFlatRipples;

  for (const speed of ["calm", "balanced", "energetic"]) {
    for (const level of [0, 1]) {
      const seconds = getPulseSweepSeconds({ speed, intensity: "medium" }, level);
      assert.ok(seconds >= 1.2 - 1e-9 && seconds <= 2.5 + 1e-9, `${speed}@${level}: ${seconds}s`);
    }
  }
  assert.ok(getPulseSweepSeconds({ speed: "calm" }) > getPulseSweepSeconds({ speed: "balanced" }));
  assert.ok(getPulseSweepSeconds({ speed: "balanced" }) > getPulseSweepSeconds({ speed: "energetic" }));
  assert.strictEqual(
    getPulseSweepSeconds({ speed: "custom", customSpeed: 30 }),
    getPulseSweepSeconds({ speed: "balanced" })
  );

  // A soft beat on calm reaches the edge (travel 1.0 = center to edge) in about
  // 1.7-2.5 s, independent of the 1920 px desktop width.
  let time = runPulseLevels([...steadyLevels(60, 0.2), 0.32, 0.36, 0.36, 0.2, 0.2]);
  assert.strictEqual(getMotionSnapshot().activePulses, 1);
  let elapsed = 0;
  while (getMotionSnapshot().travel < 1 && elapsed < 10) {
    time += 1 / 60;
    elapsed += 1 / 60;
    drawPulse(createMockContext(), { time, smoothedLevel: 0.2 });
  }
  assert.ok(elapsed > 1.5 && elapsed <= 2.55, `calm sweep took ${elapsed}s`);

  // Long-running clock with beats every 0.5 s: each pulse only ever moves outward.
  const tracked = new Map();
  time = runPulseLevels([], 3600);
  for (let frame = 0; frame < 600; frame++) {
    time += 1 / 60;
    const level = frame % 30 < 3 ? 0.72 : 0.15;
    drawPulse(createMockContext(), { time, smoothedLevel: level, settings: { speed: "energetic" } });
    for (const pulse of getMotionSnapshot().pulses) {
      const key = pulse.rate.toFixed(6) + ":" + Math.round((time - pulse.travel / pulse.rate) * 10);
      const before = tracked.get(key);
      if (before !== undefined) {
        assert.ok(pulse.travel >= before && pulse.travel - before < 0.05, `step ${pulse.travel - before}`);
      }
      tracked.set(key, pulse.travel);
    }
  }
  assert.ok(tracked.size >= 15, `expected a pulse per beat, saw ${tracked.size}`);

  // Paused clock freezes pulses, glow, and drawing.
  const frozen = JSON.stringify(getMotionSnapshot());
  const pausedA = createRecordingContext();
  drawPulse(pausedA, { time, smoothedLevel: 0.72 });
  const pausedB = createRecordingContext();
  drawPulse(pausedB, { time, smoothedLevel: 0 });
  assert.strictEqual(JSON.stringify(getMotionSnapshot()), frozen);
  assert.deepStrictEqual(pausedA.drawn, pausedB.drawn);

  // Clock reset continues from the current position.
  const before = getMotionSnapshot().travel;
  drawPulse(createMockContext(), { time: 0.5, smoothedLevel: 0.15 });
  const afterReset = getMotionSnapshot().travel;
  assert.ok(afterReset >= before && afterReset - before < 0.05);

  // Secondary layer: every alpha write is scaled by layer opacity, even on a beat.
  loadTheme("pulseLines.js");
  let t = runPulseLevels(steadyLevels(60, 0.2));
  const quietTarget = createRecordingContext();
  drawPulse(createLayerProxy(quietTarget, 0.5), { time: (t += 1 / 60), smoothedLevel: 0.2 });
  assert.strictEqual(quietTarget.strokes.length, 7);
  assert.ok(quietTarget.strokes.every((s) => s.globalAlpha <= 0.5 + 1e-9));
  assert.strictEqual(quietTarget.strokes[6].globalAlpha, 0.5);
  const beatTarget = createRecordingContext();
  drawPulse(createLayerProxy(beatTarget, 0.5), { time: (t += 1 / 60), smoothedLevel: 0.72 });
  assert.ok(beatTarget.strokes.every((s) => s.globalAlpha <= 0.5 + 1e-9));
  assert.ok(beatTarget.strokes[4].globalAlpha > quietTarget.strokes[4].globalAlpha, "halo flares on the beat");
  assert.strictEqual(beatTarget.shadowBlur, 0);
});

// Feeds one level per 60 FPS frame; returns the last time.
function runPulseLevels(levels, startTime = 0, settings = {}) {
  let time = startTime;
  for (const level of levels) {
    time += 1 / 60;
    drawPulse(createMockContext(), { time, smoothedLevel: level, settings });
  }
  return time;
}

// Steady music: a small level wobble, never a jump.
function steadyLevels(frames, level) {
  return Array.from({ length: frames }, (_, i) => level + 0.012 * Math.sin(i * 0.7));
}

// Renderer-style hit: the smoothed level chases `peak` for a few frames, then falls back.
function hitLevels(base, peak, upFrames = 6, downFrames = 30) {
  const levels = [];
  let level = base;
  for (let i = 0; i < upFrames; i++) levels.push((level += (peak - level) * 0.35));
  for (let i = 0; i < downFrames; i++) levels.push((level += (base - level) * 0.2));
  return levels;
}

// Draws one frame and measures the primary core line, halo, and center glow.
function measurePulseFrame(time, level, settings = {}) {
  const ctx = createSnowContext();
  drawPulse(ctx, { time, smoothedLevel: level, settings });
  const paths = pathPoints(ctx);
  const core = paths[paths.length - 1];
  const isSide = settings.mode === "sideRipples";
  // The last path drawn is the primary core of the bottom (flat) or right (side) edge.
  const base = isSide ? 1920 - 4 : 1080 - 4;
  const center = isSide ? 540 : 960;
  const displacement = (point) => Math.abs((isSide ? point[0] : point[1]) - base);
  const along = (point) => (isSide ? point[1] : point[0]);
  const peak = Math.max(...core.map(displacement));
  // Distance from the center of the largest displacement on the far half.
  const half = core.filter((p) => along(p) > center);
  const crest = half.reduce((best, p) => (displacement(p) > displacement(best) ? p : best), half[0]);
  const centroid = along(crest) - center;
  const glowAlpha = Number(/,\s*([\d.]+)\)$/.exec(ctx.radials[0].stops[0][1])[1]);
  return {
    peak,
    centroid,
    glowAlpha,
    haloAlpha: ctx.strokes[4].globalAlpha,
    coreWidth: ctx.strokes[6].lineWidth
  };
}

test("multiMonitorThemes - pulseLines stays calm on quiet and steady input", () => {
  // Always read the current module instance (loadTheme replaces it).
  const getMotionSnapshot = () => window.ParalineFlatRipples.getMotionSnapshot();

  for (const level of [0, 0.05, 0.3, 0.6]) {
    loadTheme("pulseLines.js");
    let time = 0;
    let maxPeak = 0;
    for (const value of steadyLevels(300, level)) {
      time += 1 / 60;
      maxPeak = Math.max(maxPeak, measurePulseFrame(time, value).peak);
      assert.strictEqual(getMotionSnapshot().activePulses, 0, `no pulses at steady ${level}`);
    }
    assert.ok(maxPeak < 6, `steady ${level}: idle shimmer peak ${maxPeak}px`);
    assert.strictEqual(getMotionSnapshot().beatGlow, 0);
  }

  // A slow swell (no sharp rise) is not a beat either.
  loadTheme("pulseLines.js");
  runPulseLevels(Array.from({ length: 240 }, (_, i) => 0.1 + (0.5 * i) / 240));
  assert.strictEqual(getMotionSnapshot().activePulses, 0);
});

test("multiMonitorThemes - pulseLines beat spikes launch strong outward-traveling waves", () => {
  const getMotionSnapshot = () => window.ParalineFlatRipples.getMotionSnapshot();
  for (const mode of ["flatRipples", "sideRipples"]) {
    loadTheme("pulseLines.js");
    const settings = { mode };

    let time = runPulseLevels(steadyLevels(120, 0.2), 0, settings);
    const idle = measurePulseFrame((time += 1 / 60), 0.2, settings);
    assert.strictEqual(getMotionSnapshot().activePulses, 0);

    // One kick drum.
    const hit = hitLevels(0.2, 0.9, 6, 0);
    time = runPulseLevels(hit.slice(0, 2), time, settings);
    const impact = measurePulseFrame((time += 1 / 60), hit[2], settings);
    time = runPulseLevels(hit.slice(3), time, settings);
    assert.strictEqual(getMotionSnapshot().activePulses, 1, `${mode}: one beat, one pulse`);
    assert.ok(getMotionSnapshot().pulses[0].strength > 0.6, `${mode}: strong beat`);

    // Impact flare: halo, core thump, and center glow surge, then decay.
    assert.ok(impact.haloAlpha > idle.haloAlpha * 1.5, `${mode}: halo ${idle.haloAlpha} -> ${impact.haloAlpha}`);
    assert.ok(impact.coreWidth > idle.coreWidth * 1.3, `${mode}: core ${idle.coreWidth} -> ${impact.coreWidth}`);
    assert.ok(impact.glowAlpha > idle.glowAlpha * 2, `${mode}: glow ${idle.glowAlpha} -> ${impact.glowAlpha}`);

    // The wave races outward with far more displacement than the idle shimmer.
    const early = measurePulseFrame((time += 1 / 60), 0.2, settings);
    time = runPulseLevels(steadyLevels(24, 0.2), time, settings);
    const later = measurePulseFrame((time += 1 / 60), 0.2, settings);
    assert.ok(later.peak > idle.peak * 5, `${mode}: peak ${idle.peak} -> ${later.peak}`);
    const halfSpan = mode === "sideRipples" ? 540 : 960;
    assert.ok(later.centroid > early.centroid + halfSpan * 0.05, `${mode}: wave moved ${early.centroid} -> ${later.centroid}`);
    assert.ok(getMotionSnapshot().pulses[0].travel > 0.2);
    assert.ok(later.glowAlpha < impact.glowAlpha, "glow decays after the hit");

    // It leaves the screen and the line settles back to calm.
    time = runPulseLevels(steadyLevels(240, 0.2), time, settings);
    assert.strictEqual(getMotionSnapshot().activePulses, 0);
    assert.ok(measurePulseFrame((time += 1 / 60), 0.2, settings).peak < 6);
  }

  // Heavy drops launch taller, faster waves than soft hits.
  const launch = (peak) => {
    loadTheme("pulseLines.js");
    let time = runPulseLevels([...steadyLevels(120, 0.2), ...hitLevels(0.2, peak, 6, 0)]);
    const pulse = window.ParalineFlatRipples.getMotionSnapshot().pulses[0];
    time = runPulseLevels(steadyLevels(30, 0.2), time);
    return { pulse, peak: measurePulseFrame(time + 1 / 60, 0.2).peak };
  };
  const soft = launch(0.4);
  const heavy = launch(1.0);
  assert.ok(soft.pulse && heavy.pulse);
  assert.ok(heavy.pulse.strength > soft.pulse.strength + 0.3, `${soft.pulse.strength} vs ${heavy.pulse.strength}`);
  assert.ok(heavy.pulse.rate > soft.pulse.rate);
  assert.ok(heavy.peak > soft.peak * 1.8, `soft ${soft.peak}px vs heavy ${heavy.peak}px`);
});

// Compressed-mix kick pattern: modest smoothed bumps above a busy base level.
function compressedTrack(frames, base, kickBoost, period = 30, seed = 7) {
  let s = seed;
  const noise = () => ((s = (s * 16807) % 2147483647) / 2147483647 - 0.5);
  const levels = [];
  let level = base;
  for (let f = 0; f < frames; f++) {
    const target = base + (f % period < 3 ? kickBoost : 0) + noise() * 0.03;
    level += (target - level) * 0.3;
    levels.push(level);
  }
  return levels;
}

test("multiMonitorThemes - pulseLines reacts to ordinary kicks between the main drops", () => {
  const getMotionSnapshot = () => window.ParalineFlatRipples.getMotionSnapshot();

  // ~30% kicks over a busy base, 120 BPM for 10 s. These are below the main-beat
  // bar (average x 1.22 + 0.035), so they launch faint ripples: the line keeps
  // moving, but no main wave, flash, or thump fires.
  loadTheme("pulseLines.js");
  let time = runPulseLevels(compressedTrack(120, 0.28, 0));
  let ripples = 0;
  let quietFrames = 0;
  let longestQuiet = 0;
  let maxGlow = 0;
  let maxRipplePeak = 0;
  for (const level of compressedTrack(600, 0.28, 0.09)) {
    time += 1 / 60;
    const ctx = createRecordingContext();
    drawPulse(ctx, { time, smoothedLevel: level });
    const snapshot = getMotionSnapshot();
    assert.strictEqual(snapshot.activePulses, 0, "ordinary kicks do not launch main waves");
    if (snapshot.ripples.some((r) => r.travel === 0)) ripples += 1;
    quietFrames = snapshot.activeRipples === 0 ? quietFrames + 1 : 0;
    longestQuiet = Math.max(longestQuiet, quietFrames);
    maxGlow = Math.max(maxGlow, snapshot.beatGlow);
    maxRipplePeak = Math.max(maxRipplePeak, ...pathPoints(ctx).pop().map(([, y]) => Math.abs(y - 1076)));
  }
  assert.ok(ripples >= 16, `expected most of 20 kicks to ripple, got ${ripples}`);
  assert.ok(longestQuiet < 60, `line sat without a ripple for ${longestQuiet} frames`);
  assert.strictEqual(maxGlow, 0, "ripples never flash");

  // A real drop still launches the full main wave with the flash, towering
  // over the ripples.
  time = runPulseLevels(hitLevels(0.28, 1.0, 6, 0), time);
  const drop = getMotionSnapshot();
  assert.strictEqual(drop.activePulses, 1);
  assert.ok(drop.pulses[0].strength > 0.9, `drop strength ${drop.pulses[0].strength}`);
  assert.ok(drop.beatGlow > 0.6, `drop flash ${drop.beatGlow}`);
  time = runPulseLevels(steadyLevels(24, 0.28), time);
  const ctxDrop = createRecordingContext();
  drawPulse(ctxDrop, { time: time + 1 / 60, smoothedLevel: 0.28 });
  const dropPeak = Math.max(...pathPoints(ctxDrop).pop().map(([, y]) => Math.abs(y - 1076)));
  assert.ok(dropPeak > maxRipplePeak * 2.5, `drop ${dropPeak}px vs ripples ${maxRipplePeak}px`);

  // Between beats a busy mix keeps the line moving more than a steady tone does.
  const shimmerPeak = (levels) => {
    loadTheme("pulseLines.js");
    const t = runPulseLevels(levels);
    const ctx = createRecordingContext();
    drawPulse(ctx, { time: t + 1 / 60, smoothedLevel: levels[levels.length - 1] });
    return {
      peak: Math.max(...pathPoints(ctx).pop().map(([, y]) => Math.abs(y - 1076))),
      pulses: getMotionSnapshot().activePulses
    };
  };
  const steady = shimmerPeak(steadyLevels(300, 0.3));
  const busy = shimmerPeak(compressedTrack(300, 0.3, 0, 30, 11).map((l, i) => l + 0.03 * Math.sin(i * 1.9)));
  assert.strictEqual(steady.pulses, 0);
  assert.ok(busy.peak > steady.peak * 1.4, `busy shimmer ${busy.peak}px vs steady ${steady.peak}px`);
});

test("multiMonitorThemes - pulseLines rapid beats overlap several waves in flight", () => {
  loadTheme("pulseLines.js");
  // Always read the current module instance (loadTheme replaces it).
  const getMotionSnapshot = () => window.ParalineFlatRipples.getMotionSnapshot();

  // Drum roll: a hit every 0.25 s for 2 s.
  let time = runPulseLevels(steadyLevels(60, 0.2));
  let maxActive = 0;
  let spawns = 0;
  for (let frame = 0; frame < 120; frame++) {
    time += 1 / 60;
    drawPulse(createMockContext(), { time, smoothedLevel: frame % 15 < 2 ? 0.85 : 0.22 });
    const snapshot = getMotionSnapshot();
    assert.ok(snapshot.activePulses <= 8, "fixed pool of 8");
    maxActive = Math.max(maxActive, snapshot.activePulses);
    if (snapshot.pulses.some((p) => p.travel === 0)) spawns += 1;
  }
  assert.ok(spawns >= 7, `expected ~8 beats, got ${spawns}`);
  assert.ok(maxActive >= 3, `expected overlapping waves, max in flight ${maxActive}`);

  // Several distinct crests are visible on the line at once.
  const travels = getMotionSnapshot().pulses.map((p) => p.travel).sort((a, b) => a - b);
  for (let i = 1; i < travels.length; i++) {
    assert.ok(travels[i] - travels[i - 1] > 0.05, "pulses are spread out, not stacked");
  }
  const ctx = createRecordingContext();
  drawPulse(ctx, { time: time + 1 / 60, smoothedLevel: 0.22 });
  const core = pathPoints(ctx).pop();
  const ys = core.map(([, y]) => Math.abs(y - 1076));
  assert.ok(ys.every((d) => d <= 1080 * 0.06 * 1.4 + 1e-6), "overlaps stay within the displacement limit");

  // Hits closer together than the 0.18 s cooldown are merged.
  loadTheme("pulseLines.js");
  time = runPulseLevels(steadyLevels(60, 0.2));
  spawns = 0;
  for (let frame = 0; frame < 120; frame++) {
    time += 1 / 60;
    drawPulse(createMockContext(), { time, smoothedLevel: frame % 6 < 1 ? 0.85 : 0.22 });
    if (getMotionSnapshot().pulses.some((p) => p.travel === 0)) spawns += 1;
  }
  assert.ok(spawns <= Math.ceil(2 / 0.18) + 1, `cooldown limits beats, got ${spawns}`);
  assert.ok(spawns >= 5);
});

// --- Side Braids ---

// Recording context that also captures the points of each stroked path.
function createBraidContext() {
  const ctx = createRecordingContext();
  let pathStart = 0;
  const baseStroke = ctx.stroke;
  ctx.beginPath = function beginPath() { pathStart = this.drawn.length; };
  ctx.stroke = function stroke() {
    baseStroke.call(this);
    const points = this.drawn.slice(pathStart).filter((c) => c[0] === "moveTo" || c[0] === "lineTo");
    this.strokes[this.strokes.length - 1].points = points.map((c) => [c[1], c[2]]);
    this.strokes[this.strokes.length - 1].subpaths = points.filter((c) => c[0] === "moveTo").length;
  };
  return ctx;
}

function drawBraids(ctx, overrides = {}) {
  window.ParalineSideBraids.drawSideBraids({
    context: ctx,
    width: 1920,
    height: 1080,
    time: 1.0,
    smoothedLevel: 0.3,
    performanceMode: "quality",
    ...overrides,
    settings: {
      colorStyle: "cyanPink",
      braidDensity: "medium",
      motionStyle: "balanced",
      glowStrength: "medium",
      braidWidth: "medium",
      flowDirection: "topDown",
      isMirrored: false,
      suppressedEdges: { left: false, right: false, top: false, bottom: false },
      ...(overrides.settings || {})
    }
  });
}

// Feeds one level per 60 FPS frame into Side Braids; returns the last time.
function runBraidLevels(levels, startTime = 0, settings = {}, performanceMode = "quality", onFrame) {
  let time = startTime;
  for (const level of levels) {
    time += 1 / 60;
    const ctx = onFrame ? createBraidContext() : createMockContext();
    drawBraids(ctx, { time, smoothedLevel: level, settings, performanceMode });
    if (onFrame) onFrame(ctx, time, level);
  }
  return time;
}

// Core strokes (core + hot highlight), excluding the soft halo passes.
function braidCoreStrokes(ctx) {
  const coreWidth = Math.max(...ctx.strokes.filter((s) => s.globalAlpha === 0.95).map((s) => s.lineWidth));
  return ctx.strokes.filter((s) => s.lineWidth <= coreWidth * 1.01);
}

function coreBounds(ctx) {
  let minEdge = Infinity;
  let maxEdge = -Infinity;
  for (const s of braidCoreStrokes(ctx)) {
    for (const [x] of s.points) {
      minEdge = Math.min(minEdge, x - s.lineWidth / 2);
      maxEdge = Math.max(maxEdge, x + s.lineWidth / 2);
    }
  }
  return { minEdge, maxEdge };
}

// Left braid core points per strand color.
function leftStrandPoints(ctx, color) {
  return ctx.strokes
    .filter((s) => s.globalAlpha === 0.95 && s.strokeStyle === color && s.points.every(([x]) => x < 960))
    .flatMap((s) => s.points);
}

const PURPLE = "rgb(168, 85, 247)";
const CYAN = "rgb(56, 189, 248)";

function measureBraidAt(time, level, settings = {}) {
  const ctx = createBraidContext();
  drawBraids(ctx, { time, smoothedLevel: level, settings });
  const leftCore = ctx.strokes.filter((s) => s.globalAlpha === 0.95 && s.points.every(([x]) => x < 960));
  const snapshot = window.ParalineSideBraids.getBraidSnapshot();
  return {
    ctx,
    coreWidth: leftCore[0].lineWidth,
    haloAlpha: ctx.strokes[0].globalAlpha,
    haloWidth: ctx.strokes[0].lineWidth,
    highlightAlpha: ctx.strokes[6].globalAlpha,
    ...snapshot
  };
}

test("multiMonitorThemes - sideBraids matches the landing preview: edge strip, fixed nodes, side swaps", () => {
  loadTheme("sideBraids.js");
  const { getBraidLayout } = window.ParalineSideBraids;

  // Medium density = the preview's 2 cycles (nodes at 0, 25, 50, 75, 100%).
  const layout = getBraidLayout({}, 1920, 1080);
  assert.strictEqual(layout.cycles, 2);
  assert.strictEqual(layout.halfWaves, 4);
  assert.strictEqual(layout.segment, 270);
  assert.ok(Math.abs(layout.inset - 1080 * 0.022) < 1e-9, `inset ${layout.inset}`);

  // Silence: strands breathe on their own sides without crossing, cinched at the nodes.
  let time = runBraidLevels(new Array(120).fill(0));
  for (let frame = 0; frame < 120; frame++) {
    const ctx = createBraidContext();
    drawBraids(ctx, { time: (time += 1 / 60), smoothedLevel: 0 });
    const purple = leftStrandPoints(ctx, PURPLE);
    const cyan = leftStrandPoints(ctx, CYAN);
    // No crossing between nodes: at every height the two strands sit on
    // opposite sides of the center line (each half-wave mirrors the last).
    const cyanAt = new Map(cyan.map(([x, y]) => [y, x]));
    for (const [x, y] of purple) {
      const other = cyanAt.get(y);
      if (other === undefined) continue;
      assert.ok((x - layout.inset) * (other - layout.inset) <= 1e-9, `strands crossed at y=${y} in silence`);
    }
    for (const node of [0, 270, 540, 810]) {
      for (const strand of [purple, cyan]) {
        const point = strand.find(([, y]) => y === node);
        assert.ok(point && Math.abs(point[0] - layout.inset) < 1e-6, `node at y=${node}`);
      }
    }
  }
  assert.strictEqual(window.ParalineSideBraids.getBraidSnapshot().activity, 0);

  // Music: the strands swap sides (cross) like the preview's active animation.
  let crossed = false;
  time = runBraidLevels(steadyLevels(60, 0.4), time);
  for (let frame = 0; frame < 180 && !crossed; frame++) {
    const ctx = createBraidContext();
    drawBraids(ctx, { time: (time += 1 / 60), smoothedLevel: 0.4 + 0.012 * Math.sin(frame * 0.7) });
    const cyanAt = new Map(leftStrandPoints(ctx, CYAN).map(([x, y]) => [y, x]));
    crossed = leftStrandPoints(ctx, PURPLE).some(([x, y]) => {
      const other = cyanAt.get(y);
      return other !== undefined && (x - layout.inset) * (other - layout.inset) > 9;
    });
  }
  assert.ok(crossed, "strands cross over each other with music");
  assert.ok(window.ParalineSideBraids.getBraidSnapshot().activity > 0.99);

  // The braids hug the screen edges: left in [0, 2 x inset], right mirrored.
  const ctx = createBraidContext();
  drawBraids(ctx, { time: (time += 1 / 60), smoothedLevel: 0.4 });
  const left = braidCoreStrokes(ctx).filter((s) => s.points.every(([x]) => x < 960)).flatMap((s) => s.points.map(([x]) => x));
  const right = braidCoreStrokes(ctx).filter((s) => s.points.every(([x]) => x > 960)).flatMap((s) => s.points.map(([x]) => x));
  assert.ok(Math.max(...left) <= layout.inset * 2 && Math.min(...left) >= 0, `left braid ${Math.min(...left)}..${Math.max(...left)}`);
  assert.ok(Math.min(...right) >= 1920 - layout.inset * 2 && Math.max(...right) <= 1920);
});

test("multiMonitorThemes - sideBraids layered glow, smooth sampling, and plait depth", () => {
  loadTheme("sideBraids.js");
  const time = runBraidLevels(steadyLevels(10, 0.3));

  const ctx = createBraidContext();
  drawBraids(ctx, { time: time + 1 / 60 });
  // 4 passes x 2 depth layers x 2 strands x 2 braids, never using shadowBlur.
  assert.strictEqual(ctx.strokes.length, 32);
  assert.ok(ctx.strokes.every((s) => s.shadowBlur === 0));

  const [outer, inner, core, highlight] = ctx.strokes.filter((_, i) => i % 2 === 0).slice(0, 4);
  assert.ok(outer.lineWidth > inner.lineWidth && inner.lineWidth > core.lineWidth && core.lineWidth > highlight.lineWidth);
  assert.ok(outer.globalAlpha < inner.globalAlpha && inner.globalAlpha < core.globalAlpha);
  // Core = 2.5 px x (1 + 0.15 x energy) on steady audio (no beat).
  const snapshot = window.ParalineSideBraids.getBraidSnapshot();
  assert.strictEqual(snapshot.beatPulse, 0);
  assert.ok(Math.abs(core.lineWidth - 2.5 * (1 + 0.15 * snapshot.level)) < 1e-9);

  // Smooth sampling: consecutive points within a subpath are <= 4px apart vertically.
  for (const s of ctx.strokes) {
    for (let i = 1; i < s.points.length; i++) {
      const dy = Math.abs(s.points[i][1] - s.points[i - 1][1]);
      assert.ok(dy <= 4 + 1e-6 || dy > 200, `step ${dy}`); // >200 = jump to the next subpath
    }
  }

  // Over/under alternates per half-wave, so each strand has front and back pieces.
  assert.ok(ctx.strokes.every((s) => s.subpaths >= 2));

  const ctxPerf = createBraidContext();
  drawBraids(ctxPerf, { time: time + 2 / 60, performanceMode: "performance" });
  assert.strictEqual(ctxPerf.strokes.length, 16);

  assert.strictEqual(ctx.globalAlpha, 1);
  assert.strictEqual(ctx.shadowBlur, 0);
});

test("multiMonitorThemes - sideBraids braidDensity and customGap control the weave", () => {
  loadTheme("sideBraids.js");
  const { getBraidLayout } = window.ParalineSideBraids;

  assert.strictEqual(getBraidLayout({ braidDensity: "sparse" }).cycles, 1);
  assert.strictEqual(getBraidLayout({ braidDensity: "medium" }).cycles, 2);
  assert.strictEqual(getBraidLayout({ braidDensity: "dense" }).cycles, 4);
  assert.strictEqual(getBraidLayout({}).cycles, 2);
  assert.strictEqual(getBraidLayout({ braidDensity: "custom", customGap: 2 }).cycles, 1);
  assert.strictEqual(getBraidLayout({ braidDensity: "custom", customGap: 7 }).cycles, 2);
  assert.strictEqual(getBraidLayout({ braidDensity: "custom", customGap: 30 }).cycles, 6);
  assert.strictEqual(getBraidLayout({ braidDensity: "custom" }).cycles, 2);
  let previous = 0;
  for (let gap = 2; gap <= 30; gap++) {
    const cycles = getBraidLayout({ braidDensity: "custom", customGap: gap }).cycles;
    assert.ok(cycles > previous);
    previous = cycles;
  }

  // Node spacing follows the screen height; amplitude scales with display size.
  assert.strictEqual(getBraidLayout({}, 1920, 1080).segment, 270);
  assert.ok(getBraidLayout({}, 3840, 2160).maxAmp > getBraidLayout({}, 1920, 1080).maxAmp * 1.9);

  // Rendered: denser braids split into more half-wave pieces.
  const subpaths = (settings) => {
    const ctx = createBraidContext();
    drawBraids(ctx, { settings });
    return ctx.strokes.reduce((sum, s) => sum + s.subpaths, 0);
  };
  const sparse = subpaths({ braidDensity: "sparse" });
  const medium = subpaths({ braidDensity: "medium" });
  const dense = subpaths({ braidDensity: "dense" });
  assert.ok(sparse < medium && medium < dense, `${sparse} ${medium} ${dense}`);
  assert.ok(subpaths({ braidDensity: "custom", customGap: 4 }) < subpaths({ braidDensity: "custom", customGap: 25 }));
});

test("multiMonitorThemes - sideBraids stays at the edge for every setting and never clips its cores", () => {
  const { getBraidLayout } = window.ParalineSideBraids;
  const configs = [
    {},
    { motionStyle: "energetic", braidDensity: "sparse", glowStrength: "strong" },
    { motionStyle: "custom", customSensitivity: 100, customSpeed: 100, braidDensity: "sparse", braidWidth: "custom", customThickness: 20, glowStrength: "custom", customGlowStrength: 100 },
    { motionStyle: "custom", customSensitivity: 100, braidDensity: "custom", customGap: 30, braidWidth: "thick" },
    { motionStyle: "energetic", braidDensity: "dense", braidWidth: "thick", glowStrength: "strong" }
  ];
  // Kicks from near-silence to full level every 0.3 s: drives beatPulse to ~1.
  const levels = [];
  for (let beat = 0; beat < 6; beat++) {
    for (let i = 0; i < 10; i++) levels.push(0.02);
    for (let i = 0; i < 8; i++) levels.push(1);
  }

  for (const settings of configs) {
    for (const performanceMode of ["quality", "balanced", "performance"]) {
      for (const size of [[1920, 1080], [1280, 720], [3840, 2160]]) {
        loadTheme("sideBraids.js");
        let maxPulse = 0;
        let time = 0;
        for (const level of levels) {
          time += 1 / 60;
          const ctx = createBraidContext();
          window.ParalineSideBraids.drawSideBraids({ context: ctx, width: size[0], height: size[1], time, smoothedLevel: level, performanceMode, settings });
          const { minEdge, maxEdge } = coreBounds(ctx);
          const label = `${JSON.stringify(settings)} ${performanceMode} ${size.join("x")}`;
          assert.ok(minEdge >= 0, `${label}: left edge ${minEdge}`);
          assert.ok(maxEdge <= size[0], `${label}: right edge ${maxEdge}`);
          maxPulse = Math.max(maxPulse, window.ParalineSideBraids.getBraidSnapshot().beatPulse);
        }
        assert.ok(maxPulse > 0.95, `beat pulse reached ${maxPulse}`);

        // The layout reserves core room for the theoretical peak (beatPulse = 1, level = 1).
        const layout = getBraidLayout(settings, size[0], size[1], performanceMode);
        assert.ok(layout.inset - layout.maxAmp - layout.coreHalfWidth >= 2 - 1e-9);
      }
    }
  }

  // The center line never moves when settings change (only with screen size).
  const variants = [
    ...configs,
    { braidDensity: "custom", customGap: 2 },
    { motionStyle: "calm" },
    { braidWidth: "thin" },
    { glowStrength: "soft" },
    { colorStyle: "custom", customColors: ["#00e5ff", "#ff2d7b", "#8ee2ff"] }
  ];
  for (const size of [[1920, 1080], [2560, 1440], [1280, 720]]) {
    const expected = getBraidLayout({}, size[0], size[1], "balanced").inset;
    for (const settings of variants) {
      for (const performanceMode of ["quality", "balanced", "performance"]) {
        assert.strictEqual(getBraidLayout(settings, size[0], size[1], performanceMode).inset, expected, `${JSON.stringify(settings)} ${performanceMode} ${size.join("x")}`);
      }
    }
  }
});

test("multiMonitorThemes - sideBraids edge suppression, colors, direction, pause, and dual layer", () => {
  loadTheme("sideBraids.js");
  let time = runBraidLevels(steadyLevels(10, 0.3));
  const allX = (ctx) => ctx.strokes.flatMap((s) => s.points.map(([x]) => x));

  const ctxNoLeft = createBraidContext();
  drawBraids(ctxNoLeft, { time: (time += 1 / 60), settings: { suppressedEdges: { left: true } } });
  assert.strictEqual(ctxNoLeft.strokes.length, 16);
  assert.ok(allX(ctxNoLeft).every((x) => x > 960));

  const ctxNoRight = createBraidContext();
  drawBraids(ctxNoRight, { time: (time += 1 / 60), settings: { suppressedEdges: { right: true } } });
  assert.strictEqual(ctxNoRight.strokes.length, 16);
  assert.ok(allX(ctxNoRight).every((x) => x < 960));

  // Center of three displays: both sides still drawn.
  const ctxCenter = createBraidContext();
  drawBraids(ctxCenter, { time: (time += 1 / 60), settings: { suppressedEdges: { left: true, right: true } } });
  assert.strictEqual(ctxCenter.strokes.length, 32);
  assert.ok(allX(ctxCenter).some((x) => x < 960) && allX(ctxCenter).some((x) => x > 960));

  // Colors
  const colorsOf = (settings) => {
    const ctx = createBraidContext();
    assert.doesNotThrow(() => drawBraids(ctx, { time: (time += 1 / 60), settings }));
    const styles = [...new Set(ctx.strokes.map((s) => s.strokeStyle))];
    assert.ok(styles.every((c) => typeof c === "string" && !c.includes("NaN") && !c.includes("undefined")));
    return styles;
  };
  assert.ok(colorsOf({}).includes(PURPLE) && colorsOf({}).includes(CYAN));
  const custom = colorsOf({ colorStyle: "custom", customColors: ["#00e5ff", "#ff2d7b", "#8ee2ff"] });
  assert.ok(custom.includes("rgb(0, 229, 255)") && custom.includes("rgb(255, 45, 123)"));
  const twoColors = colorsOf({ colorStyle: "custom", customColors: ["#00e5ff", "#ff2d7b"] });
  assert.ok(twoColors.includes("rgb(0, 229, 255)") && twoColors.includes("rgb(255, 45, 123)"));
  const oneValid = colorsOf({ colorStyle: "custom", customColors: ["#00e5ff", "nope", 42] });
  assert.ok(oneValid.includes("rgb(0, 229, 255)"));
  const invalid = colorsOf({ colorStyle: "custom", customColors: ["invalid-hex", null, 123] });
  assert.ok(invalid.includes(PURPLE));
  colorsOf({ colorStyle: "custom", customColors: undefined });
  for (const colorStyle of ["bluePurple", "redBlue", "white", "unknown"]) colorsOf({ colorStyle });

  // With music the nodes creep along the flow direction; isMirrored and
  // bottomUp each reverse it, and together they cancel out.
  const sequence = (settings) => {
    loadTheme("sideBraids.js");
    let t = 0;
    let last;
    for (let i = 0; i < 30; i++) {
      t += 1 / 60;
      last = createBraidContext();
      drawBraids(last, { time: t, smoothedLevel: 0.4, settings });
    }
    return JSON.stringify(last.drawn);
  };
  const topDown = sequence({ flowDirection: "topDown" });
  assert.strictEqual(sequence({ flowDirection: "bottomUp" }), sequence({ flowDirection: "topDown", isMirrored: true }));
  assert.notStrictEqual(sequence({ flowDirection: "bottomUp" }), topDown);
  assert.strictEqual(sequence({ flowDirection: "bottomUp", isMirrored: true }), topDown);

  // Pause freezes, clock reset continues without throwing.
  loadTheme("sideBraids.js");
  time = runBraidLevels(steadyLevels(20, 0.5), 500);
  const pausedA = createBraidContext();
  drawBraids(pausedA, { time, smoothedLevel: 0.9 });
  const pausedB = createBraidContext();
  drawBraids(pausedB, { time, smoothedLevel: 0.1 });
  assert.deepStrictEqual(pausedA.drawn, pausedB.drawn);
  const reset = createBraidContext();
  drawBraids(reset, { time: 0.25 });
  assert.ok(allX(reset).every(Number.isFinite));

  // Secondary layer: every alpha write is scaled by layer opacity.
  const target = createBraidContext();
  drawBraids(createLayerProxy(target, 0.5), { time: 0.3 });
  assert.strictEqual(target.strokes.length, 32);
  assert.ok(target.strokes.every((s) => s.globalAlpha <= 0.5 + 1e-9));
  assert.ok(target.strokes.some((s) => Math.abs(s.globalAlpha - 0.475) < 1e-9));
  assert.strictEqual(target.shadowBlur, 0);
});

test("multiMonitorThemes - sideBraids swaps faster, swells, and flashes on beats", () => {
  loadTheme("sideBraids.js");
  const snapshot = () => window.ParalineSideBraids.getBraidSnapshot();

  // Silence: slow breathing, no crossing.
  let time = runBraidLevels(new Array(120).fill(0));
  const silent = snapshot();
  assert.strictEqual(silent.activity, 0);
  assert.ok(Math.abs(silent.swapRate - 0.18) < 1e-9, `silent swap rate ${silent.swapRate}`);

  // Steady verse: full crossing at a moderate rate, no beats.
  time = runBraidLevels(steadyLevels(180, 0.25), time);
  const quiet = measureBraidAt((time += 1 / 60), 0.25);
  assert.strictEqual(quiet.beatPulse, 0);
  assert.ok(quiet.swapRate > silent.swapRate);

  // A kick drum (renderer-style smoothed rise).
  const hit = hitLevels(0.25, 0.95, 6, 0);
  time = runBraidLevels(hit.slice(0, 4), time);
  const kick = measureBraidAt((time += 1 / 60), hit[4]);
  assert.ok(kick.beatPulse > 0.7, `beat pulse ${kick.beatPulse}`);
  assert.ok(kick.swapRate > quiet.swapRate * 2.5, `swap ${quiet.swapRate} -> ${kick.swapRate}/s`);
  assert.ok(kick.amplitude > quiet.amplitude * 1.25, `amplitude ${quiet.amplitude} -> ${kick.amplitude}px`);
  assert.ok(kick.coreWidth > quiet.coreWidth * 1.2, `core ${quiet.coreWidth} -> ${kick.coreWidth}`);
  assert.ok(kick.haloWidth > quiet.haloWidth * 1.15, `halo width ${quiet.haloWidth} -> ${kick.haloWidth}`);
  assert.ok(kick.haloAlpha > quiet.haloAlpha * 1.5, `halo alpha ${quiet.haloAlpha} -> ${kick.haloAlpha}`);
  assert.ok(kick.highlightAlpha > quiet.highlightAlpha * 1.3, `hot core ${quiet.highlightAlpha} -> ${kick.highlightAlpha}`);

  // Snap: the swap phase moves much further in the 0.3 s after a kick.
  const advance = (levels) => {
    const before = snapshot().swapPhase[0];
    time = runBraidLevels(levels, time);
    const after = snapshot().swapPhase[0];
    return (((after - before) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
  };
  time = runBraidLevels(steadyLevels(120, 0.25), time);
  const quietAdvance = advance(steadyLevels(18, 0.25));
  const kickAdvance = advance([...hitLevels(0.25, 0.95, 6, 0), ...steadyLevels(12, 0.25)]);
  assert.ok(kickAdvance > quietAdvance * 2, `phase advance ${quietAdvance} -> ${kickAdvance} rad`);

  // Settles back between beats.
  time = runBraidLevels(steadyLevels(90, 0.25), time);
  const settled = measureBraidAt((time += 1 / 60), 0.25);
  assert.ok(settled.beatPulse < 0.01);
  assert.ok(Math.abs(settled.amplitude - quiet.amplitude) < quiet.amplitude * 0.1);

  // Slow swells are not beats.
  loadTheme("sideBraids.js");
  let maxPulse = 0;
  runBraidLevels(Array.from({ length: 240 }, (_, i) => 0.1 + (0.5 * i) / 240), 0, {}, "quality", () => {
    maxPulse = Math.max(maxPulse, snapshot().beatPulse);
  });
  assert.strictEqual(maxPulse, 0);

  // 120 BPM: every kick flashes, and the pulse falls back between kicks.
  loadTheme("sideBraids.js");
  time = runBraidLevels(steadyLevels(60, 0.2));
  const peaks = [];
  const troughs = [];
  for (let beat = 0; beat < 8; beat++) {
    let peak = 0;
    let trough = 1;
    time = runBraidLevels([...hitLevels(0.2, 0.9, 4, 26)], time, {}, "quality", () => {
      const pulse = snapshot().beatPulse;
      peak = Math.max(peak, pulse);
      trough = pulse;
    });
    peaks.push(peak);
    troughs.push(trough);
  }
  assert.ok(peaks.every((p) => p > 0.6), `kick peaks ${peaks.map((p) => p.toFixed(2))}`);
  assert.ok(troughs.every((t) => t < 0.3), `between kicks ${troughs.map((t) => t.toFixed(2))}`);
});

// --- Snow Particles ---

// Records every fill with its globalAlpha and style, plus radial gradient geometry.
function createSnowContext() {
  const ctx = createRecordingContext();
  ctx.fills = [];
  ctx.radials = [];
  ctx.createRadialGradient = (x0, y0, r0, x1, y1, r1) => {
    const gradient = { x: x1, y: y1, r: r1, stops: [], addColorStop(p, c) { this.stops.push([p, c]); } };
    ctx.radials.push(gradient);
    return gradient;
  };
  ctx.fill = function fill() {
    this.fills.push({ globalAlpha: this.globalAlpha, fillStyle: this.fillStyle });
  };
  return ctx;
}

function drawSnow(ctx, overrides = {}) {
  window.ParalineSnowBubbleParticles.drawSnowBubbleParticles({
    context: ctx,
    width: 1920,
    height: 1080,
    time: 1.0,
    smoothedLevel: 0.3,
    performanceMode: "quality",
    ...overrides,
    settings: {
      fallArea: "middle",
      density: "medium",
      motionStyle: "balanced",
      glowStrength: "medium",
      particleSize: "medium",
      suppressedEdges: { left: false, right: false, top: false, bottom: false },
      ...(overrides.settings || {})
    }
  });
}

function runSnowFrames(frames, { settings = {}, level = 0.3, startTime = 0, performanceMode = "quality" } = {}) {
  let time = startTime;
  for (let i = 0; i < frames; i++) {
    time += 1 / 60;
    drawSnow(createSnowContext(), { time, smoothedLevel: level, settings, performanceMode });
  }
  return time;
}

test("multiMonitorThemes - snowBubbleParticles pre-populates soft radial bokeh across depth layers", () => {
  loadTheme("snowBubbleParticles.js");
  const { getSnowSnapshot } = window.ParalineSnowBubbleParticles;

  const ctx = createSnowContext();
  drawSnow(ctx, { time: 0.016 });
  const snapshot = getSnowSnapshot();

  // Visible on frame 1: 75% of the medium cap (100 at 1920px) is pre-populated.
  assert.ok(snapshot.count >= 70, `count ${snapshot.count}`);
  assert.strictEqual(ctx.radials.length, ctx.fills.length - 1, "one radial gradient per flake + aurora");
  assert.ok(ctx.radials.length >= 60);

  const byDepth = [0, 1, 2].map((d) => snapshot.flakes.filter((f) => f.depth === d).length / snapshot.count);
  assert.ok(byDepth[0] > 0.2 && byDepth[0] < 0.5, `background ${byDepth[0]}`);
  assert.ok(byDepth[1] > 0.35 && byDepth[1] < 0.65, `midground ${byDepth[1]}`);
  assert.ok(byDepth[2] > 0.04 && byDepth[2] < 0.26, `foreground ${byDepth[2]}`);

  // White core -> colored halo at 35% -> transparent, with opacity in globalAlpha.
  for (const gradient of ctx.radials) {
    assert.strictEqual(gradient.stops.length, 3);
    assert.deepStrictEqual(gradient.stops[0], [0, "rgba(255, 255, 255, 1)"]);
    assert.strictEqual(gradient.stops[1][0], 0.35);
    assert.ok(gradient.stops[1][1].endsWith(", 0.55)"));
    assert.strictEqual(gradient.stops[2][0], 1);
    assert.ok(gradient.stops[2][1].endsWith(", 0)"));
  }
  const flakeFills = ctx.fills.slice(1);
  assert.ok(flakeFills.every((f) => f.globalAlpha > 0 && f.globalAlpha <= 1));

  // Winter palette: mostly cyan-blue with rose-pink accents.
  const halos = ctx.radials.map((g) => g.stops[1][1]);
  const cyan = halos.filter((c) => c.startsWith("rgba(34, 211, 238,")).length;
  const rose = halos.filter((c) => c.startsWith("rgba(244, 63, 94,")).length;
  assert.strictEqual(cyan + rose, halos.length);
  assert.ok(cyan > rose && rose > 0);

  // Foreground bokeh is larger than background flakes.
  const radii = ctx.radials.map((g) => g.r);
  assert.ok(Math.max(...radii) > Math.min(...radii) * 3);
  assert.ok(Math.max(...radii) > 9);

  assert.strictEqual(ctx.globalAlpha, 1);
  assert.strictEqual(ctx.shadowBlur, 0);
});

test("multiMonitorThemes - snowBubbleParticles top aurora breathes with audio", () => {
  const auroraAt = (level) => {
    loadTheme("snowBubbleParticles.js");
    const time = runSnowFrames(60, { level });
    const ctx = createSnowContext();
    drawSnow(ctx, { time: time + 1 / 60, smoothedLevel: level });
    const gradient = ctx.gradients[0];
    const rect = ctx.drawn.find((cmd) => cmd[0] === "rect");
    return { ctx, gradient, rect, alpha: ctx.fills[0].globalAlpha };
  };

  const quiet = auroraAt(0);
  assert.ok(quiet.gradient && quiet.gradient.x1 === 0 && quiet.gradient.y1 === 0 && quiet.gradient.x2 === 0);
  assert.ok(quiet.gradient.y2 > 200 && quiet.gradient.y2 < 400);
  assert.ok(quiet.gradient.stops[0][1].startsWith("rgba(244, 63, 94,"));
  assert.ok(quiet.gradient.stops[1][1].startsWith("rgba(34, 211, 238,"));
  assert.ok(quiet.gradient.stops[2][1].endsWith(", 0)"));
  assert.deepStrictEqual(quiet.rect.slice(1, 4), [0, 0, 1920]);
  assert.strictEqual(quiet.ctx.fills[0].fillStyle, quiet.gradient);

  const loud = auroraAt(1);
  assert.ok(loud.alpha > quiet.alpha * 2, `${quiet.alpha} -> ${loud.alpha}`);
  assert.ok(loud.alpha <= 0.35);
});

test("multiMonitorThemes - snowBubbleParticles fallArea melt depth, melt bounds, and seam suppression", () => {
  const { width, height } = { width: 1920, height: 1080 };

  loadTheme("snowBubbleParticles.js");
  runSnowFrames(240, { settings: { fallArea: "middle" } });
  let snapshot = window.ParalineSnowBubbleParticles.getSnowSnapshot();
  assert.ok(snapshot.flakes.every((f) => f.limitY >= height * 0.15 - 1e-9 && f.limitY <= height * 0.42 + 1e-9));
  assert.ok(snapshot.flakes.every((f) => f.y <= f.limitY), "flakes melt before passing their limit");
  const center = snapshot.flakes.filter((f) => Math.abs(f.x - width / 2) < width * 0.06);
  const sides = snapshot.flakes.filter((f) => Math.abs(f.x - width / 2) > width * 0.14);
  const avg = (list) => list.reduce((s, f) => s + f.limitY, 0) / list.length;
  assert.ok(center.length && sides.length);
  assert.ok(avg(center) > avg(sides) + height * 0.05, "middle mode arches deepest at the center");
  assert.ok(snapshot.flakes.every((f) => Math.abs(f.x - width / 2) < width * 0.35));

  loadTheme("snowBubbleParticles.js");
  runSnowFrames(240, { settings: { fallArea: "fullWidth" } });
  snapshot = window.ParalineSnowBubbleParticles.getSnowSnapshot();
  assert.ok(snapshot.flakes.every((f) => f.limitY >= height * 0.24 - 1e-9 && f.limitY <= height * 0.4 + 1e-9));
  const xs = snapshot.flakes.map((f) => f.x);
  assert.ok(Math.min(...xs) < width * 0.15 && Math.max(...xs) > width * 0.85, "curtain spans the full width");

  // Bottom display of a vertical stack: top seam suppressed, nothing drawn.
  const ctxSuppressed = createSnowContext();
  drawSnow(ctxSuppressed, { settings: { suppressedEdges: { top: true } } });
  assert.strictEqual(ctxSuppressed.drawn.length, 0);
  assert.strictEqual(ctxSuppressed.fills.length, 0);

  for (const size of [[0, 1080], [1920, 0], [-5, 100]]) {
    const ctx = createSnowContext();
    assert.doesNotThrow(() => drawSnow(ctx, { width: size[0], height: size[1] }));
    assert.strictEqual(ctx.fills.length, 0);
  }
});

test("multiMonitorThemes - snowBubbleParticles custom colors and custom sliders", () => {
  const firstFrame = (settings, performanceMode = "quality") => {
    loadTheme("snowBubbleParticles.js");
    const ctx = createSnowContext();
    assert.doesNotThrow(() => drawSnow(ctx, { time: 0.016, settings, performanceMode }));
    return ctx;
  };
  const halos = (ctx) => [...new Set(ctx.radials.map((g) => g.stops[1][1]))];

  for (const customColors of [["invalid-hex", null, 123], [], "nope", undefined]) {
    const result = halos(firstFrame({ customColors }));
    assert.ok(result.every((c) => c.startsWith("rgba(34, 211, 238,") || c.startsWith("rgba(244, 63, 94,")), JSON.stringify(customColors));
  }

  const custom = halos(firstFrame({ customColors: ["#ff8800", "#00ff88", "#8800ff"] }));
  assert.deepStrictEqual(custom.sort(), ["rgba(0, 255, 136, 0.55)", "rgba(136, 0, 255, 0.55)", "rgba(255, 136, 0, 0.55)"]);
  const partial = halos(firstFrame({ customColors: ["#ff8800", "bad!", 5] }));
  assert.deepStrictEqual(partial, ["rgba(255, 136, 0, 0.55)"]);

  // density: custom gap (lower gap = denser)
  const count = (settings) => {
    firstFrame(settings);
    return window.ParalineSnowBubbleParticles.getSnowSnapshot().count;
  };
  assert.ok(count({ density: "custom", customGap: 3 }) > count({ density: "custom", customGap: 25 }));
  assert.ok(count({ density: "high" }) > count({ density: "medium" }) && count({ density: "medium" }) > count({ density: "low" }));
  assert.ok(count({ fallArea: "fullWidth" }) > count({ fallArea: "middle" }));

  // particleSize: custom thickness and presets
  const maxRadius = (settings) => Math.max(...firstFrame(settings).radials.map((g) => g.r));
  assert.ok(maxRadius({ particleSize: "custom", customThickness: 12 }) > maxRadius({ particleSize: "custom", customThickness: 2 }) * 3);
  assert.ok(maxRadius({ particleSize: "large" }) > maxRadius({ particleSize: "medium" }));
  assert.ok(maxRadius({ particleSize: "medium" }) > maxRadius({ particleSize: "small" }));
  assert.ok(Math.abs(maxRadius({ particleSize: "custom", customThickness: 4 }) - maxRadius({ particleSize: "medium" })) < 1e-9);

  // glowStrength: custom glow strength (30 == medium)
  assert.ok(maxRadius({ glowStrength: "custom", customGlowStrength: 90 }) > maxRadius({ glowStrength: "custom", customGlowStrength: 10 }));
  assert.ok(Math.abs(maxRadius({ glowStrength: "custom", customGlowStrength: 30 }) - maxRadius({ glowStrength: "medium" })) < 1e-9);

  // motionStyle: custom speed makes flakes fall faster
  const avgFall = (settings) => {
    loadTheme("snowBubbleParticles.js");
    runSnowFrames(1, { settings });
    const before = new Map(window.ParalineSnowBubbleParticles.getSnowSnapshot().flakes.map((f, i) => [i, f.y]));
    runSnowFrames(10, { settings, startTime: 1 / 60 });
    const after = window.ParalineSnowBubbleParticles.getSnowSnapshot().flakes.slice(0, 20);
    return after.reduce((s, f, i) => s + (f.y - before.get(i)), 0) / after.length;
  };
  assert.ok(avgFall({ motionStyle: "custom", customSpeed: 90 }) > avgFall({ motionStyle: "custom", customSpeed: 10 }) * 2);
  assert.ok(avgFall({ motionStyle: "energetic" }) > avgFall({ motionStyle: "calm" }));
  const { getSnowBubbleAudioMultiplier } = window.ParalineSnowBubbleParticles;
  assert.ok(getSnowBubbleAudioMultiplier({ motionStyle: "custom", customSensitivity: 90 }) > getSnowBubbleAudioMultiplier({ motionStyle: "custom", customSensitivity: 10 }));
  assert.strictEqual(getSnowBubbleAudioMultiplier({ motionStyle: "custom", customSensitivity: 30 }), getSnowBubbleAudioMultiplier({ motionStyle: "balanced" }));

  // performance mode: two-step circles (halo + white core), no gradients for flakes
  const perf = firstFrame({}, "performance");
  assert.strictEqual(perf.radials.length, 0);
  const flakeFills = perf.fills.slice(1);
  assert.strictEqual(flakeFills.length % 2, 0);
  assert.ok(flakeFills.filter((_, i) => i % 2 === 1).every((f) => f.fillStyle === "rgb(255, 255, 255)"));
  assert.ok(perf.strokes.length === 0 && perf.shadowBlur === 0);
});

test("multiMonitorThemes - snowBubbleParticles pause, clock reset, and dual-layer opacity", () => {
  loadTheme("snowBubbleParticles.js");
  const { getSnowSnapshot } = window.ParalineSnowBubbleParticles;

  const time = runSnowFrames(90, { level: 0.5, startTime: 100 });
  const pausedA = createSnowContext();
  drawSnow(pausedA, { time, smoothedLevel: 1 });
  const snapA = getSnowSnapshot();
  const pausedB = createSnowContext();
  drawSnow(pausedB, { time, smoothedLevel: 0 });
  assert.deepStrictEqual(getSnowSnapshot(), snapA);
  assert.deepStrictEqual(pausedA.fills.map((f) => f.globalAlpha), pausedB.fills.map((f) => f.globalAlpha));
  assert.deepStrictEqual(pausedA.drawn, pausedB.drawn);

  // Clock reset: keeps the current snow and advances one small step.
  drawSnow(createSnowContext(), { time: 0.5 });
  const afterReset = getSnowSnapshot();
  assert.ok(afterReset.count >= snapA.count - 2);
  const moved = afterReset.flakes.slice(0, 10).map((f, i) => f.y - snapA.flakes[i].y);
  assert.ok(moved.every((dy) => dy > 0 && dy < 5), JSON.stringify(moved));

  // Dual theme: identical frames, direct vs. through a 0.5 layer-opacity proxy.
  loadTheme("snowBubbleParticles.js");
  const direct = createSnowContext();
  drawSnow(direct, { time: 0.016 });
  loadTheme("snowBubbleParticles.js");
  const target = createSnowContext();
  drawSnow(createLayerProxy(target, 0.5), { time: 0.016 });
  assert.strictEqual(target.fills.length, direct.fills.length);
  target.fills.forEach((f, i) => {
    assert.ok(Math.abs(f.globalAlpha - direct.fills[i].globalAlpha * 0.5) < 1e-9);
  });
  // Gradient stops stay normalized so only globalAlpha carries opacity.
  assert.deepStrictEqual(target.radials[0].stops[0], [0, "rgba(255, 255, 255, 1)"]);
  assert.strictEqual(target.shadowBlur, 0);
});
