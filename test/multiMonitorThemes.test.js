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

  // 101 bars per side at 1080p, each drawn with 3 layered glow passes in the
  // default balanced mode (2 halos + core): 303 roundRects per side.
  const PER_SIDE = 101 * 3;
  const sidesOf = (ctx) => ({
    left: ctx.drawn.some((cmd) => cmd[0] === "roundRect" && cmd[1] < 960),
    right: ctx.drawn.some((cmd) => cmd[0] === "roundRect" && cmd[1] > 960)
  });

  // Single monitor: draws both left and right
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
  assert.strictEqual(ctxSingle.drawn.length, PER_SIDE * 2);
  assert.deepStrictEqual(sidesOf(ctxSingle), { left: true, right: true });

  // Dual monitor - Left: draws only left edge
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
  assert.strictEqual(ctxLeft.drawn.length, PER_SIDE);
  assert.deepStrictEqual(sidesOf(ctxLeft), { left: true, right: false });

  // Dual monitor - Right: draws only right edge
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
  assert.strictEqual(ctxRight.drawn.length, PER_SIDE);
  assert.deepStrictEqual(sidesOf(ctxRight), { left: false, right: true });

  // 3-monitor setup - Center: both suppressed. Should NOT vanish: both sides drawn!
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
  assert.strictEqual(ctxCenter.drawn.length, PER_SIDE * 2);
  assert.deepStrictEqual(sidesOf(ctxCenter), { left: true, right: true });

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

test("multiMonitorThemes - ambientWave glowStrength, opacity scaling, and edge suppression", () => {
  loadTheme("ambientWave.js");
  const {
    getAmbientGlowScale,
    getAmbientOpacityScale,
    drawAmbientWave
  } = window.ParalineAmbientWave;

  assert.ok(getAmbientGlowScale({ glowStrength: "soft" }) < getAmbientGlowScale({ glowStrength: "medium" }));
  assert.ok(getAmbientGlowScale({ glowStrength: "medium" }) < getAmbientGlowScale({ glowStrength: "strong" }));
  assert.strictEqual(getAmbientGlowScale({ glowStrength: "custom", customGlowStrength: 30 }), getAmbientGlowScale({ glowStrength: "medium" }));
  assert.ok(getAmbientGlowScale({ glowStrength: "custom", customGlowStrength: 10 }) < getAmbientGlowScale({ glowStrength: "custom", customGlowStrength: 80 }));

  assert.ok(getAmbientOpacityScale({ opacity: "subtle" }) < getAmbientOpacityScale({ opacity: "medium" }));
  assert.ok(getAmbientOpacityScale({ opacity: "medium" }) < getAmbientOpacityScale({ opacity: "high" }));
  assert.strictEqual(getAmbientOpacityScale({ opacity: "custom", customOpacity: 60 }), getAmbientOpacityScale({ opacity: "medium" }));
  assert.ok(getAmbientOpacityScale({ opacity: "custom", customOpacity: 15 }) < getAmbientOpacityScale({ opacity: "custom", customOpacity: 95 }));

  const recordStrokes = (settings) => {
    const strokes = [];
    const ctx = {
      ...createMockContext(),
      globalAlpha: 1,
      shadowBlur: 0,
      shadowColor: "transparent",
      fillRect() {},
      clip() {},
      stroke() {
        strokes.push({ globalAlpha: this.globalAlpha, shadowBlur: this.shadowBlur });
      }
    };
    drawAmbientWave({
      context: ctx,
      width: 1280,
      height: 720,
      time: 2.0,
      smoothedLevel: 0.4,
      latestSource: "helper",
      edgeGradient: "rgba(0,0,0,0)",
      settings,
      performanceMode: "quality"
    });
    return { ctx, strokes };
  };

  const lowOpacity = recordStrokes({ edgeMode: "bottom", opacity: "custom", customOpacity: 20, glowStrength: "medium" });
  const highOpacity = recordStrokes({ edgeMode: "bottom", opacity: "custom", customOpacity: 90, glowStrength: "medium" });
  assert.ok(lowOpacity.strokes.length >= 2 && highOpacity.strokes.length >= 2);
  assert.ok(lowOpacity.strokes[1].globalAlpha < highOpacity.strokes[1].globalAlpha);
  assert.strictEqual(lowOpacity.ctx.shadowBlur, 0);
  assert.strictEqual(lowOpacity.ctx.globalAlpha, 1);

  const lowGlow = recordStrokes({ edgeMode: "bottom", glowStrength: "custom", customGlowStrength: 5 });
  const highGlow = recordStrokes({ edgeMode: "bottom", glowStrength: "custom", customGlowStrength: 90 });
  assert.ok(lowGlow.strokes[1].shadowBlur < highGlow.strokes[1].shadowBlur);

  const suppressed = recordStrokes({ edgeMode: "both", suppressedEdges: { top: true, bottom: true } });
  assert.strictEqual(suppressed.strokes.length, 0);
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

// --- Edge Crystals ---

function drawCrystals(ctx, overrides = {}) {
  window.ParalineEdgeCrystals.drawEdgeCrystals({
    context: ctx,
    width: 1920,
    height: 1080,
    time: 1.0,
    smoothedLevel: 0.3,
    performanceMode: "quality",
    ...overrides,
    settings: {
      flutterStyle: "balanced",
      density: "medium",
      glowStrength: "medium",
      colorStyle: "blue",
      edgeMode: "both",
      suppressedEdges: { left: false, right: false, top: false, bottom: false },
      ...(overrides.settings || {})
    }
  });
}

// Feeds one frame per entry ({ level, bands }) at 60 FPS; returns the last time.
function runCrystalFrames(frames, startTime = 0, settings = {}) {
  let time = startTime;
  for (const frame of frames) {
    time += 1 / 60;
    drawCrystals(createMockContext(), { time, smoothedLevel: frame.level, audioBands: frame.bands, settings });
  }
  return time;
}

function steadyCrystalFrames(count, level, bands = { bass: level, mids: level, highs: level }) {
  return Array.from({ length: count }, (_, i) => {
    const wobble = 0.01 * Math.sin(i * 0.7);
    return {
      level: level + wobble,
      bands: { bass: bands.bass + wobble, mids: bands.mids + wobble, highs: bands.highs + wobble }
    };
  });
}

// Measures a frame: lit shards, longest shard, glow, and diamond tips.
function measureCrystals(ctx) {
  const passes = ctx.strokes;
  const cores = passes.filter((s) => s.lineWidth > 1.5 && s.lineWidth < 4);
  const halos = passes.filter((s) => s.lineWidth >= 4);
  const tips = passes.filter((s) => s.lineWidth <= 1.5);
  const segments = edgeSegments(ctx);
  const lengths = segments.map(([x1, y1, x2, y2]) => Math.hypot(x2 - x1, y2 - y1));
  return {
    cores: cores.length,
    tips: tips.length,
    maxLength: Math.max(0, ...lengths),
    meanLength: lengths.reduce((s, l) => s + l, 0) / Math.max(1, lengths.length),
    maxHaloAlpha: Math.max(0, ...halos.map((s) => s.globalAlpha)),
    maxHaloWidth: Math.max(0, ...halos.map((s) => s.lineWidth)),
    xs: segments.flatMap(([x1, , x2]) => [x1, x2])
  };
}

function measureCrystalsAt(time, frame, settings = {}, performanceMode = "quality") {
  const ctx = createRecordingContext();
  drawCrystals(ctx, { time, smoothedLevel: frame.level, audioBands: frame.bands, settings, performanceMode });
  return { ...measureCrystals(ctx), ctx };
}

test("multiMonitorThemes - edgeCrystals draws layered vector glow without shadowBlur", () => {
  loadTheme("edgeCrystals.js");
  const time = runCrystalFrames(steadyCrystalFrames(60, 0.3));

  const ctx = createRecordingContext();
  drawCrystals(ctx, { time: time + 1 / 60, smoothedLevel: 0.3, audioBands: { bass: 0.3, mids: 0.3, highs: 0 } });
  assert.ok(ctx.strokes.length > 0);
  assert.ok(ctx.strokes.every((s) => s.shadowBlur === 0));
  assert.strictEqual(ctx.globalAlpha, 1);
  assert.strictEqual(ctx.shadowBlur, 0);

  // Quality: outer 6x at 0.35, inner 3x at 0.65, core at 1.0 (alpha relative to the shard opacity).
  const core = 2.2;
  const [outer, inner, crisp] = ctx.strokes;
  assert.ok(Math.abs(outer.lineWidth - core * 6) < 1e-9, `outer ${outer.lineWidth}`);
  assert.ok(Math.abs(inner.lineWidth - core * 3) < 1e-9, `inner ${inner.lineWidth}`);
  assert.ok(Math.abs(crisp.lineWidth - core) < 1e-9, `core ${crisp.lineWidth}`);
  assert.ok(Math.abs(outer.globalAlpha / crisp.globalAlpha - 0.35) < 1e-9);
  assert.ok(Math.abs(inner.globalAlpha / crisp.globalAlpha - 0.65) < 1e-9);
  assert.strictEqual(ctx.strokes.length % 3, 0, "three passes per shard (no diamond tips without highs)");

  // Performance: halo + core; desktop shards are longer than the preview's ~10-32 px.
  const perf = createRecordingContext();
  drawCrystals(perf, { time: time + 2 / 60, smoothedLevel: 0.3, audioBands: { bass: 0.3, mids: 0.3, highs: 0 }, performanceMode: "performance" });
  assert.strictEqual(perf.strokes.length % 2, 0);
  assert.ok(measureCrystals(ctx).maxLength > 32, `longest shard ${measureCrystals(ctx).maxLength}px`);

  // Glow strength widens and brightens the halos.
  const halo = (settings) => {
    const c = createRecordingContext();
    drawCrystals(c, { time: time + 3 / 60, smoothedLevel: 0.3, audioBands: { bass: 0.3, mids: 0.3, highs: 0 }, settings });
    return { width: c.strokes[0].lineWidth, alpha: c.strokes[0].globalAlpha / c.strokes[2].globalAlpha };
  };
  const soft = halo({ glowStrength: "soft" });
  const strong = halo({ glowStrength: "strong" });
  const customMid = halo({ glowStrength: "custom", customGlowStrength: 30 });
  const medium = halo({});
  assert.ok(soft.width < medium.width && medium.width < strong.width);
  assert.ok(soft.alpha < medium.alpha && medium.alpha < strong.alpha);
  assert.ok(Math.abs(customMid.width - medium.width) < 1e-9 && Math.abs(customMid.alpha - medium.alpha) < 1e-9);
  assert.ok(halo({ glowStrength: "custom", customGlowStrength: 90 }).alpha > halo({ glowStrength: "custom", customGlowStrength: 10 }).alpha);
});

test("multiMonitorThemes - edgeCrystals highs ignite flicker and diamond tips", () => {
  loadTheme("edgeCrystals.js");
  const dark = { bass: 0.25, mids: 0.25, highs: 0 };
  let time = runCrystalFrames(steadyCrystalFrames(90, 0.25, dark));
  const noHighs = measureCrystalsAt((time += 1 / 60), { level: 0.25, bands: dark });
  assert.strictEqual(noHighs.tips, 0, "no diamond tips without highs");

  // Bright cymbals: same overall level, strong highs.
  const bright = { bass: 0.25, mids: 0.25, highs: 0.7 };
  time = runCrystalFrames(steadyCrystalFrames(30, 0.25, bright), time);
  const withHighs = measureCrystalsAt((time += 1 / 60), { level: 0.25, bands: bright });
  assert.ok(withHighs.tips >= 5, `diamond tips ${withHighs.tips}`);
  assert.ok(withHighs.cores > noHighs.cores, `lit shards ${noHighs.cores} -> ${withHighs.cores}`);
  const tipColors = withHighs.ctx.strokes.filter((s) => s.lineWidth <= 1.5).map((s) => s.strokeStyle);
  assert.ok(tipColors.every((c) => c.startsWith("rgba(") && c.endsWith(", 1)")));

  // A hi-hat transient flashes a sparkle that decays within ~0.3 s.
  loadTheme("edgeCrystals.js");
  time = runCrystalFrames(steadyCrystalFrames(90, 0.25, { bass: 0.25, mids: 0.25, highs: 0.1 }));
  time = runCrystalFrames([{ level: 0.25, bands: { bass: 0.25, mids: 0.25, highs: 0.45 } }], time);
  const flash = window.ParalineEdgeCrystals.getCrystalSnapshot().sparkle;
  assert.ok(flash > 0.5, `sparkle ${flash}`);
  time = runCrystalFrames(steadyCrystalFrames(20, 0.25, { bass: 0.25, mids: 0.25, highs: 0.1 }), time);
  assert.ok(window.ParalineEdgeCrystals.getCrystalSnapshot().sparkle < 0.15);
});

test("multiMonitorThemes - edgeCrystals bass kicks burst outward and surge the glow", () => {
  loadTheme("edgeCrystals.js");
  const quietBands = { bass: 0.2, mids: 0.2, highs: 0.05 };
  let time = runCrystalFrames(steadyCrystalFrames(120, 0.2, quietBands));
  const quiet = measureCrystalsAt((time += 1 / 60), { level: 0.2, bands: quietBands });
  assert.strictEqual(window.ParalineEdgeCrystals.getCrystalSnapshot().beatPulse, 0);

  // Kick: bass jumps; overall level only moves a little.
  let bass = 0.2;
  for (let i = 0; i < 4; i++) {
    bass += (0.95 - bass) * 0.35;
    time = runCrystalFrames([{ level: 0.24, bands: { bass, mids: 0.2, highs: 0.05 } }], time);
  }
  const kick = measureCrystalsAt((time += 1 / 60), { level: 0.24, bands: { bass: 0.95, mids: 0.2, highs: 0.05 } });
  const pulse = window.ParalineEdgeCrystals.getCrystalSnapshot().beatPulse;
  assert.ok(pulse > 0.7, `beat pulse ${pulse}`);
  assert.ok(kick.meanLength > quiet.meanLength * 1.4, `burst ${quiet.meanLength} -> ${kick.meanLength}px`);
  assert.ok(kick.maxHaloWidth > quiet.maxHaloWidth * 1.2, `halo width ${quiet.maxHaloWidth} -> ${kick.maxHaloWidth}`);
  assert.ok(kick.maxHaloAlpha > quiet.maxHaloAlpha * 1.3, `halo alpha ${quiet.maxHaloAlpha} -> ${kick.maxHaloAlpha}`);

  // Settles back after the kick.
  time = runCrystalFrames(steadyCrystalFrames(60, 0.2, quietBands), time);
  assert.ok(window.ParalineEdgeCrystals.getCrystalSnapshot().beatPulse < 0.01);

  // Steady bass and slow swells are not kicks.
  loadTheme("edgeCrystals.js");
  let maxPulse = 0;
  let t = 0;
  for (let i = 0; i < 240; i++) {
    t += 1 / 60;
    const level = 0.1 + (0.5 * i) / 240;
    drawCrystals(createMockContext(), { time: t, smoothedLevel: level, audioBands: { bass: level, mids: level, highs: level } });
    maxPulse = Math.max(maxPulse, window.ParalineEdgeCrystals.getCrystalSnapshot().beatPulse);
  }
  assert.strictEqual(maxPulse, 0);

  // Without audioBands the theme falls back to smoothedLevel for every band.
  loadTheme("edgeCrystals.js");
  t = 0;
  for (let i = 0; i < 60; i++) {
    t += 1 / 60;
    assert.doesNotThrow(() => drawCrystals(createMockContext(), { time: t, smoothedLevel: 0.4 }));
  }
  const fallback = window.ParalineEdgeCrystals.getCrystalSnapshot();
  assert.ok(Math.abs(fallback.bass - 0.4) < 0.01 && Math.abs(fallback.highs - 0.4) < 0.01);
  assert.doesNotThrow(() => drawCrystals(createMockContext(), { time: t + 1 / 60, smoothedLevel: 0.4, audioBands: { bass: NaN } }));
});

test("multiMonitorThemes - edgeCrystals edgeMode, suppressedEdges, density, and colors", () => {
  loadTheme("edgeCrystals.js");
  let time = runCrystalFrames(steadyCrystalFrames(30, 0.35));
  const sides = (settings) => {
    const m = measureCrystalsAt((time += 1 / 60), { level: 0.35, bands: { bass: 0.35, mids: 0.35, highs: 0.35 } }, settings);
    return { left: m.xs.some((x) => x < 960), right: m.xs.some((x) => x > 960), m };
  };

  assert.deepStrictEqual((({ left, right }) => ({ left, right }))(sides({})), { left: true, right: true });
  assert.deepStrictEqual((({ left, right }) => ({ left, right }))(sides({ edgeMode: "left" })), { left: true, right: false });
  assert.deepStrictEqual((({ left, right }) => ({ left, right }))(sides({ edgeMode: "right" })), { left: false, right: true });
  assert.deepStrictEqual((({ left, right }) => ({ left, right }))(sides({ suppressedEdges: { left: true } })), { left: false, right: true });
  assert.deepStrictEqual((({ left, right }) => ({ left, right }))(sides({ suppressedEdges: { right: true } })), { left: true, right: false });
  // Center of three displays: both sides still drawn.
  assert.deepStrictEqual((({ left, right }) => ({ left, right }))(sides({ suppressedEdges: { left: true, right: true } })), { left: true, right: true });

  // Shards hug the edges.
  const all = sides({}).m.xs;
  assert.ok(all.every((x) => x < 300 || x > 1620), "shards stay near the edges");

  // Density: presets and customGap, scaled with screen height.
  const count = (settings, height = 1080) => {
    loadTheme("edgeCrystals.js");
    drawCrystals(createMockContext(), { height, settings });
    return window.ParalineEdgeCrystals.getCrystalSnapshot().strokeCount / 2;
  };
  assert.strictEqual(count({ density: "low" }), 18);
  assert.strictEqual(count({ density: "medium" }), 28);
  assert.strictEqual(count({ density: "high" }), 38);
  assert.ok(count({ density: "custom", customGap: 4 }) > count({ density: "custom", customGap: 25 }));
  assert.strictEqual(count({ density: "medium" }, 2160), 56);

  // Colors: presets, custom palettes, and invalid input never break drawing.
  loadTheme("edgeCrystals.js");
  time = runCrystalFrames(steadyCrystalFrames(30, 0.35));
  const colorsOf = (settings) => {
    const ctx = createRecordingContext();
    assert.doesNotThrow(() => drawCrystals(ctx, { time: (time += 1 / 60), smoothedLevel: 0.35, audioBands: { bass: 0.35, mids: 0.35, highs: 0.35 }, settings }));
    const styles = [...new Set(ctx.strokes.map((s) => s.strokeStyle))];
    assert.ok(styles.length > 0 && styles.every((c) => typeof c === "string" && !c.includes("NaN") && !c.includes("undefined")));
    return styles;
  };
  const custom = colorsOf({ colorStyle: "custom", customColors: ["#ff8800", "#00ff88", "#8800ff"] });
  assert.ok(custom.some((c) => c.startsWith("rgba(255, 136, 0,")));
  const invalid = colorsOf({ colorStyle: "custom", customColors: ["invalid-hex", null, 123] });
  assert.ok(invalid.some((c) => c.startsWith("rgba(108, 194, 255,") || c.startsWith("rgba(54, 126, 235,")));
  colorsOf({ colorStyle: "custom", customColors: undefined });
  for (const colorStyle of ["blue", "purple", "red", "white", "unknown"]) colorsOf({ colorStyle });
});

test("multiMonitorThemes - edgeCrystals pause freeze, clock reset, and dual-layer opacity", () => {
  loadTheme("edgeCrystals.js");
  const time = runCrystalFrames(steadyCrystalFrames(60, 0.4), 200);

  // Paused clock: identical frames regardless of the incoming audio.
  const frozen = JSON.stringify(window.ParalineEdgeCrystals.getCrystalSnapshot());
  const a = createRecordingContext();
  drawCrystals(a, { time, smoothedLevel: 0.9, audioBands: { bass: 1, mids: 1, highs: 1 } });
  const b = createRecordingContext();
  drawCrystals(b, { time, smoothedLevel: 0, audioBands: { bass: 0, mids: 0, highs: 0 } });
  assert.deepStrictEqual(a.drawn, b.drawn);
  assert.strictEqual(JSON.stringify(window.ParalineEdgeCrystals.getCrystalSnapshot()), frozen);

  // Clock reset: advances one small step instead of jumping.
  const before = window.ParalineEdgeCrystals.getCrystalSnapshot().simTime;
  drawCrystals(createMockContext(), { time: 0.5, smoothedLevel: 0.4 });
  const after = window.ParalineEdgeCrystals.getCrystalSnapshot().simTime;
  assert.ok(after > before && after - before < 0.05);

  // Dual theme: the same frame through a 0.5 layer-opacity proxy has exactly half the alpha.
  loadTheme("edgeCrystals.js");
  const direct = createRecordingContext();
  drawCrystals(direct, { time: 0.016, smoothedLevel: 0.4, audioBands: { bass: 0.4, mids: 0.4, highs: 0.5 } });
  loadTheme("edgeCrystals.js");
  const target = createRecordingContext();
  drawCrystals(createLayerProxy(target, 0.5), { time: 0.016, smoothedLevel: 0.4, audioBands: { bass: 0.4, mids: 0.4, highs: 0.5 } });
  assert.strictEqual(target.strokes.length, direct.strokes.length);
  target.strokes.forEach((s, i) => {
    assert.ok(Math.abs(s.globalAlpha - direct.strokes[i].globalAlpha * 0.5) < 1e-9);
  });
  assert.strictEqual(target.shadowBlur, 0);
});

// --- Side Bars (v3.0) ---

// Records each fill with its globalAlpha and the roundRects in its path.
function createBarsContext() {
  const ctx = createRecordingContext();
  ctx.fills = [];
  let rects = [];
  ctx.beginPath = function beginPath() { rects = []; };
  ctx.roundRect = function roundRect(x, y, w, h) { this.drawn.push(["roundRect", x, y, w, h]); rects.push([x, y, w, h]); };
  ctx.fill = function fill() { this.fills.push({ globalAlpha: this.globalAlpha, fillStyle: this.fillStyle, rects, shadowBlur: this.shadowBlur }); };
  return ctx;
}

function drawBars(ctx, overrides = {}) {
  window.ParalineSideBars.drawSideBars({
    context: ctx,
    width: 1920,
    height: 1080,
    time: 1.0,
    smoothedLevel: 0.3,
    performanceMode: "quality",
    ...overrides,
    settings: {
      colorStyle: "multicolor",
      barThickness: "thick",
      sensitivity: "medium",
      barDensity: "medium",
      suppressedEdges: { left: false, right: false, top: false, bottom: false },
      isMirrored: false,
      ...(overrides.settings || {})
    }
  });
}

function runBarFrames(frames, startTime = 0, settings = {}) {
  let time = startTime;
  for (const frame of frames) {
    time += 1 / 60;
    drawBars(createMockContext(), { time, smoothedLevel: frame.level, audioBands: frame.bands, settings });
  }
  return time;
}

function steadyBandFrames(count, level, bands = { bass: level, mids: level, highs: level }) {
  return Array.from({ length: count }, (_, i) => {
    const wobble = 0.008 * Math.sin(i * 0.7);
    return { level: level + wobble, bands: { bass: bands.bass + wobble, mids: bands.mids + wobble, highs: bands.highs + wobble } };
  });
}

// Left-side core bar lengths keyed by distance from center (0 middle .. 1 ends).
function barProfile(ctx, passesPerBar = 3) {
  const cores = ctx.fills.filter((_, i) => i % passesPerBar === passesPerBar - 1);
  return cores.map((fill) => {
    const [x, y, w, h] = fill.rects[0];
    const center = y + h / 2;
    return { d: Math.abs(center - 540) / 540, length: w, alpha: fill.globalAlpha };
  });
}

function meanLength(profile, from, to) {
  const bars = profile.filter((b) => b.d >= from && b.d <= to);
  return bars.reduce((s, b) => s + b.length, 0) / Math.max(1, bars.length);
}

test("multiMonitorThemes - sideBars layered glow, frequency mapping, and beat kicks", () => {
  loadTheme("sideBars.js");
  let time = runBarFrames(steadyBandFrames(60, 0.3));
  const ctx = createBarsContext();
  drawBars(ctx, { time: (time += 1 / 60), smoothedLevel: 0.3, audioBands: { bass: 0.3, mids: 0.3, highs: 0.3 } });

  // Three passes per bar (halo, halo, core), both bars of a row per pass, no shadowBlur.
  assert.strictEqual(ctx.fills.length % 3, 0);
  assert.ok(ctx.fills.every((f) => f.shadowBlur === 0 && f.rects.length === 2));
  const [outer, inner, core] = ctx.fills;
  assert.ok(outer.rects[0][3] > inner.rects[0][3] && inner.rects[0][3] > core.rects[0][3], "halos are larger than the bar");
  assert.ok(Math.abs(outer.globalAlpha / core.globalAlpha - 0.12) < 1e-9);
  assert.ok(Math.abs(inner.globalAlpha / core.globalAlpha - 0.32) < 1e-9);
  assert.strictEqual(ctx.globalAlpha, 1);
  assert.strictEqual(ctx.shadowBlur, 0);

  // Performance: one halo + core.
  const perf = createBarsContext();
  drawBars(perf, { time: (time += 1 / 60), performanceMode: "performance" });
  assert.strictEqual(perf.fills.length, (ctx.fills.length / 3) * 2);

  // Bass-only music drives the middle; highs-only music drives the ends.
  const shape = (bands) => {
    loadTheme("sideBars.js");
    const t = runBarFrames(steadyBandFrames(90, 0.3, bands));
    const c = createBarsContext();
    drawBars(c, { time: t + 1 / 60, smoothedLevel: 0.3, audioBands: bands });
    const profile = barProfile(c);
    return { center: meanLength(profile, 0, 0.15), outer: meanLength(profile, 0.85, 1) };
  };
  const bassy = shape({ bass: 0.6, mids: 0, highs: 0 });
  const bright = shape({ bass: 0, mids: 0, highs: 0.6 });
  assert.ok(bassy.center > bright.center * 2, `center: bass ${bassy.center} vs highs ${bright.center}`);
  assert.ok(bright.outer > bassy.outer * 2, `outer: highs ${bright.outer} vs bass ${bassy.outer}`);

  // A bass kick punches the center bars and brightens their halos.
  loadTheme("sideBars.js");
  const quietBands = { bass: 0.2, mids: 0.2, highs: 0.1 };
  time = runBarFrames(steadyBandFrames(120, 0.2, quietBands));
  const quietCtx = createBarsContext();
  drawBars(quietCtx, { time: (time += 1 / 60), smoothedLevel: 0.2, audioBands: quietBands });
  let bass = 0.2;
  for (let i = 0; i < 4; i++) {
    bass += (0.95 - bass) * 0.35;
    time = runBarFrames([{ level: 0.24, bands: { bass, mids: 0.2, highs: 0.1 } }], time);
  }
  const kickCtx = createBarsContext();
  drawBars(kickCtx, { time: (time += 1 / 60), smoothedLevel: 0.24, audioBands: { bass: 0.95, mids: 0.2, highs: 0.1 } });
  assert.ok(window.ParalineSideBars.getSideBarsSnapshot().beatPulse > 0.7);
  const quietCenter = meanLength(barProfile(quietCtx), 0, 0.1);
  const kickCenter = meanLength(barProfile(kickCtx), 0, 0.1);
  assert.ok(kickCenter > quietCenter * 1.6, `center kick ${quietCenter} -> ${kickCenter}`);
  const centerHalo = (c) => Math.max(...c.fills.filter((f, i) => i % 3 === 0 && Math.abs(f.rects[0][1] - 540) < 40).map((f) => f.globalAlpha));
  assert.ok(centerHalo(kickCtx) > centerHalo(quietCtx) * 1.4);

  // Without audioBands every band follows smoothedLevel.
  loadTheme("sideBars.js");
  runBarFrames(Array.from({ length: 60 }, () => ({ level: 0.4 })));
  const snap = window.ParalineSideBars.getSideBarsSnapshot();
  assert.ok(Math.abs(snap.bass - 0.4) < 0.01 && Math.abs(snap.highs - 0.4) < 0.01);
});

test("multiMonitorThemes - sideBars pause freeze, colors, and dual-layer opacity", () => {
  loadTheme("sideBars.js");
  const time = runBarFrames(steadyBandFrames(30, 0.4), 50);
  const a = createBarsContext();
  drawBars(a, { time, smoothedLevel: 1, audioBands: { bass: 1, mids: 1, highs: 1 } });
  const b = createBarsContext();
  drawBars(b, { time, smoothedLevel: 0, audioBands: { bass: 0, mids: 0, highs: 0 } });
  assert.deepStrictEqual(a.drawn, b.drawn);
  assert.deepStrictEqual(a.fills.map((f) => f.globalAlpha), b.fills.map((f) => f.globalAlpha));

  for (const customColors of [["invalid-hex", null, 123], ["#ff8800", "nope"], undefined]) {
    const c = createBarsContext();
    assert.doesNotThrow(() => drawBars(c, { time: time + 1 / 60, settings: { colorStyle: "custom", customColors } }));
    assert.ok(c.fills.every((f) => !String(f.fillStyle).includes("NaN")));
  }
  const mirrored = createBarsContext();
  assert.doesNotThrow(() => drawBars(mirrored, { time: time + 2 / 60, settings: { isMirrored: true } }));

  loadTheme("sideBars.js");
  const direct = createBarsContext();
  drawBars(direct, { time: 0.016, audioBands: { bass: 0.4, mids: 0.3, highs: 0.2 } });
  loadTheme("sideBars.js");
  const target = createBarsContext();
  drawBars(createLayerProxy(target, 0.5), { time: 0.016, audioBands: { bass: 0.4, mids: 0.3, highs: 0.2 } });
  assert.strictEqual(target.fills.length, direct.fills.length);
  target.fills.forEach((f, i) => assert.ok(Math.abs(f.globalAlpha - direct.fills[i].globalAlpha * 0.5) < 1e-9));
  assert.strictEqual(target.shadowBlur, 0);
});

// --- Ripple Flow (v3.0) ---

function drawRipple(ctx, overrides = {}) {
  window.ParalineRippleFlow.drawRippleFlow({
    context: ctx,
    width: 1920,
    height: 1080,
    time: 1.0,
    smoothedLevel: 0.3,
    performanceMode: "quality",
    ...overrides,
    settings: {
      mode: "sideRipples",
      intensity: "medium",
      sensitivity: "medium",
      colorStyle: "blue",
      suppressedEdges: { left: false, right: false, top: false, bottom: false },
      ...(overrides.settings || {})
    }
  });
}

function runRippleFrames(frames, startTime = 0, settings = {}, size = {}) {
  let time = startTime;
  for (const frame of frames) {
    time += 1 / 60;
    drawRipple(createMockContext(), { time, smoothedLevel: frame.level, audioBands: frame.bands, settings, ...size });
  }
  return time;
}

test("multiMonitorThemes - rippleFlow layered glow and bass surge wavefronts", () => {
  loadTheme("rippleFlow.js");
  const quietBands = { bass: 0.2, mids: 0.2, highs: 0 };
  let time = runRippleFrames(steadyBandFrames(90, 0.2, quietBands));

  const ctx = createRecordingContext();
  drawRipple(ctx, { time: (time += 1 / 60), smoothedLevel: 0.2, audioBands: quietBands });
  assert.ok(ctx.strokes.length > 0 && ctx.strokes.length % 3 === 0, "three passes per segment");
  assert.ok(ctx.strokes.every((s) => s.shadowBlur === 0));
  const [outer, inner, core] = ctx.strokes;
  assert.ok(Math.abs(outer.lineWidth / core.lineWidth - 6) < 1e-9 && Math.abs(inner.lineWidth / core.lineWidth - 3) < 1e-9);
  assert.ok(Math.abs(outer.globalAlpha / core.globalAlpha - 0.12) < 1e-9);
  assert.ok(Math.abs(inner.globalAlpha / core.globalAlpha - 0.32) < 1e-9);
  assert.strictEqual(ctx.globalAlpha, 1);
  const quietMaxCore = Math.max(...ctx.strokes.filter((_, i) => i % 3 === 2).map((s) => s.lineWidth));

  const perf = createRecordingContext();
  drawRipple(perf, { time: (time += 1 / 60), smoothedLevel: 0.2, audioBands: quietBands, performanceMode: "performance" });
  assert.strictEqual(perf.strokes.length % 2, 0);

  // A bass kick launches a surge front with a thicker, brighter line.
  assert.ok(window.ParalineRippleFlow.getRippleFlowSnapshot().fronts.every((f) => f.surge === 0));
  let bass = 0.2;
  for (let i = 0; i < 4; i++) {
    bass += (0.95 - bass) * 0.35;
    time = runRippleFrames([{ level: 0.24, bands: { bass, mids: 0.2, highs: 0 } }], time);
  }
  const snapshot = window.ParalineRippleFlow.getRippleFlowSnapshot();
  assert.ok(snapshot.fronts[0].surge > 0.6, `surge ${snapshot.fronts[0].surge}`);
  assert.strictEqual(snapshot.fronts.filter((f) => f.surge > 0).length, 1, "one surge per kick");
  time = runRippleFrames(steadyBandFrames(20, 0.2, quietBands), time);
  const surgeCtx = createRecordingContext();
  drawRipple(surgeCtx, { time: (time += 1 / 60), smoothedLevel: 0.2, audioBands: quietBands });
  const surgeMaxCore = Math.max(...surgeCtx.strokes.filter((_, i) => i % 3 === 2).map((s) => s.lineWidth));
  assert.ok(surgeMaxCore > quietMaxCore * 1.3, `core ${quietMaxCore} -> ${surgeMaxCore}`);

  // Steady bass does not surge.
  loadTheme("rippleFlow.js");
  runRippleFrames(steadyBandFrames(240, 0.4));
  assert.ok(window.ParalineRippleFlow.getRippleFlowSnapshot().fronts.every((f) => f.surge === 0));
});

test("multiMonitorThemes - rippleFlow mids speed, highs sparkle gaps, and wide-screen travel", () => {
  const leadAfter = (bands, settings = {}, size = {}) => {
    loadTheme("rippleFlow.js");
    runRippleFrames(steadyBandFrames(60, 0.3, bands), 0, settings, size);
    return Math.max(...window.ParalineRippleFlow.getRippleFlowSnapshot().fronts.map((f) => f.distance));
  };
  const slow = leadAfter({ bass: 0.3, mids: 0, highs: 0.1 });
  const fast = leadAfter({ bass: 0.3, mids: 0.8, highs: 0.1 });
  assert.ok(fast > slow * 1.6, `mids speed: ${slow} -> ${fast}px`);

  // Flat mode on wide screens travels faster so waves still reach the edge.
  const side = leadAfter({ bass: 0.3, mids: 0.3, highs: 0.1 });
  const flat1080 = leadAfter({ bass: 0.3, mids: 0.3, highs: 0.1 }, { mode: "flatRipples" });
  const flat4k = leadAfter({ bass: 0.3, mids: 0.3, highs: 0.1 }, { mode: "flatRipples" }, { width: 3840, height: 2160 });
  assert.ok(flat1080 > side * 1.6, `flat ${flat1080} vs side ${side}`);
  assert.ok(flat4k > flat1080 * 1.3, `4K flat ${flat4k} vs 1080p flat ${flat1080}`);

  // Highs open the break gaps.
  const meanGap = (highs) => {
    loadTheme("rippleFlow.js");
    const bands = { bass: 0.3, mids: 0.3, highs };
    let gaps = [];
    let time = 0;
    for (let frame = 0; frame < 90; frame++) {
      time += 1 / 60;
      const ctx = createBraidContext();
      drawRipple(ctx, { time, smoothedLevel: 0.3, audioBands: bands });
      for (const s of ctx.strokes) {
        if (s.points.length === 4) gaps.push(Math.abs(s.points[2][1] - s.points[1][1]));
      }
    }
    return gaps.reduce((a, b) => a + b, 0) / gaps.length;
  };
  assert.ok(meanGap(0.8) > meanGap(0) * 1.8, "highs sparkle the gaps open");
});

test("multiMonitorThemes - rippleFlow suppressedEdges, colors, pause, and dual-layer opacity", () => {
  loadTheme("rippleFlow.js");
  let time = runRippleFrames(steadyBandFrames(60, 0.3));
  const xsOf = (ctx) => edgeSegments(ctx).flatMap(([x1, , x2]) => [x1, x2]);

  const noLeft = createRecordingContext();
  drawRipple(noLeft, { time: (time += 1 / 60), settings: { suppressedEdges: { left: true } } });
  assert.ok(xsOf(noLeft).length > 0 && xsOf(noLeft).every((x) => x > 960));
  const noRight = createRecordingContext();
  drawRipple(noRight, { time: (time += 1 / 60), settings: { suppressedEdges: { right: true } } });
  assert.ok(xsOf(noRight).length > 0 && xsOf(noRight).every((x) => x < 960));

  loadTheme("rippleFlow.js");
  time = runRippleFrames(steadyBandFrames(60, 0.3), 0, { mode: "flatRipples" });
  const flatHidden = createRecordingContext();
  drawRipple(flatHidden, { time: (time += 1 / 60), settings: { mode: "flatRipples", suppressedEdges: { bottom: true } } });
  assert.strictEqual(flatHidden.strokes.length, 0);
  const flat = createRecordingContext();
  drawRipple(flat, { time: (time += 1 / 60), settings: { mode: "flatRipples" } });
  assert.ok(flat.strokes.length > 0);

  for (const customColors of [["invalid-hex", null, 123], ["#ff8800"], ["#ff8800", "#00ff88", "bad"], undefined]) {
    const c = createRecordingContext();
    assert.doesNotThrow(() => drawRipple(c, { time: (time += 1 / 60), settings: { colorStyle: "custom", customColors } }));
    assert.ok(c.strokes.every((s) => !String(s.strokeStyle).includes("NaN")));
  }

  // Pause: identical frames and no wavefront movement.
  loadTheme("rippleFlow.js");
  time = runRippleFrames(steadyBandFrames(45, 0.3), 30);
  const frozen = JSON.stringify(window.ParalineRippleFlow.getRippleFlowSnapshot());
  const a = createRecordingContext();
  drawRipple(a, { time, smoothedLevel: 1, audioBands: { bass: 1, mids: 1, highs: 1 } });
  const b = createRecordingContext();
  drawRipple(b, { time, smoothedLevel: 0, audioBands: { bass: 0, mids: 0, highs: 0 } });
  assert.deepStrictEqual(a.drawn, b.drawn);
  assert.strictEqual(JSON.stringify(window.ParalineRippleFlow.getRippleFlowSnapshot()), frozen);
  drawRipple(createMockContext(), { time: 0.25 });
  const resumed = window.ParalineRippleFlow.getRippleFlowSnapshot().simTime;
  assert.ok(resumed - JSON.parse(frozen).simTime < 0.05);

  loadTheme("rippleFlow.js");
  const direct = createRecordingContext();
  drawRipple(direct, { time: 0.016 });
  loadTheme("rippleFlow.js");
  const target = createRecordingContext();
  drawRipple(createLayerProxy(target, 0.5), { time: 0.016 });
  assert.strictEqual(target.strokes.length, direct.strokes.length);
  target.strokes.forEach((s, i) => assert.ok(Math.abs(s.globalAlpha - direct.strokes[i].globalAlpha * 0.5) < 1e-9));
});

// --- Synthwave Horizon (v3.0) ---

function drawSynth(ctx, overrides = {}) {
  window.ParalineSynthwaveHorizon.drawSynthwaveHorizon({
    context: ctx,
    width: 1920,
    height: 1080,
    time: 1.0,
    smoothedLevel: 0.3,
    performanceMode: "quality",
    ...overrides,
    settings: {
      colorStyle: "outrun",
      speed: "balanced",
      horizonHeight: "medium",
      sunPulse: "on",
      glowStrength: "medium",
      suppressedEdges: { left: false, right: false, top: false, bottom: false },
      ...(overrides.settings || {})
    }
  });
}

function runSynthFrames(frames, startTime = 0, settings = {}) {
  let time = startTime;
  for (const frame of frames) {
    time += 1 / 60;
    drawSynth(createMockContext(), { time, smoothedLevel: frame.level, audioBands: frame.bands, settings });
  }
  return time;
}

function laserStrokes(ctx) {
  return ctx.strokes.filter((s) => s.strokeStyle && typeof s.strokeStyle === "object" && s.strokeStyle.y1 === 0 && s.strokeStyle.y2 === 0);
}

test("multiMonitorThemes - synthwaveHorizon freezes when paused instead of scrolling", () => {
  loadTheme("synthwaveHorizon.js");
  const time = runSynthFrames(steadyBandFrames(30, 0.4), 10);
  const before = window.ParalineSynthwaveHorizon.getSynthwaveSnapshot();
  const a = createBraidContext();
  drawSynth(a, { time, smoothedLevel: 0.9, audioBands: { bass: 1, mids: 1, highs: 1 } });
  const b = createBraidContext();
  drawSynth(b, { time, smoothedLevel: 0.9, audioBands: { bass: 1, mids: 1, highs: 1 } });
  assert.deepStrictEqual(window.ParalineSynthwaveHorizon.getSynthwaveSnapshot(), before, "grid does not scroll while paused");
  assert.deepStrictEqual(a.drawn, b.drawn);

  // Clock reset: one small step, not a jump.
  drawSynth(createMockContext(), { time: 0.2 });
  const after = window.ParalineSynthwaveHorizon.getSynthwaveSnapshot();
  assert.ok(after.simTime - before.simTime < 0.05);
});

test("multiMonitorThemes - synthwaveHorizon layered glow and band reactivity", () => {
  loadTheme("synthwaveHorizon.js");
  const quietBands = { bass: 0.25, mids: 0, highs: 0 };
  let time = runSynthFrames(steadyBandFrames(120, 0.25, quietBands));

  const ctx = createBraidContext();
  drawSynth(ctx, { time: (time += 1 / 60), smoothedLevel: 0.25, audioBands: quietBands });
  assert.ok(ctx.strokes.every((s) => s.shadowBlur === 0), "no shadowBlur");
  const laser = laserStrokes(ctx);
  assert.strictEqual(laser.length, 3, "laser: two halos + core");
  assert.ok(laser[0].lineWidth > laser[1].lineWidth && laser[1].lineWidth > laser[2].lineWidth);
  assert.strictEqual(laser[2].globalAlpha, 1);
  assert.strictEqual(ctx.globalAlpha, 1);

  // Performance: halos only on the laser.
  const perf = createBraidContext();
  drawSynth(perf, { time: (time += 1 / 60), smoothedLevel: 0.25, audioBands: quietBands, performanceMode: "performance" });
  assert.strictEqual(laserStrokes(perf).length, 2);
  assert.ok(perf.strokes.length < ctx.strokes.length);

  // Mids raise terrain ripples on the transverse grid lines.
  const ripple = (mids) => {
    loadTheme("synthwaveHorizon.js");
    const bands = { bass: 0.25, mids, highs: 0 };
    const t = runSynthFrames(steadyBandFrames(60, 0.25, bands));
    const c = createBraidContext();
    drawSynth(c, { time: t + 1 / 60, smoothedLevel: 0.25, audioBands: bands });
    const lines = c.strokes.filter((s) => typeof s.strokeStyle === "string" && s.points.length > 10);
    return Math.max(...lines.map((s) => {
      const ys = s.points.map(([, y]) => y);
      return Math.max(...ys) - Math.min(...ys);
    }));
  };
  assert.ok(ripple(0.8) > ripple(0) + 2, "mids drive the terrain ripple");

  // Highs flare the horizon laser.
  const flare = (highs) => {
    loadTheme("synthwaveHorizon.js");
    const bands = { bass: 0.25, mids: 0.2, highs };
    const t = runSynthFrames(steadyBandFrames(60, 0.25, bands));
    const c = createRecordingContext();
    drawSynth(c, { time: t + 1 / 60, smoothedLevel: 0.25, audioBands: bands });
    const l = laserStrokes(c);
    return { core: l[l.length - 1].lineWidth, halo: l[0].globalAlpha };
  };
  const dim = flare(0);
  const bright = flare(0.8);
  assert.ok(bright.core > dim.core * 1.5 && bright.halo > dim.halo * 1.5, JSON.stringify({ dim, bright }));

  // Bass kicks launch a grid shockwave and flash the micro-sun; steady bass does not.
  loadTheme("synthwaveHorizon.js");
  time = runSynthFrames(steadyBandFrames(120, 0.25, quietBands));
  assert.strictEqual(window.ParalineSynthwaveHorizon.getSynthwaveSnapshot().shockwaveProgress, 0);
  let bass = 0.25;
  for (let i = 0; i < 4; i++) {
    bass += (0.95 - bass) * 0.35;
    time = runSynthFrames([{ level: 0.28, bands: { bass, mids: 0, highs: 0 } }], time);
  }
  const kick = window.ParalineSynthwaveHorizon.getSynthwaveSnapshot();
  assert.ok(kick.shockwaveProgress > 0 && kick.sunFlash > 0.5, JSON.stringify(kick));
  const sunCtx = createSnowContext();
  drawSynth(sunCtx, { time: (time += 1 / 60), smoothedLevel: 0.05, audioBands: { bass: 0.6, mids: 0, highs: 0 } });
  assert.ok(sunCtx.radials.length === 1, "micro-sun flashes even at a low overall level");
});

test("multiMonitorThemes - synthwaveHorizon colors, seams, and dual-layer opacity", () => {
  loadTheme("synthwaveHorizon.js");
  let time = runSynthFrames(steadyBandFrames(30, 0.4));
  for (const customColors of [["invalid-hex", null, 123], ["#ff8800"], ["#ff8800", "bad", "#112233"], undefined, "nope"]) {
    const c = createRecordingContext();
    assert.doesNotThrow(() => drawSynth(c, { time: (time += 1 / 60), smoothedLevel: 0.4, settings: { colorStyle: "custom", customColors } }));
    const styles = c.strokes.map((s) => (typeof s.strokeStyle === "string" ? s.strokeStyle : JSON.stringify(s.strokeStyle.stops)));
    assert.ok(styles.length > 0 && styles.every((s) => !s.includes("NaN") && !s.includes("undefined")));
  }
  const partial = createRecordingContext();
  drawSynth(partial, { time: (time += 1 / 60), smoothedLevel: 0.4, settings: { colorStyle: "custom", customColors: ["#ff8800", "bad", "#112233"] } });
  assert.ok(JSON.stringify(laserStrokes(partial)[0].strokeStyle.stops).includes("255, 136, 0"), "valid horizon color is used");

  const hidden = createRecordingContext();
  drawSynth(hidden, { time: (time += 1 / 60), settings: { suppressedEdges: { bottom: true } } });
  assert.strictEqual(hidden.drawn.length, 0);

  loadTheme("synthwaveHorizon.js");
  const direct = createRecordingContext();
  drawSynth(direct, { time: 0.016, smoothedLevel: 0.4 });
  loadTheme("synthwaveHorizon.js");
  const target = createRecordingContext();
  drawSynth(createLayerProxy(target, 0.5), { time: 0.016, smoothedLevel: 0.4 });
  assert.strictEqual(target.strokes.length, direct.strokes.length);
  target.strokes.forEach((s, i) => assert.ok(Math.abs(s.globalAlpha - direct.strokes[i].globalAlpha * 0.5) < 1e-9));
  assert.strictEqual(target.shadowBlur, 0);
});


// --- Patronus Mist ---

function drawMist(ctx, overrides = {}) {
  window.ParalinePatronusMist.drawPatronusMist({
    context: ctx,
    width: 1920,
    height: 1080,
    time: 1.0,
    smoothedLevel: 0.3,
    performanceMode: "quality",
    ...overrides,
    settings: {
      colorStyle: "silver",
      edgeMode: "bottom",
      density: "medium",
      sensitivity: "medium",
      motionStyle: "balanced",
      glowStrength: "medium",
      suppressedEdges: { left: false, right: false, top: false, bottom: false },
      isMirrored: false,
      panoramic: null,
      ...(overrides.settings || {})
    }
  });
}

// Mock context that records nothing (fast warm-up frames).
function createMistQuietContext() {
  return { ...createMockContext(), moveTo() {}, lineTo() {}, rect() {}, arc() {} };
}

// Feeds one frame per entry ({ level, bands }) at 60 FPS; returns the last time.
function runMistFrames(frames, startTime = 0, settings = {}, performanceMode = "quality", size = {}) {
  let time = startTime;
  for (const frame of frames) {
    time += 1 / 60;
    drawMist(createMistQuietContext(), { time, smoothedLevel: frame.level, audioBands: frame.bands, settings, performanceMode, ...size });
  }
  return time;
}

function constantMistFrames(count, level, bands = { bass: level, mids: level, highs: level }) {
  return Array.from({ length: count }, () => ({ level, bands }));
}

// Records every stroke and fill in draw order with its state and the extent of
// its path: line points, rect corners, and arc bounds.
function createMistContext() {
  const ctx = createRecordingContext();
  ctx.ops = [];
  let path = [];
  const gradient = (kind, geometry) => ({
    kind,
    ...geometry,
    stops: [],
    addColorStop(position, color) { this.stops.push([position, color]); }
  });
  ctx.createLinearGradient = (x0, y0, x1, y1) => gradient("linear", { x0, y0, x1, y1 });
  ctx.createRadialGradient = (x0, y0, r0, x1, y1, r1) => gradient("radial", { x: x1, y: y1, r: r1 });
  ctx.beginPath = () => { path = []; };
  ctx.moveTo = (x, y) => { ctx.drawn.push(["moveTo", x, y]); path.push({ kind: "move", x, y }); };
  ctx.lineTo = (x, y) => { ctx.drawn.push(["lineTo", x, y]); path.push({ kind: "line", x, y }); };
  ctx.rect = (x, y, w, h) => { ctx.drawn.push(["rect", x, y, w, h]); path.push({ kind: "rect", x, y, w, h }); };
  ctx.arc = (x, y, r) => { ctx.drawn.push(["arc", x, y, r]); path.push({ kind: "arc", x, y, r }); };
  const record = (type, extra) => {
    const entry = { type, globalAlpha: ctx.globalAlpha, shadowBlur: ctx.shadowBlur, path: path.slice(), ...extra };
    ctx.ops.push(entry);
    return entry;
  };
  ctx.stroke = () => { ctx.strokes.push(record("stroke", { lineWidth: ctx.lineWidth, strokeStyle: ctx.strokeStyle })); };
  ctx.fill = () => { record("fill", { fillStyle: ctx.fillStyle }); };
  return ctx;
}

// Splits a frame into the four mist passes (plus stardust halos).
// Silver stardust: core rgb(251, 253, 255) = core lifted 40% to white;
// halos rgb(217, 241, 254) = mist and core blended.
const MIST_DUST_CORE = "rgb(251, 253, 255)";
const MIST_DUST_HALO = "rgb(217, 241, 254)";
function mistPasses(ctx) {
  const fills = ctx.ops.filter((op) => op.type === "fill");
  const strokes = ctx.ops.filter((op) => op.type === "stroke");
  return {
    washes: fills.filter((op) => op.fillStyle && op.fillStyle.kind === "linear"),
    puffs: fills.filter((op) => op.fillStyle && op.fillStyle.kind === "radial"),
    currents: strokes.filter((op) => op.lineWidth > 6),
    wisps: strokes.filter((op) => op.lineWidth <= 6),
    dust: fills.filter((op) => typeof op.fillStyle === "string" && op.fillStyle !== MIST_DUST_HALO),
    halos: fills.filter((op) => op.fillStyle === MIST_DUST_HALO)
  };
}

// Points covered by an op: line points widened by half the stroke, rect
// corners, and arc extents.
function mistExtent(op) {
  const pad = op.type === "stroke" ? op.lineWidth / 2 : 0;
  const points = [];
  for (const item of op.path) {
    if (item.kind === "rect") {
      points.push([item.x, item.y, 0], [item.x + item.w, item.y + item.h, 0]);
    } else if (item.kind === "arc") {
      points.push([item.x - item.r, item.y - item.r, 0], [item.x + item.r, item.y + item.r, 0]);
    } else {
      points.push([item.x, item.y, pad]);
    }
  }
  return points;
}

function mistBox(op) {
  const points = mistExtent(op);
  return {
    x0: Math.min(...points.map((p) => p[0])),
    x1: Math.max(...points.map((p) => p[0])),
    y0: Math.min(...points.map((p) => p[1])),
    y1: Math.max(...points.map((p) => p[1]))
  };
}

// Each wash is one rect hugging one edge: returns { edge: depth }.
function mistWashDepths(ctx, width = 1920, height = 1080) {
  const depths = {};
  for (const wash of mistPasses(ctx).washes) {
    const box = mistBox(wash);
    if (box.x1 - box.x0 >= width - 1e-6) {
      if (box.y0 < 1e-6) depths.top = box.y1;
      else depths.bottom = height - box.y0;
    } else if (box.x0 < 1e-6) {
      depths.left = box.x1;
    } else {
      depths.right = width - box.x0;
    }
  }
  return depths;
}

function mistEdgeDistance(edge, x, y, width, height) {
  if (edge === "bottom") return height - y;
  if (edge === "top") return y;
  if (edge === "left") return x;
  return width - x;
}

function mistFrameAt(settings = {}, { frames = 120, level = 0.6, bands, performanceMode = "quality", width = 1920, height = 1080 } = {}) {
  loadTheme("patronusMist.js");
  const frameBands = bands || { bass: level, mids: level, highs: level };
  const time = runMistFrames(constantMistFrames(frames, level, frameBands), 0, settings, performanceMode, { width, height });
  const ctx = createMistContext();
  drawMist(ctx, { time: time + 1 / 60, smoothedLevel: level, audioBands: frameBands, settings, performanceMode, width, height });
  return ctx;
}

// A beat-heavy track: bass kicks every half second, hi-hats between them.
function mistKickFrames(count, level = 0.6) {
  return Array.from({ length: count }, (_, i) => {
    const kick = i % 30 < 3;
    const hat = i % 15 === 7 || i % 15 === 8;
    return { level, bands: { bass: kick ? 0.9 : 0.25, mids: level, highs: hat ? 0.75 : 0.15 } };
  });
}

test("multiMonitorThemes - patronusMist draws four soft vector passes without shadowBlur", () => {
  loadTheme("patronusMist.js");
  let time = runMistFrames(mistKickFrames(180));
  const ctx = createMistContext();
  drawMist(ctx, { time: (time += 1 / 60), smoothedLevel: 0.6, audioBands: { bass: 0.25, mids: 0.6, highs: 0.15 } });
  assert.ok(ctx.ops.every((op) => op.shadowBlur === 0), "no shadowBlur anywhere");
  assert.strictEqual(ctx.globalAlpha, 1);
  assert.strictEqual(ctx.shadowBlur, 0);

  // Back to front: vapor wash, mist clouds, silky currents, inner wisps, stardust.
  const passes = mistPasses(ctx);
  const indexes = (ops) => ops.map((op) => ctx.ops.indexOf(op));
  const order = [passes.washes, passes.puffs, passes.currents, passes.wisps, [...passes.halos, ...passes.dust]];
  order.forEach((ops) => assert.ok(ops.length > 0));
  for (let i = 0; i < order.length - 1; i++) {
    assert.ok(Math.max(...indexes(order[i])) < Math.min(...indexes(order[i + 1])), `pass ${i} is drawn before pass ${i + 1}`);
  }
  assert.strictEqual(passes.washes.length + passes.puffs.length + passes.currents.length + passes.wisps.length +
    passes.dust.length + passes.halos.length, ctx.ops.length);

  // Gradients feather to zero opacity: the wash fades inward, puffs fade outward.
  for (const wash of passes.washes) {
    const stops = wash.fillStyle.stops;
    assert.ok(stops[0][1].endsWith(", 1)") && stops[stops.length - 1][1].endsWith(", 0)"));
    assert.ok(Math.abs(wash.fillStyle.x0 - wash.fillStyle.x1) < 1e-9, "bottom wash gradient runs straight up");
  }
  for (const puff of passes.puffs) {
    const stops = puff.fillStyle.stops;
    assert.strictEqual(stops[0][1], "rgba(248, 251, 255, 1)", "silver-white cloud core");
    assert.ok(stops[stops.length - 1][1].endsWith(", 0)"));
  }

  // Mode budgets: quality 3 current passes x 3 ribbons, balanced 2 x 3,
  // performance 1 x 2; one wisp per ribbon; fewer clouds in lighter modes.
  const budget = (performanceMode) => {
    loadTheme("patronusMist.js");
    const t = runMistFrames(mistKickFrames(150), 0, {}, performanceMode);
    const c = createMistContext();
    drawMist(c, { time: t + 1 / 60, smoothedLevel: 0.6, audioBands: { bass: 0.25, mids: 0.6, highs: 0.15 }, performanceMode });
    const p = mistPasses(c);
    return {
      currents: p.currents.length,
      wisps: p.wisps.length,
      widths: new Set(p.currents.map((s) => s.lineWidth)).size,
      puffs: p.puffs.length,
      halos: p.halos.length,
      ops: c.ops.length
    };
  };
  const quality = budget("quality");
  const balanced = budget("balanced");
  const performance = budget("performance");
  assert.deepStrictEqual([quality.currents, quality.wisps, quality.widths], [9, 3, 3]);
  assert.deepStrictEqual([balanced.currents, balanced.wisps, balanced.widths], [6, 3, 2]);
  assert.deepStrictEqual([performance.currents, performance.wisps, performance.widths], [2, 2, 1]);
  assert.ok(quality.puffs > balanced.puffs && balanced.puffs > performance.puffs, `${quality.puffs} ${balanced.puffs} ${performance.puffs}`);
  assert.ok(quality.halos > 0, "quality gives bright motes a soft halo");
  assert.strictEqual(performance.halos, 0, "performance motes have no halos");
  assert.ok(performance.ops < quality.ops * 0.7, `ops ${performance.ops} vs ${quality.ops}`);
});

test("multiMonitorThemes - patronusMist stays subtle: every pass inside its ambient alpha range", () => {
  // Push every input: loud beats, hi-hats, strong and maximum custom glow, high density.
  const settingsList = [
    {},
    { glowStrength: "soft" },
    { glowStrength: "strong", density: "high" },
    { glowStrength: "custom", customGlowStrength: 100, density: "custom", customGap: 2 }
  ];
  const ranges = {
    washes: [0.03, 0.09],
    puffs: [0.025, 0.09],
    currents: [0.04, 0.16],
    wisps: [0.12, 0.28],
    dust: [0, 0.55],
    halos: [0, 0.55 * 0.3 + 0.01]
  };
  const seen = { washes: [], puffs: [], currents: [], wisps: [], dust: [] };
  const widths = { currents: [], wisps: [] };
  const radii = [];
  for (const settings of settingsList) {
    for (const performanceMode of ["quality", "balanced", "performance"]) {
      loadTheme("patronusMist.js");
      let time = 0;
      const frames = mistKickFrames(240, 0.75);
      frames.forEach((frame, i) => {
        time += 1 / 60;
        const ctx = i % 6 === 0 ? createMistContext() : createMistQuietContext();
        drawMist(ctx, { time, smoothedLevel: frame.level, audioBands: frame.bands, settings, performanceMode });
        if (!ctx.ops) return;
        const passes = mistPasses(ctx);
        for (const [name, [min, max]] of Object.entries(ranges)) {
          for (const op of passes[name]) {
            assert.ok(op.globalAlpha >= min - 1e-9 && op.globalAlpha <= max + 1e-9, `${name} alpha ${op.globalAlpha} (${performanceMode})`);
            if (seen[name]) seen[name].push(op.globalAlpha);
          }
        }
        widths.currents.push(...passes.currents.map((s) => s.lineWidth));
        widths.wisps.push(...passes.wisps.map((s) => s.lineWidth));
        for (const op of passes.dust) radii.push(...op.path.filter((p) => p.kind === "arc").map((p) => p.r));
      });
    }
  }
  // Soft, wide vapor currents topped by whisper-thin wisps; tiny motes.
  assert.ok(Math.min(...widths.currents) >= 14 - 1e-9 && Math.max(...widths.currents) <= 36 + 1e-9,
    `current widths ${Math.min(...widths.currents)}-${Math.max(...widths.currents)}`);
  assert.ok(Math.min(...widths.wisps) >= 1.5 - 1e-9 && Math.max(...widths.wisps) <= 3 + 1e-9);
  assert.ok(Math.min(...radii) >= 0.8 - 1e-9 && Math.max(...radii) <= 2.2 + 1e-9, `mote radii ${Math.min(...radii)}-${Math.max(...radii)}`);
  // The ranges are actually used: loud frames reach the bright end, soft ones the dim end.
  assert.ok(Math.max(...seen.wisps) > 0.25 && Math.min(...seen.wisps) < 0.2);
  assert.ok(Math.max(...seen.currents) > 0.14);
  assert.ok(Math.max(...seen.dust) > 0.4, `brightest mote ${Math.max(...seen.dust)}`);
});

test("multiMonitorThemes - patronusMist hugs the active edges and keeps the center clear", () => {
  const screens = [[1920, 1080], [1080, 1920], [3440, 1440], [3840, 2160]];
  const modes = { bottom: ["bottom"], top: ["top"], both: ["top", "bottom"], sides: ["left", "right"] };
  for (const [width, height] of screens) {
    const scale = Math.max(0.8, Math.min(1.4, Math.sqrt(Math.min(width, height) / 1080)));
    for (const [edgeMode, edges] of Object.entries(modes)) {
      loadTheme("patronusMist.js");
      const settings = { edgeMode, glowStrength: "strong", density: "high" };
      let time = runMistFrames(mistKickFrames(150, 0.9), 0, settings, "quality", { width, height });
      for (let frame = 0; frame < 3; frame++) {
        const ctx = createMistContext();
        drawMist(ctx, { time: (time += 1 / 60), smoothedLevel: 0.9, audioBands: { bass: 0.9, mids: 0.9, highs: 0.9 }, settings, width, height });
        const depths = mistWashDepths(ctx, width, height);
        assert.deepStrictEqual(Object.keys(depths).sort(), [...edges].sort(), `${width}x${height} ${edgeMode}`);

        // Mist rises at most 145 px (at 1080p scale) and leaves the central 76% clear.
        const cross = edges[0] === "left" || edges[0] === "right" ? width : height;
        const total = edges.reduce((sum, edge) => sum + depths[edge], 0);
        for (const edge of edges) {
          assert.ok(depths[edge] <= 145 * scale + 1e-9, `${edge} depth ${depths[edge]}`);
        }
        assert.ok(total / cross <= 0.24 + 1e-9, `${width}x${height} ${edgeMode}: ${(total / cross).toFixed(3)} of the screen used`);
        if (width === 1920) assert.ok(depths[edges[0]] > 125, `loud mist breathes in: ${depths[edges[0]]}`);

        // Every wash, cloud, current, wisp and mote stays inside an active edge band.
        for (const op of ctx.ops) {
          for (const [x, y, pad] of mistExtent(op)) {
            const inside = edges.some((edge) => mistEdgeDistance(edge, x, y, width, height) + pad <= depths[edge] + 1e-6);
            assert.ok(inside, `${width}x${height} ${edgeMode}: ${op.type} at ${x.toFixed(1)},${y.toFixed(1)} outside the mist`);
          }
        }
      }
    }
  }
});

test("multiMonitorThemes - patronusMist edgeMode and suppressedEdges match multi-monitor layouts", () => {
  const edgesFor = (settings) => Object.keys(mistWashDepths(mistFrameAt(settings, { frames: 30 }))).sort();

  assert.deepStrictEqual(edgesFor({}), ["bottom"]);
  assert.deepStrictEqual(edgesFor({ edgeMode: "unknown" }), ["bottom"]);
  assert.deepStrictEqual(edgesFor({ edgeMode: "top" }), ["top"]);
  assert.deepStrictEqual(edgesFor({ edgeMode: "both" }), ["bottom", "top"]);
  assert.deepStrictEqual(edgesFor({ edgeMode: "sides" }), ["left", "right"]);

  // Vertical stack: the seam between displays is suppressed.
  assert.deepStrictEqual(edgesFor({ edgeMode: "both", suppressedEdges: { bottom: true } }), ["top"]);
  assert.deepStrictEqual(edgesFor({ edgeMode: "both", suppressedEdges: { top: true } }), ["bottom"]);
  assert.deepStrictEqual(edgesFor({ edgeMode: "both", suppressedEdges: { top: true, bottom: true } }), []);
  assert.strictEqual(mistFrameAt({ suppressedEdges: { bottom: true } }, { frames: 30 }).ops.length, 0);
  assert.strictEqual(mistFrameAt({ edgeMode: "top", suppressedEdges: { top: true } }, { frames: 30 }).ops.length, 0);
  // Side seams never hide top/bottom mist.
  assert.deepStrictEqual(edgesFor({ edgeMode: "both", suppressedEdges: { left: true, right: true } }), ["bottom", "top"]);

  // Sides: a single side seam is skipped; the center display of three keeps both sides.
  assert.deepStrictEqual(edgesFor({ edgeMode: "sides", suppressedEdges: { left: true } }), ["right"]);
  assert.deepStrictEqual(edgesFor({ edgeMode: "sides", suppressedEdges: { right: true } }), ["left"]);
  assert.deepStrictEqual(edgesFor({ edgeMode: "sides", suppressedEdges: { left: true, right: true } }), ["left", "right"]);
  assert.deepStrictEqual(edgesFor({ edgeMode: "sides", suppressedEdges: { top: true, bottom: true } }), ["left", "right"]);

  // Nothing at all is drawn against a suppressed seam.
  const leftSeam = mistFrameAt({ edgeMode: "sides", suppressedEdges: { left: true } }, { frames: 120 });
  assert.ok(leftSeam.ops.length > 0);
  assert.ok(leftSeam.ops.every((op) => mistExtent(op).every(([x]) => x > 1920 / 2)), "no mist on the left seam");

  // A single sided screen uses the full 15% cap; opposite edges share a 12% cap each.
  const portraitBottom = mistWashDepths(mistFrameAt({}, { width: 1920, height: 600, level: 0.9 }), 1920, 600);
  const portraitBoth = mistWashDepths(mistFrameAt({ edgeMode: "both" }, { width: 1920, height: 600, level: 0.9 }), 1920, 600);
  assert.ok(Math.abs(portraitBottom.bottom - 600 * 0.15) < 1e-6, `bottom ${portraitBottom.bottom}`);
  assert.ok(Math.abs(portraitBoth.bottom - 600 * 0.12) < 1e-6 && Math.abs(portraitBoth.top - 600 * 0.12) < 1e-6);
});

test("multiMonitorThemes - patronusMist isMirrored flips the mist horizontally", () => {
  for (const edgeMode of ["bottom", "both", "sides"]) {
    const plain = mistFrameAt({ edgeMode }, { frames: 150 });
    const mirrored = mistFrameAt({ edgeMode, isMirrored: true }, { frames: 150 });
    assert.strictEqual(mirrored.ops.length, plain.ops.length, edgeMode);
    let maxError = 0;
    plain.ops.forEach((op, i) => {
      const other = mirrored.ops[i];
      assert.strictEqual(other.type, op.type);
      assert.ok(Math.abs(other.globalAlpha - op.globalAlpha) < 1e-9);
      if (op.type === "stroke") {
        assert.strictEqual(other.lineWidth, op.lineWidth);
        op.path.forEach((point, j) => {
          maxError = Math.max(maxError, Math.abs(other.path[j].x - (1920 - point.x)), Math.abs(other.path[j].y - point.y));
        });
      } else {
        const a = mistBox(op);
        const b = mistBox(other);
        maxError = Math.max(maxError, Math.abs(b.x0 - (1920 - a.x1)), Math.abs(b.x1 - (1920 - a.x0)), Math.abs(b.y0 - a.y0), Math.abs(b.y1 - a.y1));
      }
    });
    assert.ok(maxError < 1e-6, `${edgeMode}: max mirror error ${maxError}`);
  }

  // Mirroring maps a suppressed seam in screen space: a mirrored display with
  // its left seam suppressed keeps the right-side mist.
  const mirroredSeam = mistFrameAt({ edgeMode: "sides", isMirrored: true, suppressedEdges: { left: true } }, { frames: 60 });
  assert.deepStrictEqual(Object.keys(mistWashDepths(mirroredSeam)), ["right"]);
});

test("multiMonitorThemes - patronusMist panoramic xOffset flows seamlessly across displays", () => {
  const frames = mistKickFrames(150);
  const currentsAt = (settings) => {
    loadTheme("patronusMist.js");
    const time = runMistFrames(frames, 0, settings);
    const ctx = createMistContext();
    drawMist(ctx, { time: time + 1 / 60, smoothedLevel: 0.6, audioBands: { bass: 0.25, mids: 0.6, highs: 0.15 }, settings });
    const passes = mistPasses(ctx);
    return [...passes.currents, ...passes.wisps];
  };

  // Two displays side by side: the right edge of the left display meets the
  // left edge of the right display at the same mist height.
  const left = currentsAt({ panoramic: { xOffset: 0 } });
  const right = currentsAt({ panoramic: { xOffset: 1920 } });
  assert.strictEqual(left.length, right.length);
  left.forEach((stroke, i) => {
    const last = stroke.path[stroke.path.length - 1];
    const first = right[i].path[0];
    assert.strictEqual(last.x, 1920);
    assert.strictEqual(first.x, 0);
    assert.ok(Math.abs(last.y - first.y) < 1e-9, `stroke ${i}: ${last.y} vs ${first.y}`);
  });
  // The seam is not a coincidence: the shapes themselves differ between displays.
  assert.ok(Math.abs(left[0].path[40].y - right[0].path[40].y) > 0.5);

  // An offset is a pure phase shift: 480 px (40 samples) later along the span.
  const base = currentsAt({ panoramic: { xOffset: 0 } });
  const shifted = currentsAt({ panoramic: { xOffset: 480 } });
  base.forEach((stroke, i) => {
    for (let k = 0; k + 40 < stroke.path.length; k += 7) {
      assert.ok(Math.abs(shifted[i].path[k].y - stroke.path[k + 40].y) < 1e-9);
    }
  });
  // A legacy top-level xOffset works too; no offset equals offset 0.
  const legacy = currentsAt({ xOffset: 480 });
  assert.ok(legacy.every((stroke, i) => stroke.path.every((p, k) => Math.abs(p.y - shifted[i].path[k].y) < 1e-9)));
  const none = currentsAt({});
  assert.ok(none.every((stroke, i) => stroke.path.every((p, k) => Math.abs(p.y - base[i].path[k].y) < 1e-9)));

  // Mirrored + panoramic follows shared.js: sample = width - x + xOffset.
  const mirrored = currentsAt({ isMirrored: true, panoramic: { xOffset: 480 } });
  mirrored.forEach((stroke, i) => {
    for (let k = 0; k + 40 < stroke.path.length; k += 7) {
      assert.ok(Math.abs(stroke.path[k].x - (1920 - shifted[i].path[k].x)) < 1e-9);
      assert.ok(Math.abs(stroke.path[k].y - shifted[i].path[k].y) < 1e-9);
    }
  });
});

test("multiMonitorThemes - patronusMist bass kicks swell a calm pearlescent shield bloom", () => {
  loadTheme("patronusMist.js");
  const snapshot = () => window.ParalinePatronusMist.getMistSnapshot();
  const quiet = { bass: 0.2, mids: 0.2, highs: 0.05 };
  let time = runMistFrames(steadyCrystalFrames(120, 0.2, quiet));
  assert.strictEqual(snapshot().bloom, 0, "steady bass never blooms");

  const measure = () => {
    const ctx = createMistContext();
    drawMist(ctx, { time: (time += 1 / 60), smoothedLevel: 0.2, audioBands: quiet });
    const passes = mistPasses(ctx);
    return {
      wisp: Math.max(...passes.wisps.map((s) => s.globalAlpha)),
      current: Math.max(...passes.currents.map((s) => s.globalAlpha)),
      currentWidth: Math.max(...passes.currents.map((s) => s.lineWidth)),
      wash: passes.washes[0].globalAlpha,
      depth: mistWashDepths(ctx).bottom,
      wispColor: passes.wisps[0].strokeStyle
    };
  };
  const before = measure();

  // Kick: bass jumps while the overall level stays put. The bloom swells over
  // several frames and exhales slowly: luminous breathing, no strobe.
  const kick = [0.45, 0.7, 0.75].map((bass) => ({ level: 0.2, bands: { bass, mids: 0.2, highs: 0.05 } }));
  const trace = [];
  for (const frame of [...kick, ...steadyCrystalFrames(150, 0.2, quiet)]) {
    time = runMistFrames([frame], time);
    trace.push(snapshot().bloom);
  }
  const peak = Math.max(...trace);
  const peakFrame = trace.indexOf(peak);
  const steps = trace.slice(1).map((value, i) => Math.abs(value - trace[i]));
  assert.ok(peak > 0.55, `bloom peak ${peak}`);
  assert.ok(trace[0] < peak * 0.25, "no instant flash on the first frame");
  assert.ok(peakFrame >= 8 && peakFrame <= 30, `peak after ${peakFrame} frames`);
  assert.ok(Math.max(...steps) < 0.15, `largest frame-to-frame step ${Math.max(...steps)}`);
  assert.ok(trace[peakFrame + 30] > peak * 0.3, "the glow lingers half a second later");
  assert.ok(trace[trace.length - 1] < 0.1, "settles within 2.5 s");

  // At the peak the shield glows through wisps, currents and the wash.
  loadTheme("patronusMist.js");
  time = runMistFrames(steadyCrystalFrames(120, 0.2, quiet));
  time = runMistFrames([...kick, ...steadyCrystalFrames(peakFrame - 2, 0.2, quiet)], time);
  const bloomed = measure();
  assert.ok(bloomed.wisp > before.wisp + 0.04, `wisp ${before.wisp} -> ${bloomed.wisp}`);
  assert.ok(bloomed.current > before.current + 0.02, `current ${before.current} -> ${bloomed.current}`);
  assert.ok(bloomed.currentWidth > before.currentWidth, "currents swell wider");
  assert.ok(bloomed.wash > before.wash);
  assert.ok(bloomed.depth > before.depth && bloomed.depth - before.depth < 12, `depth ${before.depth} -> ${bloomed.depth}`);
  assert.notStrictEqual(bloomed.wispColor, before.wispColor, "wisps lift toward pearlescent white");
});

test("multiMonitorThemes - patronusMist mids and motion style drive the vapor drift", () => {
  const driftAfter = (bands, settings = {}) => {
    loadTheme("patronusMist.js");
    const time = runMistFrames(constantMistFrames(120, 0.3, bands), 0, settings);
    const first = createMistContext();
    drawMist(first, { time: time + 1 / 60, smoothedLevel: 0.3, audioBands: bands, settings });
    const second = createMistContext();
    drawMist(second, { time: time + 2 / 60, smoothedLevel: 0.3, audioBands: bands, settings });
    const a = mistPasses(first).currents[0].path;
    const b = mistPasses(second).currents[0].path;
    const motion = a.reduce((sum, p, i) => sum + Math.abs(b[i].y - p.y), 0) / a.length;
    return { ...window.ParalinePatronusMist.getMistSnapshot(), motion };
  };

  // Vocals / strings (mids) speed up the curl at the same overall level.
  const still = driftAfter({ bass: 0.3, mids: 0.05, highs: 0.3 });
  const flowing = driftAfter({ bass: 0.3, mids: 0.8, highs: 0.3 });
  assert.ok(flowing.flow > still.flow * 2, `flow ${still.flow} -> ${flowing.flow}`);
  assert.ok(flowing.phase > still.phase * 2);
  assert.ok(flowing.drift > still.drift * 2);
  assert.ok(flowing.motion > still.motion * 1.5, `ribbon motion ${still.motion} -> ${flowing.motion}`);

  // Motion style presets and the Movement Speed slider (30 = balanced).
  const bands = { bass: 0.3, mids: 0.3, highs: 0.3 };
  const phaseFor = (settings) => driftAfter(bands, settings).phase;
  const calm = phaseFor({ motionStyle: "calm" });
  const balanced = phaseFor({ motionStyle: "balanced" });
  const energetic = phaseFor({ motionStyle: "energetic" });
  assert.ok(calm < balanced && balanced < energetic, `${calm} ${balanced} ${energetic}`);
  assert.ok(Math.abs(phaseFor({ motionStyle: "custom", customSpeed: 30 }) - balanced) < 1e-9);
  assert.ok(phaseFor({ motionStyle: "custom", customSpeed: 90 }) > energetic);
  assert.ok(phaseFor({ motionStyle: "custom", customSpeed: 5 }) < calm);
});

test("multiMonitorThemes - patronusMist highs ignite silver stardust in the currents", () => {
  loadTheme("patronusMist.js");
  const snapshot = () => window.ParalinePatronusMist.getMistSnapshot();
  const dark = { bass: 0.3, mids: 0.3, highs: 0.1 };
  let time = runMistFrames(steadyCrystalFrames(120, 0.3, dark));
  assert.strictEqual(snapshot().ignited, 0, "no ignited motes without treble transients");
  const dustBefore = createMistContext();
  drawMist(dustBefore, { time: (time += 1 / 60), smoothedLevel: 0.3, audioBands: dark });
  const before = mistPasses(dustBefore);
  assert.strictEqual(before.halos.length, 0);
  const moteCount = (passes) => passes.dust.reduce((sum, op) => sum + op.path.filter((p) => p.kind === "arc").length, 0);

  // A hi-hat transient: sparkle flashes and a burst of motes ignites.
  time = runMistFrames([{ level: 0.3, bands: { bass: 0.3, mids: 0.3, highs: 0.45 } }], time);
  const lit = snapshot();
  assert.ok(lit.sparkle > 0.5, `sparkle ${lit.sparkle}`);
  assert.ok(lit.ignited >= 5, `ignited ${lit.ignited}`);
  time = runMistFrames(steadyCrystalFrames(8, 0.3, dark), time);
  const dustAfter = createMistContext();
  drawMist(dustAfter, { time: (time += 1 / 60), smoothedLevel: 0.3, audioBands: dark });
  const after = mistPasses(dustAfter);
  assert.ok(moteCount(after) >= moteCount(before) + 4, `motes ${moteCount(before)} -> ${moteCount(after)}`);
  assert.ok(Math.max(...after.dust.map((f) => f.globalAlpha)) > Math.max(0, ...before.dust.map((f) => f.globalAlpha)) + 0.1);
  assert.ok(after.halos.length > 0, "ignited motes glow with a soft halo in quality mode");
  assert.ok(after.dust.every((f) => f.fillStyle === MIST_DUST_CORE));

  // Ignited dust drifts inward and fades out before the mist boundary.
  time = runMistFrames(steadyCrystalFrames(20, 0.3, dark), time);
  assert.ok(snapshot().sparkle < 0.15);
  time = runMistFrames(steadyCrystalFrames(360, 0.3, dark), time);
  assert.strictEqual(snapshot().ignited, 0, "the burst has drifted away");

  // Steady bright treble keeps more ambient stardust in the air than dark mixes.
  const ambient = (highs) => {
    loadTheme("patronusMist.js");
    runMistFrames(constantMistFrames(300, 0.4, { bass: 0.4, mids: 0.4, highs }));
    return window.ParalinePatronusMist.getMistSnapshot().motes;
  };
  assert.ok(ambient(0.8) > ambient(0) * 1.4, `motes ${ambient(0)} -> ${ambient(0.8)}`);
});

test("multiMonitorThemes - patronusMist breathes inward with the music and settles calmly", () => {
  loadTheme("patronusMist.js");
  const snapshot = () => window.ParalinePatronusMist.getMistSnapshot();
  const silent = { bass: 0, mids: 0, highs: 0 };
  const loud = { bass: 0.7, mids: 0.7, highs: 0.7 };
  const frame = (level, bands) => {
    const ctx = createMistContext();
    drawMist(ctx, { time: (time += 1 / 60), smoothedLevel: level, audioBands: bands });
    return ctx;
  };

  // Silence: a quiet 60 px perimeter mist that never disappears.
  let time = runMistFrames(constantMistFrames(120, 0, silent));
  const quiet = frame(0, silent);
  const quietDepth = mistWashDepths(quiet).bottom;
  assert.ok(Math.abs(quietDepth - 60) < 1e-6, `quiet depth ${quietDepth}`);
  const quietPasses = mistPasses(quiet);
  assert.ok(quietPasses.washes[0].globalAlpha >= 0.03 && quietPasses.puffs.length > 0 && quietPasses.wisps.length > 0);

  // Music: the veil fills in and deepens over about a second.
  time = runMistFrames(constantMistFrames(30, 0.7, loud), time);
  const halfSecond = snapshot().breath;
  time = runMistFrames(constantMistFrames(120, 0.7, loud), time);
  const full = frame(0.7, loud);
  const fullDepth = mistWashDepths(full).bottom;
  assert.ok(halfSecond > 0.4 && halfSecond < snapshot().breath, `breath ${halfSecond} -> ${snapshot().breath}`);
  assert.ok(fullDepth > 130 && fullDepth <= 145, `loud depth ${fullDepth}`);
  assert.ok(mistPasses(full).washes[0].globalAlpha > quietPasses.washes[0].globalAlpha * 1.4);
  assert.ok(mistPasses(full).puffs.length >= quietPasses.puffs.length);

  // Silence again: no snap, a slow exhale back to the perimeter.
  const steps = [];
  let previous = fullDepth;
  for (let i = 0; i < 30; i++) {
    const depth = mistWashDepths(frame(0, silent)).bottom;
    steps.push(previous - depth);
    previous = depth;
  }
  assert.ok(previous > 110, `after 0.5 s of silence the mist is still ${previous} px`);
  assert.ok(Math.max(...steps) < 1.5, `largest per-frame retreat ${Math.max(...steps)} px`);
  time = runMistFrames(constantMistFrames(600, 0, silent), time);
  assert.ok(mistWashDepths(frame(0, silent)).bottom < 62);
});

test("multiMonitorThemes - patronusMist palettes and custom colors stay ethereal", () => {
  const puffStops = (settings) => {
    const ctx = mistFrameAt(settings, { frames: 10 });
    return mistPasses(ctx).puffs[0].fillStyle.stops.map(([, color]) => color);
  };
  const { getPatronusPalette } = window.ParalinePatronusMist;
  assert.deepStrictEqual(getPatronusPalette({}), [[248, 251, 255], [186, 230, 253], [96, 165, 250]]);
  assert.deepStrictEqual(getPatronusPalette({ colorStyle: "unknown" }), getPatronusPalette({}));
  assert.deepStrictEqual(getPatronusPalette({ colorStyle: "iceBlue" }), [[236, 254, 255], [103, 232, 249], [59, 130, 246]]);
  assert.deepStrictEqual(getPatronusPalette({ colorStyle: "moonlight" }), [[254, 252, 232], [226, 232, 240], [147, 197, 253]]);
  assert.deepStrictEqual(getPatronusPalette({ colorStyle: "twilight" }), [[245, 243, 255], [196, 181, 253], [99, 102, 241]]);

  // Clouds: silver-white core into pale mist, fading to nothing.
  assert.deepStrictEqual(puffStops({}), ["rgba(248, 251, 255, 1)", "rgba(186, 230, 253, 0.55)", "rgba(186, 230, 253, 0)"]);
  assert.deepStrictEqual(puffStops({ colorStyle: "twilight" })[0], "rgba(245, 243, 255, 1)");

  // Custom: colors are lifted toward silver-white (core 45%, mist 25%, deep 10%).
  const silverWhite = [248, 251, 255];
  const lift = (hex, t) => {
    const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
    return c.map((v, i) => Math.round(v + (silverWhite[i] - v) * t));
  };
  const loud = ["#ff0000", "#00ff00", "#0000ff"];
  const custom = getPatronusPalette({ colorStyle: "custom", customColors: loud });
  assert.deepStrictEqual(custom, [lift(loud[0], 0.45), lift(loud[1], 0.25), lift(loud[2], 0.1)]);
  assert.deepStrictEqual(custom[0], [252, 113, 115], "pure red becomes a soft rose-silver core");
  assert.strictEqual(puffStops({ colorStyle: "custom", customColors: loud })[0], "rgba(252, 113, 115, 1)");
  // Even black stays visible as a silvery mist.
  const black = getPatronusPalette({ colorStyle: "custom", customColors: ["#000000", "#000000", "#000000"] });
  assert.ok(black[0].every((v, i) => v >= Math.floor(silverWhite[i] * 0.45)));

  // Invalid entries are dropped: two valid colors blend a middle stop, one
  // fills the ramp, none falls back to silver.
  assert.deepStrictEqual(
    getPatronusPalette({ colorStyle: "custom", customColors: ["#ffffff", "lumos", "#0000ff"] }),
    [lift("#ffffff", 0.45), lift("#8080ff", 0.25), lift("#0000ff", 0.1)]
  );
  assert.deepStrictEqual(
    getPatronusPalette({ colorStyle: "custom", customColors: [42, "#22d3ee", null] }),
    [lift("#22d3ee", 0.45), lift("#22d3ee", 0.25), lift("#22d3ee", 0.1)]
  );
  for (const customColors of [["nox", 7, null], "#ffffff", undefined, []]) {
    assert.deepStrictEqual(getPatronusPalette({ colorStyle: "custom", customColors }), getPatronusPalette({}));
  }

  // Editing custom colors live updates the mist without reloading.
  loadTheme("patronusMist.js");
  const live = (customColors, time) => {
    const ctx = createMistContext();
    drawMist(ctx, { time, smoothedLevel: 0.4, settings: { colorStyle: "custom", customColors } });
    return mistPasses(ctx).puffs[0].fillStyle.stops[0][1];
  };
  assert.strictEqual(live(["#ff0000", "#00ff00", "#0000ff"], 0.016), "rgba(252, 113, 115, 1)");
  assert.strictEqual(live(["#ffffff", "#00ff00", "#0000ff"], 0.032), "rgba(252, 253, 255, 1)");
});

test("multiMonitorThemes - patronusMist freezes on pause and survives clock resets", () => {
  loadTheme("patronusMist.js");
  const snapshot = () => window.ParalinePatronusMist.getMistSnapshot();
  let time = runMistFrames(mistKickFrames(100));
  time = runMistFrames([{ level: 0.6, bands: { bass: 0.95, mids: 0.6, highs: 0.9 } }], time);

  const first = createMistContext();
  drawMist(first, { time: (time += 1 / 60), smoothedLevel: 0.6, audioBands: { bass: 0.95, mids: 0.6, highs: 0.9 } });
  const frozen = snapshot();
  assert.ok(frozen.bloom > 0 && frozen.motes > 0, "a bloom and stardust are in flight when playback pauses");

  // Paused: the same timestamp repeats. Louder input must not move anything.
  const alphas = (ctx) => ctx.ops.map((op) => op.globalAlpha);
  for (let i = 0; i < 5; i++) {
    const again = createMistContext();
    drawMist(again, { time, smoothedLevel: 1, audioBands: { bass: 1, mids: 1, highs: 1 } });
    assert.deepStrictEqual(again.drawn, first.drawn);
    assert.deepStrictEqual(alphas(again), alphas(first));
    assert.deepStrictEqual(snapshot(), frozen);
  }
  // A non-finite clock freezes too.
  drawMist(createMistQuietContext(), { time: NaN, smoothedLevel: 1, audioBands: { bass: 1, mids: 1, highs: 1 } });
  assert.deepStrictEqual(snapshot(), frozen);

  // Backward clock jump: one small step, no catch-up.
  drawMist(createMistQuietContext(), { time: 0.5, smoothedLevel: 0.6, audioBands: { bass: 0.25, mids: 0.6, highs: 0.15 } });
  const reset = snapshot();
  assert.ok(Math.abs(reset.simTime - frozen.simTime - 1 / 60) < 1e-9, `step ${reset.simTime - frozen.simTime}`);
  assert.ok(reset.phase - frozen.phase < 0.05, "drift advances by one frame only");

  // Long stall: the forward jump is capped at 50 ms.
  drawMist(createMistQuietContext(), { time: 30.5, smoothedLevel: 0.6, audioBands: { bass: 0.25, mids: 0.6, highs: 0.15 } });
  assert.ok(Math.abs(snapshot().simTime - reset.simTime - 0.05) < 1e-9);
});

test("multiMonitorThemes - patronusMist dual-theme layer opacity scales every pass", () => {
  const frames = [...mistKickFrames(90), { level: 0.6, bands: { bass: 0.95, mids: 0.6, highs: 0.9 } }];
  const last = { bass: 0.25, mids: 0.6, highs: 0.15 };

  loadTheme("patronusMist.js");
  let time = runMistFrames(frames);
  const direct = createMistContext();
  drawMist(direct, { time: time + 1 / 60, smoothedLevel: 0.6, audioBands: last });

  loadTheme("patronusMist.js");
  time = runMistFrames(frames);
  const target = createMistContext();
  drawMist(createLayerProxy(target, 0.5), { time: time + 1 / 60, smoothedLevel: 0.6, audioBands: last });

  // Wash, clouds, currents, wisps and stardust are all scaled, with no compounding.
  const passes = mistPasses(direct);
  for (const name of ["washes", "puffs", "currents", "wisps", "dust", "halos"]) {
    assert.ok(passes[name].length > 0, `${name} included`);
  }
  assert.strictEqual(target.ops.length, direct.ops.length);
  target.ops.forEach((op, i) => {
    assert.strictEqual(op.type, direct.ops[i].type);
    assert.ok(Math.abs(op.globalAlpha - direct.ops[i].globalAlpha * 0.5) < 1e-9, `op ${i}`);
  });
  assert.ok(target.ops.every((op) => op.shadowBlur === 0));
  assert.strictEqual(target.shadowBlur, 0);
  assert.strictEqual(direct.globalAlpha, 1, "globalAlpha is reset before restore()");
});

test("multiMonitorThemes - patronusMist falls back to smoothedLevel for missing bands", () => {
  const snapshot = () => window.ParalinePatronusMist.getMistSnapshot();
  const near = (a, b) => Math.abs(a - b) < 0.01;

  // No bands at all: every band follows the overall level.
  loadTheme("patronusMist.js");
  runMistFrames(Array.from({ length: 90 }, () => ({ level: 0.5 })));
  let s = snapshot();
  assert.ok(near(s.bass, 0.5) && near(s.mids, 0.5) && near(s.highs, 0.5), JSON.stringify(s));

  // Partial bands: only the missing ones fall back.
  loadTheme("patronusMist.js");
  runMistFrames(constantMistFrames(90, 0.2, { bass: 0.8 }));
  s = snapshot();
  assert.ok(near(s.bass, 0.8) && near(s.mids, 0.2) && near(s.highs, 0.2), JSON.stringify(s));

  // Invalid values fall back; out-of-range values are clamped.
  loadTheme("patronusMist.js");
  runMistFrames(constantMistFrames(90, 0.35, { bass: NaN, mids: "0.9", highs: Infinity }));
  s = snapshot();
  assert.ok(near(s.bass, 0.35) && near(s.mids, 0.35) && near(s.highs, 0.35), JSON.stringify(s));
  loadTheme("patronusMist.js");
  runMistFrames(constantMistFrames(90, 0.35, { bass: 3, mids: 0.35, highs: -1 }));
  s = snapshot();
  assert.ok(near(s.bass, 1) && near(s.highs, 0), JSON.stringify(s));

  // Level-only input (simulated audio / older helpers) still blooms on a kick
  // and still draws every pass.
  loadTheme("patronusMist.js");
  let time = runMistFrames(steadyLevels(120, 0.2).map((level) => ({ level })));
  assert.strictEqual(snapshot().bloom, 0);
  time = runMistFrames(hitLevels(0.2, 0.8, 6, 6).map((level) => ({ level })), time);
  assert.ok(snapshot().bloom > 0.2, `bloom ${snapshot().bloom}`);
  const ctx = createMistContext();
  drawMist(ctx, { time: time + 1 / 60, smoothedLevel: 0.3 });
  const passes = mistPasses(ctx);
  assert.ok(passes.washes.length && passes.puffs.length && passes.currents.length && passes.wisps.length);

  // Sensitivity presets and the custom slider (30 = medium).
  const { getPatronusMistAudioMultiplier } = window.ParalinePatronusMist;
  assert.strictEqual(getPatronusMistAudioMultiplier({}), 3.0);
  assert.strictEqual(getPatronusMistAudioMultiplier({ sensitivity: "low" }), 2.2);
  assert.strictEqual(getPatronusMistAudioMultiplier({ sensitivity: "medium" }), 3.0);
  assert.strictEqual(getPatronusMistAudioMultiplier({ sensitivity: "high" }), 4.2);
  assert.ok(Math.abs(getPatronusMistAudioMultiplier({ sensitivity: "custom", customSensitivity: 30 }) - 3.0) < 1e-9);
  assert.ok(Math.abs(getPatronusMistAudioMultiplier({ sensitivity: "custom", customSensitivity: 60 }) - 6.0) < 1e-9);
  assert.ok(Math.abs(getPatronusMistAudioMultiplier({ sensitivity: "custom", customSensitivity: 1 }) - 0.15) < 1e-9);
  assert.ok(Math.abs(getPatronusMistAudioMultiplier({ sensitivity: "custom", customSensitivity: 100 }) - 10) < 1e-9);
  assert.strictEqual(getPatronusMistAudioMultiplier({ sensitivity: "custom" }), 3.0);
});

// --- Bloodlines ---

function drawBlood(ctx, overrides = {}) {
  window.ParalineBloodlines.drawBloodlines({
    context: ctx,
    width: 1920,
    height: 1080,
    time: 1.0,
    smoothedLevel: 0.3,
    performanceMode: "quality",
    ...overrides,
    settings: {
      colorStyle: "bloodline",
      edgeMode: "bottom",
      density: "medium",
      motionStyle: "balanced",
      sensitivity: "medium",
      glowStrength: "medium",
      suppressedEdges: { left: false, right: false, top: false, bottom: false },
      isMirrored: false,
      panoramic: null,
      ...(overrides.settings || {})
    }
  });
}

// Feeds one frame per entry ({ level, bands }) at 60 FPS; returns the last time.
function runBloodFrames(frames, startTime = 0, settings = {}, performanceMode = "quality", size = {}) {
  let time = startTime;
  for (const frame of frames) {
    time += 1 / 60;
    drawBlood(createMistQuietContext(), { time, smoothedLevel: frame.level, audioBands: frame.bands, settings, performanceMode, ...size });
  }
  return time;
}

function constantBloodFrames(count, level, bands = { bass: level, mids: level, highs: level }) {
  return Array.from({ length: count }, () => ({ level, bands }));
}

// A beat-heavy track: bass kicks every half second, hi-hats between them.
function bloodKickFrames(count, level = 0.65) {
  return Array.from({ length: count }, (_, i) => {
    const kick = i % 30 < 3;
    const hat = i % 15 === 7;
    return { level, bands: { bass: kick ? 0.9 : 0.25, mids: level, highs: hat ? 0.8 : 0.15 } };
  });
}

function bloodMix(a, b, t) {
  return `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * t)).join(", ")})`;
}

// Pass colors for a [base, core, highlight] palette (see drawBloodlines).
function bloodColors([base, core, highlight]) {
  return {
    astro: bloodMix(highlight, base, 0.4),
    bed: bloodMix(base, highlight, 0.22),
    halo: bloodMix(base, core, 0.6),
    tail: bloodMix(base, core, 0.45),
    head: bloodMix(core, base, 0.18),
    crest: bloodMix(highlight, core, 0.15),
    surge: bloodMix(core, highlight, 0.35),
    spark: bloodMix(highlight, [255, 255, 255], 0.2)
  };
}
const BLOOD_PALETTE = [[88, 12, 23], [190, 18, 60], [245, 158, 11]];

function bloodPasses(ctx, palette = BLOOD_PALETTE) {
  const colors = bloodColors(palette);
  const strokes = ctx.ops.filter((op) => op.type === "stroke");
  const fills = ctx.ops.filter((op) => op.type === "fill");
  const surge = strokes.filter((op) => op.strokeStyle === colors.surge);
  return {
    colors,
    aura: fills.filter((op) => op.fillStyle && typeof op.fillStyle === "object"),
    haze: fills.filter((op) => op.fillStyle && op.fillStyle.kind === "linear"),
    pools: fills.filter((op) => op.fillStyle && op.fillStyle.kind === "radial"),
    astro: strokes.filter((op) => op.strokeStyle === colors.astro),
    beds: strokes.filter((op) => op.strokeStyle === colors.bed),
    halos: strokes.filter((op) => op.strokeStyle === colors.halo),
    tails: strokes.filter((op) => op.strokeStyle === colors.tail),
    heads: strokes.filter((op) => op.strokeStyle === colors.head),
    crests: strokes.filter((op) => op.strokeStyle === colors.crest),
    surgeHalos: surge.filter((op) => op.lineWidth > 3),
    surgeCores: surge.filter((op) => op.lineWidth <= 3),
    sparks: fills.filter((op) => op.fillStyle === colors.spark)
  };
}

function bloodFrameAt(settings = {}, { frames = 150, level = 0.65, kicks = false, performanceMode = "quality", width = 1920, height = 1080 } = {}) {
  loadTheme("bloodlines.js");
  const input = kicks ? bloodKickFrames(frames, level) : constantBloodFrames(frames, level);
  const time = runBloodFrames(input, 0, settings, performanceMode, { width, height });
  const ctx = createMistContext();
  const last = input[input.length - 1];
  drawBlood(ctx, { time: time + 1 / 60, smoothedLevel: last.level, audioBands: last.bands, settings, performanceMode, width, height });
  return ctx;
}

function bloodPolylineLength(op) {
  let total = 0;
  for (let i = 1; i < op.path.length; i++) {
    if (op.path[i].kind === "line") total += Math.hypot(op.path[i].x - op.path[i - 1].x, op.path[i].y - op.path[i - 1].y);
  }
  return total;
}

test("multiMonitorThemes - bloodlines draws four soft vector passes without shadowBlur", () => {
  for (const edgeMode of ["bottom", "perimeter"]) {
    const ctx = bloodFrameAt({ edgeMode }, { kicks: true, frames: 128 });
    assert.ok(ctx.ops.every((op) => op.shadowBlur === 0), "no shadowBlur anywhere");
    assert.strictEqual(ctx.globalAlpha, 1);
    assert.strictEqual(ctx.shadowBlur, 0);

    // Back to front: aura, astrolabe, channel beds, halos, liquid core, molten crest, sparks.
    const p = bloodPasses(ctx);
    const order = [p.aura, p.astro, p.beds, p.halos, [...p.tails, ...p.heads], p.crests, p.sparks];
    order.forEach((ops, i) => assert.ok(ops.length > 0, `${edgeMode}: pass ${i} drawn`));
    const idx = (ops) => ops.map((op) => ctx.ops.indexOf(op));
    for (let i = 0; i < order.length - 1; i++) {
      assert.ok(Math.max(...idx(order[i])) < Math.min(...idx(order[i + 1])), `${edgeMode}: pass ${i} before pass ${i + 1}`);
    }
    // Heartbeat halos sit with the halos, heartbeat cores with the liquid core.
    assert.ok(p.surgeHalos.length > 0 && p.surgeCores.length > 0);
    assert.ok(Math.max(...idx(p.surgeHalos)) < Math.min(...idx([...p.tails, ...p.heads])));
    assert.ok(Math.min(...idx(p.surgeCores)) > Math.min(...idx(p.heads)) && Math.max(...idx(p.surgeCores)) < Math.min(...idx(p.crests)));
    const known = Object.entries(p).filter(([name]) => !["colors", "haze", "pools"].includes(name)).reduce((sum, [, ops]) => sum + ops.length, 0);
    assert.strictEqual(known, ctx.ops.length, "every op belongs to a pass");

    // The molten filament rides only on each stream's leading crest.
    const crestLength = p.crests.reduce((sum, op) => sum + bloodPolylineLength(op), 0);
    const coreLength = [...p.tails, ...p.heads].reduce((sum, op) => sum + bloodPolylineLength(op), 0);
    assert.ok(crestLength > 0 && crestLength < coreLength * 0.4, `crest ${crestLength.toFixed(0)} vs core ${coreLength.toFixed(0)}`);
    // Gradients feather to transparent.
    for (const op of p.aura) assert.ok(op.fillStyle.stops[op.fillStyle.stops.length - 1][1].endsWith(", 0)"));
  }

  // Mode budgets.
  const budget = (performanceMode) => {
    const ctx = bloodFrameAt({ edgeMode: "perimeter" }, { performanceMode, kicks: true, frames: 128 });
    const p = bloodPasses(ctx);
    const layout = window.ParalineBloodlines.getBloodlinesLayout({ edgeMode: "perimeter" }, 1920, 1080, performanceMode);
    return { p, layout, ops: ctx.ops.length };
  };
  const quality = budget("quality");
  const balanced = budget("balanced");
  const performance = budget("performance");
  // Channel network: tributaries in quality, fewer in balanced, compact primaries only in performance.
  assert.ok(quality.layout.tributaries > balanced.layout.tributaries && balanced.layout.tributaries > 0);
  assert.strictEqual(performance.layout.tributaries, 0);
  assert.ok(performance.layout.primaries < quality.layout.primaries);
  // Astrolabe: arcs + ticks in quality, arcs only in balanced, none in performance.
  assert.strictEqual(quality.p.astro.length, 2);
  assert.strictEqual(balanced.p.astro.length, 1);
  assert.strictEqual(performance.p.astro.length, 0);
  // Two halo passes per stream kind in quality and balanced, one in performance.
  for (const [mode, passes] of [[quality, 2], [balanced, 2], [performance, 1]]) {
    assert.strictEqual(mode.p.halos.length, passes * mode.p.heads.length);
  }
  assert.ok(performance.ops < quality.ops * 0.7, `ops ${performance.ops} vs ${quality.ops}`);
});

test("multiMonitorThemes - bloodlines stays velvety: every pass inside its ambient range", () => {
  const ranges = {
    aura: { alpha: [0.03, 0.14] },
    astro: { alpha: [0.05, 0.14], width: [0.6, 0.9] },
    beds: { alpha: [0.06, 0.16] },
    halos: { alpha: [0.05, 0.15] },
    surgeHalos: { alpha: [0.05, 0.15] },
    tails: { alpha: [0, 0.75 * 0.6], width: [0.9, 1.9] },
    heads: { alpha: [0.45, 0.75], width: [0.9, 1.9] },
    surgeCores: { alpha: [0, 0.75], width: [0.9, 1.9] },
    crests: { alpha: [0.22, 0.55], width: [0.5, 0.9] },
    sparks: { alpha: [0.12, 0.75] }
  };
  const seen = {};
  const radii = [];
  for (const settings of [{}, { glowStrength: "soft" }, { glowStrength: "strong", density: "high" },
    { glowStrength: "custom", customGlowStrength: 100, density: "custom", customGap: 2 }]) {
    for (const performanceMode of ["quality", "balanced", "performance"]) {
      loadTheme("bloodlines.js");
      let time = 0;
      bloodKickFrames(200, 0.8).forEach((frame, i) => {
        time += 1 / 60;
        const record = i % 5 === 0;
        const ctx = record ? createMistContext() : createMistQuietContext();
        drawBlood(ctx, { time, smoothedLevel: frame.level, audioBands: frame.bands, settings: { edgeMode: "perimeter", ...settings }, performanceMode });
        if (!record) return;
        const p = bloodPasses(ctx);
        for (const [name, range] of Object.entries(ranges)) {
          for (const op of p[name]) {
            assert.ok(op.globalAlpha >= range.alpha[0] - 1e-9 && op.globalAlpha <= range.alpha[1] + 1e-9, `${name} alpha ${op.globalAlpha}`);
            if (range.width) assert.ok(op.lineWidth >= range.width[0] - 1e-9 && op.lineWidth <= range.width[1] + 1e-9, `${name} width ${op.lineWidth}`);
            (seen[name] = seen[name] || []).push(op.globalAlpha);
          }
        }
        for (const op of p.sparks) radii.push(...op.path.filter((item) => item.kind === "arc").map((item) => item.r));
      });
    }
  }
  assert.ok(radii.length > 0 && Math.min(...radii) >= 1.0 - 1e-9 && Math.max(...radii) <= 2.4 + 1e-9, `spark radii ${Math.min(...radii)}-${Math.max(...radii)}`);
  // The ranges are actually used: loud frames reach the rich end, soft ones the dim end.
  assert.ok(Math.max(...seen.crests) > 0.45 && Math.min(...seen.crests) < 0.4);
  assert.ok(Math.max(...seen.aura) > 0.1 && Math.max(...seen.sparks) > 0.4);
});

test("multiMonitorThemes - bloodlines keeps the central 70% clear and hugs edges and corners", () => {
  const screens = [[1920, 1080], [1080, 1920], [3440, 1440], [3840, 2160], [1280, 720], [800, 600]];
  for (const [width, height] of screens) {
    const scale = Math.max(0.55, Math.min(1.5, Math.min(width, height) / 1080));
    for (const edgeMode of ["bottom", "sides", "perimeter"]) {
      const ctx = bloodFrameAt({ edgeMode, glowStrength: "strong", density: "high" }, { kicks: true, frames: 128, level: 0.9, width, height });
      assert.ok(ctx.ops.length > 20, `${width}x${height} ${edgeMode} draws`);
      const box = { x0: width * 0.15, x1: width * 0.85, y0: height * 0.15, y1: height * 0.85 };
      for (const op of ctx.ops) {
        for (const [x, y, pad] of mistExtent(op)) {
          const where = `${width}x${height} ${edgeMode}: ${op.type} at ${x.toFixed(1)},${y.toFixed(1)}`;
          // Strokes are widened by half their width when checking the clear box.
          const inBox = x + pad > box.x0 && x - pad < box.x1 && y + pad > box.y0 && y - pad < box.y1;
          assert.ok(!inBox, `${where} inside the central 70%`);
          // ~80 px along edges, up to ~175 px tucked into corners (at 1080p).
          const dx = Math.min(x, width - x);
          const dy = Math.min(y, height - y);
          const alongEdge = Math.min(dx, dy) + pad <= 80 * scale + 1e-6;
          const inCorner = Math.max(dx, dy) + pad <= 175 * scale + 1e-6;
          assert.ok(alongEdge || inCorner, `${where} strays from the frame`);
          // Edge modes: bottom stays on the bottom, sides on the sides.
          if (edgeMode === "bottom") assert.ok(height - y <= 175 * scale + 1e-6, `${where} above the bottom band`);
          if (edgeMode === "sides") assert.ok(dx <= 175 * scale + 1e-6, `${where} away from the sides`);
        }
      }
    }
  }
});

test("multiMonitorThemes - bloodlines channels are smooth cached Bezier curves with merging tributaries", () => {
  loadTheme("bloodlines.js");
  const { getBloodlinesLayout } = window.ParalineBloodlines;
  const layout = getBloodlinesLayout({ edgeMode: "perimeter", density: "high" }, 1920, 1080, "quality");
  assert.deepStrictEqual(layout, getBloodlinesLayout({ edgeMode: "perimeter", density: "high" }, 1920, 1080, "quality"), "deterministic");
  assert.deepStrictEqual(layout.runs, [{ closed: true, length: layout.runs[0].length }]);
  assert.ok(layout.primaries === 3 && layout.tributaries >= 8, `${layout.primaries} primaries, ${layout.tributaries} tributaries`);
  assert.strictEqual(layout.forks, layout.tributaries * 2);

  // No spikes or shards: consecutive segments never turn sharply.
  let maxTurn = 0;
  for (const channel of layout.channels) {
    for (let i = 1; i < channel.xs.length - 1; i++) {
      const a = Math.atan2(channel.ys[i] - channel.ys[i - 1], channel.xs[i] - channel.xs[i - 1]);
      const b = Math.atan2(channel.ys[i + 1] - channel.ys[i], channel.xs[i + 1] - channel.xs[i]);
      let turn = Math.abs(b - a);
      if (turn > Math.PI) turn = Math.PI * 2 - turn;
      maxTurn = Math.max(maxTurn, turn);
    }
    if (channel.closed) {
      const last = channel.xs.length - 1;
      assert.ok(Math.abs(channel.xs[0] - channel.xs[last]) < 1e-3 && Math.abs(channel.ys[0] - channel.ys[last]) < 1e-3, "closed loop");
    }
    // Flow phase is monotonic along every channel.
    for (let i = 1; i < channel.phase.length; i++) assert.ok(channel.phase[i] >= channel.phase[i - 1]);
  }
  assert.ok(maxTurn < (15 * Math.PI) / 180, `sharpest turn ${(maxTurn * 180 / Math.PI).toFixed(1)} deg`);

  // Tributaries fork off a primary channel, bulge gently inward and merge back onto it.
  const parent = layout.channels.find((c) => c.kind === "primary" && c.closed && layout.channels.filter((o) => o.kind === "primary").indexOf(c) === 1);
  const nearest = (x, y) => {
    let best = Infinity;
    for (let i = 0; i < parent.xs.length; i++) best = Math.min(best, Math.hypot(parent.xs[i] - x, parent.ys[i] - y));
    return best;
  };
  for (const tributary of layout.channels.filter((c) => c.kind === "tributary")) {
    const last = tributary.xs.length - 1;
    assert.ok(nearest(tributary.xs[0], tributary.ys[0]) < 6, "forks off the parent");
    assert.ok(nearest(tributary.xs[last], tributary.ys[last]) < 6, "merges back");
    const mid = Math.floor(last / 2);
    assert.ok(nearest(tributary.xs[mid], tributary.ys[mid]) > 10, "bulges away in between");
  }

  // Density and performance mode reshape the network.
  const count = (settings, mode = "quality") => getBloodlinesLayout({ edgeMode: "perimeter", ...settings }, 1920, 1080, mode);
  assert.ok(count({ density: "low" }).tributaries < count({ density: "medium" }).tributaries);
  assert.ok(count({ density: "medium" }).tributaries < count({ density: "high" }).tributaries);
  assert.ok(count({ density: "custom", customGap: 30 }).tributaries <= count({ density: "low" }).tributaries);
  assert.deepStrictEqual(count({ density: "custom", customGap: 7 }).channels.length, count({ density: "medium" }).channels.length);
  assert.ok(count({}, "performance").samples < count({}, "quality").samples * 0.6);

  // The cached layout is reused frame to frame: the geometry stays identical.
  const pathsAt = (time) => {
    const ctx = createMistContext();
    drawBlood(ctx, { time, smoothedLevel: 0.6, settings: { edgeMode: "perimeter" } });
    return bloodPasses(ctx).beds[0].path;
  };
  assert.deepStrictEqual(pathsAt(0.016), pathsAt(0.032));
});

test("multiMonitorThemes - bloodlines edgeMode and suppressedEdges match multi-monitor layouts", () => {
  loadTheme("bloodlines.js");
  const { getBloodlinesLayout } = window.ParalineBloodlines;
  const describe = (settings) => {
    const layout = getBloodlinesLayout(settings, 1920, 1080, "quality");
    return { edges: [...layout.edges].sort(), corners: layout.corners.map((c) => c.id).sort(), runs: layout.runs.length, layout };
  };
  const all = ["bottomLeft", "bottomRight", "topLeft", "topRight"];

  assert.deepStrictEqual(describe({}).edges, ["bottom"]);
  assert.deepStrictEqual(describe({}).corners, ["bottomLeft", "bottomRight"], "bottom channels sweep around both lower corners");
  assert.deepStrictEqual(describe({ edgeMode: "unknown" }).edges, ["bottom"]);
  assert.deepStrictEqual(describe({ edgeMode: "sides" }), { ...describe({ edgeMode: "sides" }), edges: ["left", "right"], corners: all, runs: 2 });
  const perimeter = describe({ edgeMode: "perimeter" });
  assert.deepStrictEqual([perimeter.edges, perimeter.corners, perimeter.runs], [["bottom", "left", "right", "top"], all, 1]);

  // Bottom seam suppressed (upper display of a stack): nothing to draw.
  assert.deepStrictEqual(describe({ suppressedEdges: { bottom: true } }).edges, []);
  assert.strictEqual(bloodFrameAt({ suppressedEdges: { bottom: true } }, { frames: 30 }).ops.length, 0);

  // Right display of a pair: the left corner is skipped and the channels run
  // flush past the seam so they continue onto the neighbouring display.
  const rightOfPair = describe({ suppressedEdges: { left: true } });
  assert.deepStrictEqual(rightOfPair.corners, ["bottomRight"]);
  const lead = rightOfPair.layout.channels.find((c) => c.kind === "lead");
  assert.ok(Math.min(...lead.xs) < 0, "runs flush past the left seam");

  // Sides: a single side seam is skipped; the center display of three keeps both sides framed.
  const leftSeam = describe({ edgeMode: "sides", suppressedEdges: { left: true } });
  assert.deepStrictEqual([leftSeam.edges, leftSeam.corners], [["right"], ["bottomRight", "topRight"]]);
  const centerSides = describe({ edgeMode: "sides", suppressedEdges: { left: true, right: true } });
  assert.deepStrictEqual([centerSides.edges, centerSides.corners], [["left", "right"], all]);
  const lowerSides = describe({ edgeMode: "sides", suppressedEdges: { top: true } });
  assert.deepStrictEqual([lowerSides.edges, lowerSides.corners], [["left", "right"], ["bottomLeft", "bottomRight"]]);

  // Perimeter on multi-monitor layouts.
  const perimLeft = describe({ edgeMode: "perimeter", suppressedEdges: { left: true } });
  assert.deepStrictEqual([perimLeft.edges, perimLeft.corners, perimLeft.runs], [["bottom", "right", "top"], ["bottomRight", "topRight"], 1]);
  const perimCenter = describe({ edgeMode: "perimeter", suppressedEdges: { left: true, right: true } });
  assert.deepStrictEqual([perimCenter.edges, perimCenter.corners, perimCenter.runs], [["bottom", "top"], all, 2], "center of three keeps its corners");
  const perimMiddle = describe({ edgeMode: "perimeter", suppressedEdges: { top: true, bottom: true } });
  assert.deepStrictEqual([perimMiddle.edges, perimMiddle.corners], [["left", "right"], all]);
  const perimGrid = describe({ edgeMode: "perimeter", suppressedEdges: { left: true, top: true } });
  assert.deepStrictEqual([perimGrid.edges, perimGrid.corners], [["bottom", "right"], ["bottomRight"]]);

  // Drawn output: nothing at all sits against a suppressed seam.
  const sidesLeftSeam = bloodFrameAt({ edgeMode: "sides", suppressedEdges: { left: true } }, { frames: 60 });
  assert.ok(sidesLeftSeam.ops.length > 0);
  assert.ok(sidesLeftSeam.ops.every((op) => mistExtent(op).every(([x]) => x > 1920 / 2)), "no channels on the left seam");
  const center = bloodFrameAt({ edgeMode: "perimeter", suppressedEdges: { left: true, right: true } }, { frames: 60 });
  for (const op of center.ops) {
    for (const [x, y] of mistExtent(op)) {
      const onSideMiddle = (x < 200 || x > 1720) && y > 300 && y < 780;
      assert.ok(!onSideMiddle, `center display: ${op.type} along a side seam at ${x.toFixed(0)},${y.toFixed(0)}`);
    }
  }
});

test("multiMonitorThemes - bloodlines isMirrored flips geometry, flow direction and sparks", () => {
  for (const edgeMode of ["bottom", "sides", "perimeter"]) {
    const plain = bloodFrameAt({ edgeMode }, { kicks: true, frames: 128 });
    const mirrored = bloodFrameAt({ edgeMode, isMirrored: true }, { kicks: true, frames: 128 });
    assert.strictEqual(mirrored.ops.length, plain.ops.length, edgeMode);
    let maxError = 0;
    plain.ops.forEach((op, i) => {
      const other = mirrored.ops[i];
      assert.strictEqual(other.type, op.type);
      assert.ok(Math.abs(other.globalAlpha - op.globalAlpha) < 1e-9);
      if (op.type === "stroke") {
        assert.strictEqual(other.path.length, op.path.length, `${edgeMode} op ${i}`);
        op.path.forEach((point, j) => {
          maxError = Math.max(maxError, Math.abs(other.path[j].x - (1920 - point.x)), Math.abs(other.path[j].y - point.y));
        });
      } else {
        const a = mistBox(op);
        const b = mistBox(other);
        maxError = Math.max(maxError, Math.abs(b.x0 - (1920 - a.x1)), Math.abs(b.x1 - (1920 - a.x0)), Math.abs(b.y0 - a.y0), Math.abs(b.y1 - a.y1));
      }
    });
    assert.ok(maxError < 1e-3, `${edgeMode}: max mirror error ${maxError}`);
    assert.ok(bloodPasses(mirrored).sparks.length > 0, "sparks are mirrored too");
  }

  // Flow direction flips: along the bottom, liquid flows left-to-right
  // normally and right-to-left when mirrored.
  const { getBloodlinesLayout } = window.ParalineBloodlines;
  const flowSign = (settings) => {
    const lead = getBloodlinesLayout(settings, 1920, 1080, "quality").channels.find((c) => c.kind === "lead");
    let sign = 0;
    for (let i = 1; i < lead.xs.length; i++) {
      if (lead.ys[i] > 1000 && lead.xs[i] > 400 && lead.xs[i] < 1500) sign += Math.sign((lead.xs[i] - lead.xs[i - 1]) * (lead.phase[i] - lead.phase[i - 1]));
    }
    return Math.sign(sign);
  };
  assert.strictEqual(flowSign({}), 1);
  assert.strictEqual(flowSign({ isMirrored: true }), -1);

  // Suppression is applied in screen space after mirroring.
  const mirroredSeam = getBloodlinesLayout({ edgeMode: "sides", isMirrored: true, suppressedEdges: { left: true } }, 1920, 1080, "quality");
  assert.deepStrictEqual([mirroredSeam.edges, mirroredSeam.corners.map((c) => c.id).sort()], [["right"], ["bottomRight", "topRight"]]);
  assert.ok(mirroredSeam.channels.every((c) => c.xs.every((x) => x > 960)));
});

test("multiMonitorThemes - bloodlines panoramic xOffset lines channels and flow up across displays", () => {
  loadTheme("bloodlines.js");
  const { getBloodlinesLayout } = window.ParalineBloodlines;
  const leftDisplay = getBloodlinesLayout({ suppressedEdges: { right: true }, panoramic: { xOffset: 0 } }, 1920, 1080, "quality");
  const rightDisplay = getBloodlinesLayout({ suppressedEdges: { left: true }, panoramic: { xOffset: 1920 } }, 1920, 1080, "quality");
  const primaries = (layout) => layout.channels.filter((c) => c.kind !== "tributary");
  const sampleAt = (channel, x) => {
    for (let i = 1; i < channel.xs.length; i++) {
      const x0 = channel.xs[i - 1];
      const x1 = channel.xs[i];
      if ((x0 - x) * (x1 - x) <= 0 && x0 !== x1) {
        const t = (x - x0) / (x1 - x0);
        return { y: channel.ys[i - 1] + (channel.ys[i] - channel.ys[i - 1]) * t, phase: channel.phase[i - 1] + (channel.phase[i] - channel.phase[i - 1]) * t };
      }
    }
    return null;
  };
  primaries(leftDisplay).forEach((channel, index) => {
    const twin = primaries(rightDisplay)[index];
    // Both displays draw the overlap just around the seam at the same height and flow phase.
    for (const globalX of [1900, 1910, 1920, 1930, 1940]) {
      const a = sampleAt(channel, globalX);
      const b = sampleAt(twin, globalX - 1920);
      assert.ok(a && b, `channel ${index} covers x=${globalX} on both displays`);
      assert.ok(Math.abs(a.y - b.y) < 0.5, `channel ${index} at ${globalX}: ${a.y} vs ${b.y}`);
      assert.ok(Math.abs(a.phase - b.phase) < 0.5, `phase at ${globalX}: ${a.phase} vs ${b.phase}`);
      // Flow phase along the bottom is the panoramic x coordinate.
      assert.ok(Math.abs(a.phase - globalX) < 0.5);
    }
  });

  // Drawn streams match across the seam: in the overlap both displays cover
  // the same global x with the same liquid (tail / head, per stream subpath).
  const streamIntervals = (settings, frameCount) => {
    loadTheme("bloodlines.js");
    const time = runBloodFrames(constantBloodFrames(frameCount, 0.6), 0, settings);
    const ctx = createMistContext();
    drawBlood(ctx, { time: time + 1 / 60, smoothedLevel: 0.6, settings });
    const p = bloodPasses(ctx);
    const intervals = [];
    for (const op of [...p.tails, ...p.heads]) {
      let current = null;
      for (const item of op.path) {
        if (item.kind === "move") {
          current = { style: op.strokeStyle, x0: Infinity, x1: -Infinity };
          intervals.push(current);
        }
        const gx = item.x + settings.panoramic.xOffset;
        current.x0 = Math.min(current.x0, gx);
        current.x1 = Math.max(current.x1, gx);
      }
    }
    return intervals;
  };
  let checked = 0;
  for (const frameCount of [60, 75, 90, 105, 120, 135]) {
    const left = streamIntervals({ suppressedEdges: { right: true }, panoramic: { xOffset: 0 } }, frameCount);
    const right = streamIntervals({ suppressedEdges: { left: true }, panoramic: { xOffset: 1920 } }, frameCount);
    for (let gx = 1898; gx <= 1942; gx += 4) {
      const nearEnd = [...left, ...right].some((iv) => Math.abs(iv.x0 - gx) < 1.5 || Math.abs(iv.x1 - gx) < 1.5);
      if (nearEnd) continue;
      const covered = (intervals) => [...new Set(intervals.filter((iv) => iv.x0 <= gx && iv.x1 >= gx).map((iv) => iv.style))].sort();
      assert.deepStrictEqual(covered(right), covered(left), `frame ${frameCount}, global x ${gx}`);
      if (covered(left).length) checked += 1;
    }
  }
  assert.ok(checked >= 10, `liquid crossed the seam in ${checked} samples`);

  // xOffset shifts the channel undulation like a phase: a display at offset
  // 600 has the shape the offset-0 display has 600 px later.
  const base = getBloodlinesLayout({ suppressedEdges: { left: true, right: true }, edgeMode: "bottom", panoramic: { xOffset: 0 } }, 3840, 1080, "quality");
  const shifted = getBloodlinesLayout({ suppressedEdges: { left: true, right: true }, edgeMode: "bottom", panoramic: { xOffset: 600 } }, 1920, 1080, "quality");
  const lead = (layout) => layout.channels.find((c) => c.kind === "lead");
  for (const x of [300, 700, 1100, 1500]) {
    assert.ok(Math.abs(sampleAt(lead(shifted), x).y - sampleAt(lead(base), x + 600).y) < 0.5, `shape at ${x}`);
  }
});

test("multiMonitorThemes - bloodlines bass kicks send a velvet heartbeat surge through the channels", () => {
  loadTheme("bloodlines.js");
  const snapshot = () => window.ParalineBloodlines.getBloodlinesSnapshot();
  const quiet = { bass: 0.2, mids: 0.2, highs: 0.05 };
  let time = runBloodFrames(steadyCrystalFrames(120, 0.2, quiet));
  assert.strictEqual(snapshot().surges.length, 0, "steady bass launches no heartbeat");
  assert.strictEqual(snapshot().bloom, 0);
  const measure = () => {
    const ctx = createMistContext();
    drawBlood(ctx, { time: (time += 1 / 60), smoothedLevel: 0.2, audioBands: quiet });
    return bloodPasses(ctx);
  };
  const before = measure();
  assert.strictEqual(before.surgeCores.length, 0);

  // Kick: bass jumps while the overall level stays put.
  const kick = [0.45, 0.7, 0.75].map((bass) => ({ level: 0.2, bands: { bass, mids: 0.2, highs: 0.05 } }));
  const trace = [];
  for (const frame of kick) {
    time = runBloodFrames([frame], time);
    trace.push(snapshot().bloom);
  }
  assert.strictEqual(snapshot().surges.length, 1, "one heartbeat per kick");
  const early = measure();
  for (let i = 0; i < 30; i++) {
    time = runBloodFrames(steadyCrystalFrames(1, 0.2, quiet), time);
    trace.push(snapshot().bloom);
  }
  const later = measure();

  // The surge races outward from the bottom center toward both corners.
  const spread = (p) => Math.max(...p.surgeCores.flatMap((op) => op.path.map((item) => Math.abs(item.x - 960))));
  assert.ok(early.surgeCores.length > 0 && later.surgeCores.length > 0);
  assert.ok(spread(later) > spread(early) + 200, `surge front ${spread(early).toFixed(0)} -> ${spread(later).toFixed(0)} px from center`);
  const progress = snapshot().surges[0].progress;
  assert.ok(progress > 0.3 && progress < 0.45, `progress ${progress}`);

  // Calm attack and smooth decay: luminous breathing, never a strobe.
  const peak = Math.max(...trace);
  const steps = trace.slice(1).map((value, i) => Math.abs(value - trace[i]));
  assert.ok(peak > 0.5, `bloom peak ${peak}`);
  assert.ok(trace[0] < peak * 0.3, "no instant flash");
  assert.ok(Math.max(...steps) < 0.15, `largest step ${Math.max(...steps)}`);
  assert.ok(Math.max(...early.aura.map((op) => op.globalAlpha)) > Math.max(...before.aura.map((op) => op.globalAlpha)), "edge glow blooms");
  assert.ok(Math.max(...early.halos.map((op) => op.globalAlpha)) > Math.max(...before.halos.map((op) => op.globalAlpha)));

  // The heartbeat reaches the ends and settles within ~2.5 s.
  time = runBloodFrames(steadyCrystalFrames(120, 0.2, quiet), time);
  assert.strictEqual(snapshot().surges.length, 0);
  assert.ok(snapshot().bloom < 0.1, `bloom ${snapshot().bloom}`);

  // Rapid kicks overlap, capped at three heartbeats in flight.
  const bar = [...kick, ...constantBloodFrames(12, 0.2, quiet)];
  let maxInFlight = 0;
  for (let i = 0; i < 8; i++) {
    time = runBloodFrames(bar, time);
    maxInFlight = Math.max(maxInFlight, snapshot().surges.length);
  }
  assert.strictEqual(maxInFlight, 3);
});

test("multiMonitorThemes - bloodlines mids drive the liquid flow and astrolabe drift", () => {
  const flowAfter = (bands, settings = {}) => {
    loadTheme("bloodlines.js");
    runBloodFrames(constantBloodFrames(120, 0.4, bands), 0, settings);
    return window.ParalineBloodlines.getBloodlinesSnapshot();
  };
  const still = flowAfter({ bass: 0.4, mids: 0.05, highs: 0.4 });
  const flowing = flowAfter({ bass: 0.4, mids: 0.85, highs: 0.4 });
  assert.ok(flowing.flowSpeed > still.flowSpeed * 2, `flow ${still.flowSpeed} -> ${flowing.flowSpeed} px/s`);
  assert.ok(flowing.flowPos > still.flowPos * 2);
  assert.ok(flowing.rotation > still.rotation * 1.8, `astrolabe ${still.rotation} -> ${flowing.rotation} rad`);
  // The astrolabe turns imperceptibly: a few degrees in two seconds.
  assert.ok(flowing.rotation < (5 * Math.PI) / 180);
  // The liquid glides calmly: tens of px per second, never racing.
  assert.ok(still.flowSpeed > 20 && flowing.flowSpeed < 90, `${still.flowSpeed} ${flowing.flowSpeed}`);

  // Streams visibly travel along the channel between frames.
  loadTheme("bloodlines.js");
  let time = runBloodFrames(constantBloodFrames(60, 0.5));
  const crestStarts = () => {
    const ctx = createMistContext();
    drawBlood(ctx, { time: (time += 1 / 60), smoothedLevel: 0.5 });
    return bloodPasses(ctx).crests.flatMap((op) => op.path.filter((item) => item.kind === "move").map((item) => item.x));
  };
  const first = crestStarts();
  time = runBloodFrames(constantBloodFrames(29, 0.5), time);
  const second = crestStarts();
  const moved = first.filter((x) => x > 300 && x < 1600).map((x) => Math.min(...second.map((other) => Math.abs(other - x - 25))));
  assert.ok(moved.length > 0 && moved.filter((d) => d < 6).length >= moved.length * 0.6, "crests advance ~25 px in half a second");

  // Motion style presets and the Movement Speed slider (30 = balanced).
  const speed = (settings) => flowAfter({ bass: 0.4, mids: 0.4, highs: 0.4 }, settings).flowSpeed;
  const calm = speed({ motionStyle: "calm" });
  const balanced = speed({ motionStyle: "balanced" });
  const energetic = speed({ motionStyle: "energetic" });
  assert.ok(calm < balanced && balanced < energetic);
  assert.ok(Math.abs(speed({ motionStyle: "custom", customSpeed: 30 }) - balanced) < 1e-9);
  assert.ok(speed({ motionStyle: "custom", customSpeed: 90 }) > energetic);
});

test("multiMonitorThemes - bloodlines highs ignite molten-gold sparks at forks and crests", () => {
  loadTheme("bloodlines.js");
  const snapshot = () => window.ParalineBloodlines.getBloodlinesSnapshot();
  const dark = { bass: 0.35, mids: 0.35, highs: 0.1 };
  let time = runBloodFrames(steadyCrystalFrames(120, 0.35, dark));
  assert.strictEqual(snapshot().sparks, 0, "no sparks without treble transients");

  time = runBloodFrames([{ level: 0.35, bands: { bass: 0.35, mids: 0.35, highs: 0.5 } }], time);
  assert.ok(snapshot().sparkle > 0.5 && snapshot().sparks >= 4, `sparkle ${snapshot().sparkle}, sparks ${snapshot().sparks}`);
  time = runBloodFrames(steadyCrystalFrames(5, 0.35, dark), time);
  const ctx = createMistContext();
  drawBlood(ctx, { time: (time += 1 / 60), smoothedLevel: 0.35, audioBands: dark });
  const sparks = bloodPasses(ctx).sparks;
  assert.ok(sparks.length > 0);
  // Every spark sits on a carved channel (a fork or a stream crest).
  const layout = window.ParalineBloodlines.getBloodlinesLayout({}, 1920, 1080, "quality");
  for (const op of sparks) {
    for (const arc of op.path.filter((item) => item.kind === "arc")) {
      let best = Infinity;
      for (const channel of layout.channels) {
        for (let i = 0; i < channel.xs.length; i++) best = Math.min(best, Math.hypot(channel.xs[i] - arc.x, channel.ys[i] - arc.y));
      }
      assert.ok(best < 6, `spark ${best.toFixed(1)} px off the channels`);
    }
  }

  // Sparks are brief.
  time = runBloodFrames(steadyCrystalFrames(50, 0.35, dark), time);
  assert.strictEqual(snapshot().sparks, 0);

  // Performance mode lights fewer sparks for the same transient.
  const burst = (performanceMode) => {
    loadTheme("bloodlines.js");
    let t = runBloodFrames(steadyCrystalFrames(120, 0.35, dark), 0, {}, performanceMode);
    t = runBloodFrames([{ level: 0.35, bands: { bass: 0.35, mids: 0.35, highs: 0.5 } }], t, {}, performanceMode);
    return snapshot().sparks;
  };
  assert.ok(burst("performance") < burst("quality"), `${burst("performance")} vs ${burst("quality")}`);
});

test("multiMonitorThemes - bloodlines liquid fullness swells tributaries and drains calmly", () => {
  loadTheme("bloodlines.js");
  const snapshot = () => window.ParalineBloodlines.getBloodlinesSnapshot();
  const silent = { bass: 0, mids: 0, highs: 0 };
  const loud = { bass: 0.7, mids: 0.7, highs: 0.7 };
  let time = 0;
  const frame = (level, bands) => {
    const ctx = createMistContext();
    drawBlood(ctx, { time: (time += 1 / 60), smoothedLevel: level, audioBands: bands, settings: { edgeMode: "perimeter" } });
    return bloodPasses(ctx);
  };
  const coreLength = (p) => [...p.tails, ...p.heads].reduce((sum, op) => sum + bloodPolylineLength(op), 0);

  // Silence: a calm smoldering current on the primary channels; tributaries stay dry.
  time = runBloodFrames(constantBloodFrames(120, 0, silent), 0, { edgeMode: "perimeter" });
  const quiet = frame(0, silent);
  assert.strictEqual(quiet.heads.length, 2, "lead and primary streams only");
  assert.ok(coreLength(quiet) > 500, "the current never disappears");
  assert.ok(quiet.beds.length === 1, "carved beds stay visible");
  assert.ok(snapshot().flowSpeed > 15, "still gliding");

  // Music swells: tributaries fill and everything glows richer.
  time = runBloodFrames(constantBloodFrames(30, 0.7, loud), time, { edgeMode: "perimeter" });
  const halfSecond = snapshot().fullness;
  time = runBloodFrames(constantBloodFrames(150, 0.7, loud), time, { edgeMode: "perimeter" });
  const full = frame(0.7, loud);
  assert.ok(halfSecond > 0.4 && halfSecond < snapshot().fullness);
  assert.strictEqual(full.heads.length, 3, "tributaries carry liquid");
  assert.ok(coreLength(full) > coreLength(quiet) * 1.8, `core ${coreLength(quiet).toFixed(0)} -> ${coreLength(full).toFixed(0)} px`);
  assert.ok(Math.max(...full.halos.map((op) => op.globalAlpha)) > Math.max(...quiet.halos.map((op) => op.globalAlpha)));

  // Silence again: the liquid drains slowly, no snap.
  const drain = [];
  for (let i = 0; i < 30; i++) {
    time = runBloodFrames([{ level: 0, bands: silent }], time, { edgeMode: "perimeter" });
    drain.push(snapshot().fullness);
  }
  assert.ok(drain[drain.length - 1] > 0.7, `after 0.5 s fullness is ${drain[drain.length - 1]}`);
  assert.ok(Math.max(...drain.slice(1).map((v, i) => drain[i] - v)) < 0.02);
});

test("multiMonitorThemes - bloodlines palettes and custom colors with invalid fallback", () => {
  const colorsFor = (settings) => {
    const p = bloodPasses(bloodFrameAt(settings, { frames: 20 }), [[0, 0, 0], [0, 0, 0], [0, 0, 0]]);
    const strokes = bloodFrameAt(settings, { frames: 20 }).ops.filter((op) => op.type === "stroke");
    return { styles: new Set(strokes.map((op) => op.strokeStyle)), p };
  };
  const hex = (value) => [1, 3, 5].map((i) => parseInt(value.slice(i, i + 2), 16));
  const expectPalette = (settings, palette) => {
    const { styles } = colorsFor(settings);
    const colors = bloodColors(palette);
    for (const name of ["bed", "halo", "tail", "head", "crest", "astro"]) {
      assert.ok(styles.has(colors[name]), `${JSON.stringify(settings)}: ${name} ${colors[name]}`);
    }
  };
  expectPalette({}, BLOOD_PALETTE);
  expectPalette({ colorStyle: "unknown" }, BLOOD_PALETTE);
  expectPalette({ colorStyle: "winterBlood" }, ["#bae6fd", "#9f1239", "#e2e8f0"].map(hex));
  expectPalette({ colorStyle: "wildfire" }, ["#064e3b", "#10b981", "#fde047"].map(hex));
  expectPalette({ colorStyle: "obsidianGold" }, ["#451a03", "#d97706", "#fef08a"].map(hex));

  // Velvety, never neon: the liquid head is crimson pulled toward the dark base.
  const head = bloodColors(BLOOD_PALETTE).head;
  assert.strictEqual(head, "rgb(172, 17, 53)");

  // Custom: [channel base, stream core, highlight].
  expectPalette({ colorStyle: "custom", customColors: ["#1c1917", "#7f1d1d", "#fbbf24"] }, ["#1c1917", "#7f1d1d", "#fbbf24"].map(hex));
  // Invalid entries are dropped: two valid -> base and core with a lightened
  // highlight; one valid -> darkened base, core, lightened highlight.
  const two = ["#1c1917", "#7f1d1d"].map(hex);
  expectPalette({ colorStyle: "custom", customColors: ["#1c1917", "valar", "#7f1d1d"] }, [two[0], two[1], two[1].map((v) => Math.round(v + (255 - v) * 0.45))]);
  const one = hex("#7f1d1d");
  expectPalette({ colorStyle: "custom", customColors: [null, "#7f1d1d", 12] },
    [one.map((v) => Math.round(v * 0.45)), one, one.map((v) => Math.round(v + (255 - v) * 0.45))]);
  for (const customColors of [["morghulis", 7, null], "#ffffff", undefined, []]) {
    expectPalette({ colorStyle: "custom", customColors }, BLOOD_PALETTE);
  }

  // Editing custom colors live updates the streams without reloading.
  loadTheme("bloodlines.js");
  const live = (customColors, time) => {
    const ctx = createMistContext();
    drawBlood(ctx, { time, smoothedLevel: 0.5, settings: { colorStyle: "custom", customColors } });
    return new Set(ctx.ops.map((op) => op.strokeStyle));
  };
  assert.ok(live(["#102030", "#405060", "#a0b0c0"], 0.016).has(bloodColors(["#102030", "#405060", "#a0b0c0"].map(hex)).head));
  assert.ok(live(["#300000", "#900000", "#ffd000"], 0.032).has(bloodColors(["#300000", "#900000", "#ffd000"].map(hex)).head));
});

test("multiMonitorThemes - bloodlines freezes on pause and survives clock resets", () => {
  loadTheme("bloodlines.js");
  const snapshot = () => window.ParalineBloodlines.getBloodlinesSnapshot();
  const settings = { edgeMode: "perimeter" };
  let time = runBloodFrames(bloodKickFrames(100), 0, settings);
  time = runBloodFrames([{ level: 0.65, bands: { bass: 0.95, mids: 0.65, highs: 0.9 } }], time, settings);
  const first = createMistContext();
  drawBlood(first, { time: (time += 1 / 60), smoothedLevel: 0.65, audioBands: { bass: 0.95, mids: 0.65, highs: 0.9 }, settings });
  const frozen = snapshot();
  assert.ok(frozen.surges.length > 0 && frozen.sparks > 0 && frozen.bloom > 0, "heartbeats, sparks and bloom are in flight");

  // Paused: the same timestamp repeats. Louder input must not move anything.
  for (let i = 0; i < 5; i++) {
    const again = createMistContext();
    drawBlood(again, { time, smoothedLevel: 1, audioBands: { bass: 1, mids: 1, highs: 1 }, settings });
    assert.deepStrictEqual(again.drawn, first.drawn);
    assert.deepStrictEqual(again.ops.map((op) => op.globalAlpha), first.ops.map((op) => op.globalAlpha));
    assert.deepStrictEqual(snapshot(), frozen);
  }
  drawBlood(createMistQuietContext(), { time: NaN, smoothedLevel: 1, settings });
  assert.deepStrictEqual(snapshot(), frozen);

  // Backward clock jump: one small step, no catch-up.
  drawBlood(createMistQuietContext(), { time: 0.5, smoothedLevel: 0.65, audioBands: { bass: 0.25, mids: 0.65, highs: 0.15 }, settings });
  const reset = snapshot();
  assert.ok(Math.abs(reset.simTime - frozen.simTime - 1 / 60) < 1e-9);
  assert.ok(Math.abs(reset.surges[0].progress - frozen.surges[0].progress - 1 / 60 / 1.5) < 1e-9);
  assert.ok(reset.flowPos - frozen.flowPos < 2, "flow advances one frame only");

  // Long stall: the forward jump is capped at 50 ms.
  drawBlood(createMistQuietContext(), { time: 40, smoothedLevel: 0.65, audioBands: { bass: 0.25, mids: 0.65, highs: 0.15 }, settings });
  assert.ok(Math.abs(snapshot().simTime - reset.simTime - 0.05) < 1e-9);
});

test("multiMonitorThemes - bloodlines dual-theme layer opacity scales every pass", () => {
  const frames = [...bloodKickFrames(100), { level: 0.65, bands: { bass: 0.95, mids: 0.65, highs: 0.9 } }, ...bloodKickFrames(4)];
  const settings = { edgeMode: "perimeter" };
  const last = { bass: 0.25, mids: 0.65, highs: 0.15 };

  loadTheme("bloodlines.js");
  let time = runBloodFrames(frames, 0, settings);
  const direct = createMistContext();
  drawBlood(direct, { time: time + 1 / 60, smoothedLevel: 0.65, audioBands: last, settings });

  loadTheme("bloodlines.js");
  time = runBloodFrames(frames, 0, settings);
  const target = createMistContext();
  drawBlood(createLayerProxy(target, 0.5), { time: time + 1 / 60, smoothedLevel: 0.65, audioBands: last, settings });

  const p = bloodPasses(direct);
  for (const name of ["haze", "pools", "astro", "beds", "halos", "heads", "crests", "surgeCores", "sparks"]) {
    assert.ok(p[name].length > 0, `${name} included`);
  }
  assert.strictEqual(target.ops.length, direct.ops.length);
  target.ops.forEach((op, i) => {
    assert.strictEqual(op.type, direct.ops[i].type);
    assert.ok(Math.abs(op.globalAlpha - direct.ops[i].globalAlpha * 0.5) < 1e-9, `op ${i}`);
  });
  assert.ok(target.ops.every((op) => op.shadowBlur === 0));
  assert.strictEqual(target.shadowBlur, 0);
  assert.strictEqual(direct.globalAlpha, 1, "globalAlpha is reset before restore()");
});

test("multiMonitorThemes - bloodlines falls back to smoothedLevel for missing bands", () => {
  const snapshot = () => window.ParalineBloodlines.getBloodlinesSnapshot();
  const near = (a, b) => Math.abs(a - b) < 0.01;

  loadTheme("bloodlines.js");
  runBloodFrames(Array.from({ length: 90 }, () => ({ level: 0.5 })));
  let s = snapshot();
  assert.ok(near(s.bass, 0.5) && near(s.mids, 0.5) && near(s.highs, 0.5), JSON.stringify(s));

  loadTheme("bloodlines.js");
  runBloodFrames(constantBloodFrames(90, 0.2, { bass: 0.8 }));
  s = snapshot();
  assert.ok(near(s.bass, 0.8) && near(s.mids, 0.2) && near(s.highs, 0.2), JSON.stringify(s));

  loadTheme("bloodlines.js");
  runBloodFrames(constantBloodFrames(90, 0.35, { bass: NaN, mids: "0.9", highs: Infinity }));
  s = snapshot();
  assert.ok(near(s.bass, 0.35) && near(s.mids, 0.35) && near(s.highs, 0.35), JSON.stringify(s));
  loadTheme("bloodlines.js");
  runBloodFrames(constantBloodFrames(90, 0.35, { bass: 3, mids: 0.35, highs: -1 }));
  s = snapshot();
  assert.ok(near(s.bass, 1) && near(s.highs, 0), JSON.stringify(s));

  // Level-only input (simulated audio / older helpers / Linux) still beats.
  loadTheme("bloodlines.js");
  let time = runBloodFrames(steadyLevels(120, 0.2).map((level) => ({ level })));
  assert.strictEqual(snapshot().surges.length, 0);
  time = runBloodFrames(hitLevels(0.2, 0.8, 6, 0).map((level) => ({ level })), time);
  assert.strictEqual(snapshot().surges.length, 1);
  const ctx = createMistContext();
  drawBlood(ctx, { time: time + 1 / 60, smoothedLevel: 0.4 });
  const p = bloodPasses(ctx);
  assert.ok(p.aura.length && p.beds.length && p.halos.length && p.heads.length && p.crests.length);

  // Sensitivity presets and the custom slider (30 = medium).
  const { getBloodlinesAudioMultiplier } = window.ParalineBloodlines;
  assert.strictEqual(getBloodlinesAudioMultiplier({}), 3.0);
  assert.strictEqual(getBloodlinesAudioMultiplier({ sensitivity: "low" }), 2.2);
  assert.strictEqual(getBloodlinesAudioMultiplier({ sensitivity: "medium" }), 3.0);
  assert.strictEqual(getBloodlinesAudioMultiplier({ sensitivity: "high" }), 4.2);
  assert.ok(Math.abs(getBloodlinesAudioMultiplier({ sensitivity: "custom", customSensitivity: 30 }) - 3.0) < 1e-9);
  assert.ok(Math.abs(getBloodlinesAudioMultiplier({ sensitivity: "custom", customSensitivity: 60 }) - 6.0) < 1e-9);
  assert.ok(Math.abs(getBloodlinesAudioMultiplier({ sensitivity: "custom", customSensitivity: 1 }) - 0.15) < 1e-9);
  assert.ok(Math.abs(getBloodlinesAudioMultiplier({ sensitivity: "custom", customSensitivity: 100 }) - 10) < 1e-9);
  assert.strictEqual(getBloodlinesAudioMultiplier({ sensitivity: "custom" }), 3.0);
});

// --- Polaris ---

// Records nothing but supports the transforms Polaris uses for its glows.
function createPolarisQuietContext() {
  return { ...createMistQuietContext(), translate() {}, scale() {}, setTransform() {}, drawImage() {}, clearRect() {} };
}


// Recording context with transforms: every path point is stored in screen
// coordinates (translate/scale applied), so glows drawn in a unit space can be
// checked against the screen.
function createPolarisContext() {
  const ctx = createRecordingContext();
  ctx.ops = [];
  ctx.images = [];
  ctx.globalCompositeOperation = "source-over";
  let matrix = [1, 0, 0, 1, 0, 0];
  const stack = [];
  let path = [];
  const apply = (x, y) => [matrix[0] * x + matrix[2] * y + matrix[4], matrix[1] * x + matrix[3] * y + matrix[5]];
  ctx.save = () => { stack.push(matrix.slice()); };
  ctx.restore = () => { if (stack.length) matrix = stack.pop(); };
  ctx.translate = (x, y) => { matrix[4] += matrix[0] * x + matrix[2] * y; matrix[5] += matrix[1] * x + matrix[3] * y; };
  ctx.scale = (sx, sy) => { matrix[0] *= sx; matrix[1] *= sx; matrix[2] *= sy; matrix[3] *= sy; };
  ctx.setTransform = (a, b, c, d, e, f) => { matrix = [a, b, c, d, e, f]; };
  ctx.beginPath = () => { path = []; };
  ctx.moveTo = (x, y) => { path.push(apply(x, y)); };
  ctx.lineTo = (x, y) => { path.push(apply(x, y)); };
  ctx.rect = (x, y, w, h) => { path.push(apply(x, y), apply(x + w, y + h)); };
  ctx.arc = (x, y, r) => { path.push(apply(x - r, y - r), apply(x + r, y + r)); };
  ctx.closePath = () => {};
  ctx.clearRect = () => {};
  const gradient = (kind) => ({ kind, stops: [], addColorStop(p, c) { this.stops.push([p, c]); } });
  ctx.createLinearGradient = () => gradient("linear");
  ctx.createRadialGradient = () => gradient("radial");
  const record = (type, extra) => ctx.ops.push({
    type, globalAlpha: ctx.globalAlpha, shadowBlur: ctx.shadowBlur, composite: ctx.globalCompositeOperation, path: path.slice(), ...extra
  });
  ctx.fill = () => record("fill", { fillStyle: ctx.fillStyle });
  ctx.stroke = () => record("stroke", { strokeStyle: ctx.strokeStyle });
  ctx.drawImage = (...args) => ctx.images.push({ args, globalAlpha: ctx.globalAlpha, smoothing: ctx.imageSmoothingEnabled });
  return ctx;
}

function drawPolarisFrame(ctx, overrides = {}) {
  window.ParalinePolaris.drawPolaris({
    context: ctx,
    width: 1920,
    height: 1080,
    time: 1.0,
    smoothedLevel: 0.4,
    performanceMode: "quality",
    ...overrides,
    settings: {
      colorStyle: "polar",
      intensity: "medium",
      density: "medium",
      motionStyle: "balanced",
      frostParticles: "subtle",
      suppressedEdges: { left: false, right: false, top: false, bottom: false },
      isMirrored: false,
      panoramic: null,
      ...(overrides.settings || {})
    }
  });
}

// The renderer's audio path on a synthetic 120 BPM track: helper RMS x 3,
// smoothed with response 0.2 per frame (bands the same). Returns frames of
// { level, bands, kick, hat } at 60 FPS. The overall level barely moves.
function polarisTrack(seconds, { loud = 1, kicks = true, hats = true, melody = true } = {}) {
  let seed = 12345;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const c01 = (v) => Math.max(0, Math.min(1, v));
  let level = 0.2;
  const bands = { bass: 0.2, mids: 0.2, highs: 0.1 };
  const frames = [];
  for (let f = 0, t = 0; f < Math.round(seconds * 60); f++) {
    t += 1 / 60;
    const kick = kicks ? Math.exp(-((t * 2) % 1) * 9) : 0;
    const hat = hats ? Math.exp(-(((t * 4) + 0.5) % 1) * 22) : 0;
    const tune = melody ? 0.5 + 0.5 * Math.sin(t * 1.3) * Math.sin(t * 0.37 + 1) : 0.5;
    level += (c01(loud * (0.12 + 0.06 * kick + 0.03 * tune + 0.01 * (rand() - 0.5)) * 3) + 0.003 - level) * 0.2;
    const raw = {
      bass: loud * (0.08 + 0.2 * kick + 0.01 * rand()),
      mids: loud * (0.08 + 0.07 * tune + 0.01 * rand()),
      highs: loud * (0.05 + 0.09 * hat + 0.01 * rand())
    };
    for (const k of ["bass", "mids", "highs"]) bands[k] += (c01(raw[k] * 3) - bands[k]) * 0.2;
    frames.push({ t, level, bands: { ...bands }, kick, hat });
  }
  return frames;
}

function runPolarisFrames(frames, startTime = 0, settings = {}, performanceMode = "quality", size = {}) {
  let time = startTime;
  for (const frame of frames) {
    time += 1 / 60;
    drawPolarisFrame(createPolarisQuietContext(), { time, smoothedLevel: frame.level, audioBands: frame.bands, settings, performanceMode, ...size });
  }
  return time;
}

const polarisSnapshot = () => window.ParalinePolaris.getPolarisSnapshot();

test("multiMonitorThemes - polaris draws soft vector atmosphere without shadowBlur", () => {
  loadTheme("polaris.js");
  const frames = polarisTrack(3);
  let time = runPolarisFrames(frames.slice(0, -1));
  const ctx = createPolarisContext();
  const last = frames[frames.length - 1];
  drawPolarisFrame(ctx, { time: time + 1 / 60, smoothedLevel: last.level, audioBands: last.bands });

  assert.ok(ctx.ops.length > 20);
  assert.ok(ctx.ops.every((op) => op.shadowBlur === 0), "no shadowBlur anywhere");
  assert.strictEqual(ctx.strokes.length, 0, "no lines: everything is soft fills");
  assert.strictEqual(ctx.globalAlpha, 1);
  assert.strictEqual(ctx.shadowBlur, 0);
  assert.strictEqual(ctx.globalCompositeOperation, "source-over");
  assert.ok(ctx.ops.every((op) => op.composite === "source-over"), "normal blending keeps the light icy, never mint");

  // Atmosphere first (gradient fills), frost particles last (solid fills).
  const gradients = ctx.ops.filter((op) => typeof op.fillStyle === "object");
  const solids = ctx.ops.filter((op) => typeof op.fillStyle === "string");
  assert.ok(gradients.length > 0 && solids.length > 0);
  assert.ok(Math.max(...gradients.map((op) => ctx.ops.indexOf(op))) < Math.min(...solids.map((op) => ctx.ops.indexOf(op))));
  // Every gradient feathers to (nearly) nothing at its far end.
  for (const op of gradients) {
    const lastStop = op.fillStyle.stops[op.fillStyle.stops.length - 1][1];
    const alpha = Number(/,\s*([\d.]+)\)$/.exec(lastStop)[1]);
    assert.ok(alpha <= 0.12 + 1e-9, `gradient ends at alpha ${alpha}`);
  }
  // Frost particles are tiny and faint.
  const radii = solids.flatMap((op) => {
    const r = [];
    for (let i = 0; i + 1 < op.path.length; i += 3) r.push((op.path[i + 2][0] - op.path[i + 1][0]) / 2);
    return r;
  });
  assert.ok(Math.max(...solids.map((op) => op.globalAlpha)) <= 0.6 + 1e-9);
  assert.ok(radii.every((r) => r > 0 && r <= 1.5 * 1 * 2.6 + 1e-6), `particle radii up to ${Math.max(...radii)}`);
});

test("multiMonitorThemes - polaris keeps the center clear on every screen shape", () => {
  for (const [width, height] of [[1920, 1080], [1080, 1920], [3440, 1440], [3840, 2160], [1280, 720], [800, 600]]) {
    for (const performanceMode of ["quality", "performance"]) {
      loadTheme("polaris.js");
      const settings = { intensity: "high", density: "high", frostParticles: "rich" };
      const frames = polarisTrack(4, { loud: 1.4 });
      let time = runPolarisFrames(frames, 0, settings, performanceMode, { width, height });
      const ctx = createPolarisContext();
      drawPolarisFrame(ctx, { time: time + 1 / 60, smoothedLevel: 0.9, audioBands: { bass: 1, mids: 1, highs: 1 }, settings, performanceMode, width, height });
      const box = { x0: width * 0.15, x1: width * 0.85, y0: height * 0.15, y1: height * 0.85 };
      for (const op of ctx.ops) {
        for (const [x, y] of op.path) {
          const inside = x > box.x0 + 0.5 && x < box.x1 - 0.5 && y > box.y0 + 0.5 && y < box.y1 - 0.5;
          assert.ok(!inside, `${width}x${height} ${performanceMode}: ${op.type} at ${x.toFixed(1)},${y.toFixed(1)}`);
        }
      }
    }
  }
});

test("multiMonitorThemes - polaris reacts to the music even when the level barely moves", () => {
  // Renderer-realistic 120 BPM track: the smoothed level stays within a
  // narrow range, yet kicks, hi-hats and melody all have to be visible.
  loadTheme("polaris.js");
  const frames = polarisTrack(10);
  const levels = frames.slice(240).map((f) => f.level);
  assert.ok(Math.max(...levels) - Math.min(...levels) < 0.3, "the level itself is fairly steady");

  const trace = [];
  let time = 0;
  frames.forEach((frame, i) => {
    time += 1 / 60;
    drawPolarisFrame(createPolarisQuietContext(), { time, smoothedLevel: frame.level, audioBands: frame.bands });
    if (i >= 240) trace.push({ ...frame, ...polarisSnapshot() });
  });
  const byPhase = (key) => {
    const bins = Array.from({ length: 10 }, () => []);
    trace.forEach((r) => bins[Math.floor(((r.t * 2) % 1) * 10)].push(r[key]));
    return bins.map((b) => b.reduce((a, c) => a + c, 0) / b.length);
  };
  // Bass: the light breathes out on every kick and settles between them.
  const glow = byPhase("bassGlow");
  assert.ok(Math.max(...glow) - Math.min(...glow) > 0.35, `bass glow beat swing ${(Math.max(...glow) - Math.min(...glow)).toFixed(2)}`);
  assert.ok(glow.indexOf(Math.max(...glow)) <= 3, "peaks right after the kick");
  // Smooth, never a flash: small frame-to-frame steps.
  const steps = trace.slice(1).map((r, i) => Math.abs(r.bassGlow - trace[i].bassGlow));
  assert.ok(Math.max(...steps) < 0.12, `largest glow step ${Math.max(...steps).toFixed(3)}`);
  // Highs: hi-hats raise the shimmer.
  const shimmer = trace.map((r) => r.shimmer);
  assert.ok(Math.max(...shimmer) > 0.35 && Math.max(...shimmer) - Math.min(...shimmer) > 0.25);

  // The drawn atmosphere follows: brighter light ops at the beat peak than the trough.
  const lightAt = (seconds) => {
    loadTheme("polaris.js");
    const upto = polarisTrack(seconds);
    const t = runPolarisFrames(upto.slice(0, -1));
    const ctx = createPolarisContext();
    const f = upto[upto.length - 1];
    drawPolarisFrame(ctx, { time: t + 1 / 60, smoothedLevel: f.level, audioBands: f.bands });
    return ctx.ops.filter((op) => typeof op.fillStyle === "object").reduce((sum, op) => sum + op.globalAlpha, 0);
  };
  const peak = lightAt(8.1);
  const trough = lightAt(8.45);
  assert.ok(peak > trough * 1.2, `light at peak ${peak.toFixed(2)} vs trough ${trough.toFixed(2)}`);

  // A steady tone at the same level gives a calm, unchanging atmosphere.
  loadTheme("polaris.js");
  const steady = polarisTrack(8, { kicks: false, hats: false, melody: false });
  time = 0;
  const calm = [];
  steady.forEach((frame, i) => {
    time += 1 / 60;
    drawPolarisFrame(createPolarisQuietContext(), { time, smoothedLevel: frame.level, audioBands: frame.bands });
    if (i >= 300) calm.push(polarisSnapshot().bassGlow);
  });
  assert.ok(Math.max(...calm) - Math.min(...calm) < 0.08, `steady tone glow range ${(Math.max(...calm) - Math.min(...calm)).toFixed(3)}`);
});

test("multiMonitorThemes - polaris mids reshape and stir the mist", () => {
  const stirAfter = (melody) => {
    loadTheme("polaris.js");
    runPolarisFrames(polarisTrack(6, { kicks: false, hats: false, melody }));
    return polarisSnapshot();
  };
  // A moving melody swings the mids envelope (and with it the mist's shape
  // and morph speed) around its rest point; flat mids leave it at rest.
  const envelopeRange = (melody) => {
    loadTheme("polaris.js");
    let time = 0;
    const values = [];
    polarisTrack(14, { kicks: false, hats: false, melody }).forEach((frame, i) => {
      time += 1 / 60;
      drawPolarisFrame(createPolarisQuietContext(), { time, smoothedLevel: frame.level, audioBands: frame.bands });
      if (i >= 300) values.push(polarisSnapshot().envelopes.mids);
    });
    return Math.max(...values) - Math.min(...values);
  };
  const flatRange = envelopeRange(false);
  const sungRange = envelopeRange(true);
  assert.ok(sungRange > 0.3 && sungRange > flatRange * 2.5, `mids envelope range ${flatRange.toFixed(2)} -> ${sungRange.toFixed(2)}`);
  assert.ok(stirAfter(true).morph[2] > 0, "the mist keeps morphing");

  // Absolute mids also speed the drift, and the shape actually changes.
  const silhouette = (mids) => {
    loadTheme("polaris.js");
    const bands = { bass: 0.3, mids, highs: 0.2 };
    const t = runPolarisFrames(Array.from({ length: 180 }, () => ({ level: 0.4, bands })));
    const a = createPolarisContext();
    drawPolarisFrame(a, { time: t + 1 / 60, smoothedLevel: 0.4, audioBands: bands });
    const b = createPolarisContext();
    drawPolarisFrame(b, { time: t + 31 / 60, smoothedLevel: 0.4, audioBands: bands });
    // Top-edge silhouettes (long polylines near the top); the largest mean change.
    const pick = (ctx) => ctx.ops.filter((op) => op.path.length > 50 && op.path.every(([, y]) => y < 200)).map((op) => op.path);
    const pa = pick(a);
    const pb = pick(b);
    const change = Math.max(...pa.map((path, j) => path.reduce((s, p, i) => s + Math.abs(p[1] - pb[j][i][1]), 0) / path.length));
    return { snap: polarisSnapshot(), change };
  };
  const still = silhouette(0.05);
  const moving = silhouette(0.85);
  assert.ok(moving.snap.drift[2] > still.snap.drift[2] * 1.3);
  assert.ok(moving.change > still.change, `mist reshapes ${still.change.toFixed(2)} -> ${moving.change.toFixed(2)} px`);
  assert.ok(moving.change > 0.2, "the mist visibly moves in half a second");
});

test("multiMonitorThemes - polaris highs brighten the frost and quiet stays beautiful", () => {
  const frostAlpha = (hats) => {
    loadTheme("polaris.js");
    const frames = polarisTrack(6, { hats });
    const t = runPolarisFrames(frames.slice(0, -1), 0, { frostParticles: "medium" });
    let total = 0;
    let time = t;
    for (const f of frames.slice(-30)) {
      const ctx = createPolarisContext();
      drawPolarisFrame(ctx, { time: (time += 1 / 60), smoothedLevel: f.level, audioBands: f.bands, settings: { frostParticles: "medium" } });
      total += ctx.ops.filter((op) => typeof op.fillStyle === "string").reduce((s, op) => s + op.globalAlpha * (op.path.length / 2), 0);
    }
    return total;
  };
  assert.ok(frostAlpha(true) > frostAlpha(false) * 1.15, "hi-hats make the frost catch more light");

  // Silence: the mist is still there, calm and complete.
  loadTheme("polaris.js");
  const silent = { bass: 0, mids: 0, highs: 0 };
  const t = runPolarisFrames(Array.from({ length: 240 }, () => ({ level: 0, bands: silent })));
  const ctx = createPolarisContext();
  drawPolarisFrame(ctx, { time: t + 1 / 60, smoothedLevel: 0, audioBands: silent });
  const gradients = ctx.ops.filter((op) => typeof op.fillStyle === "object");
  assert.ok(gradients.length > 10 && Math.max(...gradients.map((op) => op.globalAlpha)) > 0.05);
  assert.ok(polarisSnapshot().bassGlow < 0.05 && polarisSnapshot().shimmer < 0.05);

  // Frost Particles setting: off draws none, rich draws more than subtle.
  const count = (frostParticles) => {
    loadTheme("polaris.js");
    const tt = runPolarisFrames(polarisTrack(6), 0, { frostParticles });
    return polarisSnapshot().particles + tt * 0;
  };
  assert.strictEqual(count("off"), 0);
  assert.ok(count("rich") > count("subtle") && count("subtle") > 0);
});

test("multiMonitorThemes - polaris settings shape intensity, density, speed and color", () => {
  const lightSum = (settings) => {
    loadTheme("polaris.js");
    const t = runPolarisFrames(polarisTrack(3), 0, settings);
    const ctx = createPolarisContext();
    drawPolarisFrame(ctx, { time: t + 1 / 60, settings });
    return ctx.ops.filter((op) => typeof op.fillStyle === "object").reduce((s, op) => s + op.globalAlpha, 0);
  };
  assert.ok(lightSum({ intensity: "low" }) < lightSum({}) && lightSum({}) < lightSum({ intensity: "high" }));
  assert.ok(Math.abs(lightSum({ intensity: "custom", customSensitivity: 30 }) - lightSum({})) < 1e-9);
  assert.ok(lightSum({ density: "low" }) < lightSum({ density: "high" }));
  assert.ok(Math.abs(lightSum({ density: "custom", customGap: 7 }) - lightSum({})) < 1e-9);

  const drift = (settings) => {
    loadTheme("polaris.js");
    runPolarisFrames(polarisTrack(3), 0, settings);
    return polarisSnapshot().drift[0];
  };
  assert.ok(drift({ motionStyle: "calm" }) < drift({}) && drift({}) < drift({ motionStyle: "energetic" }));
  assert.ok(Math.abs(drift({ motionStyle: "custom", customSpeed: 30 }) - drift({})) < 1e-9);

  // Color temperature presets and custom colors with invalid fallback.
  loadTheme("polaris.js");
  const { getPolarisPalette } = window.ParalinePolaris;
  assert.deepStrictEqual(getPolarisPalette({}).glacier, [56, 189, 248]);
  assert.deepStrictEqual(getPolarisPalette({ colorStyle: "unknown" }), getPolarisPalette({}));
  assert.deepStrictEqual(getPolarisPalette({ colorStyle: "glacial" }).glacier, [34, 211, 238]);
  assert.deepStrictEqual(getPolarisPalette({ colorStyle: "twilight" }).deep, [55, 48, 163]);
  const custom = getPolarisPalette({ colorStyle: "custom", customColors: ["#102040", "#40a0e0", "#f0f8ff"] });
  assert.deepStrictEqual([custom.deep, custom.glacier, custom.silver], [[16, 32, 64], [64, 160, 224], [240, 248, 255]]);
  const two = getPolarisPalette({ colorStyle: "custom", customColors: ["#102040", "frost", "#40a0e0"] });
  assert.deepStrictEqual([two.deep, two.glacier], [[16, 32, 64], [64, 160, 224]]);
  assert.ok(two.silver.every((v, i) => v > two.glacier[i]), "missing highlight is lifted from the glacier color");
  for (const customColors of [["nope", 7, null], "#ffffff", undefined, []]) {
    assert.deepStrictEqual(getPolarisPalette({ colorStyle: "custom", customColors }), getPolarisPalette({}));
  }
});

test("multiMonitorThemes - polaris respects suppressed seams and mirroring", () => {
  const frame = (settings) => {
    loadTheme("polaris.js");
    const t = runPolarisFrames(polarisTrack(3), 0, settings);
    const ctx = createPolarisContext();
    drawPolarisFrame(ctx, { time: t + 1 / 60, smoothedLevel: 0.5, audioBands: { bass: 0.5, mids: 0.5, highs: 0.5 }, settings });
    return ctx;
  };
  const near = (ctx, test) => ctx.ops.filter((op) => op.path.some(([x, y]) => test(x, y))).length;

  // A suppressed seam draws nothing along it (beyond the neighbouring corners).
  const leftSeam = frame({ suppressedEdges: { left: true } });
  assert.strictEqual(near(leftSeam, (x, y) => x < 40 && y > 300 && y < 780), 0, "nothing on the left seam");
  assert.ok(near(leftSeam, (x, y) => x > 1880 && y > 300 && y < 780) > 0, "the right side keeps its mist");
  const topSeam = frame({ suppressedEdges: { top: true } });
  assert.strictEqual(near(topSeam, (x, y) => y < 40 && x > 300 && x < 1620), 0, "nothing on the top seam");
  const all = frame({ suppressedEdges: { left: true, right: true, top: true, bottom: true } });
  assert.strictEqual(all.ops.length, 0);

  // Corner glows touching a seam are skipped, except on a center display of three.
  const radials = (ctx) => ctx.ops.filter((op) => op.fillStyle && op.fillStyle.kind === "radial" && op.path.length === 2);
  // A corner glow is a square rect whose bounds touch both the corner's x and the top edge.
  const cornerAt = (ctx, x) => radials(ctx).filter((op) => {
    const xs = op.path.map(([px]) => px);
    const ys = op.path.map(([, py]) => py);
    const square = Math.abs((Math.max(...xs) - Math.min(...xs)) - (Math.max(...ys) - Math.min(...ys))) < 1;
    return square && Math.abs(Math.min(...ys)) < 1 && xs.some((px) => Math.abs(px - x) < 1);
  }).length;
  assert.ok(cornerAt(frame({}), 0) > 0 && cornerAt(frame({}), 1920) > 0);
  assert.strictEqual(cornerAt(leftSeam, 0), 0);
  const center = frame({ suppressedEdges: { left: true, right: true } });
  assert.ok(cornerAt(center, 0) > 0 && cornerAt(center, 1920) > 0, "center display keeps its corner glows");

  // Mirroring flips the drawing horizontally.
  const plain = frame({});
  const mirrored = frame({ isMirrored: true });
  assert.strictEqual(mirrored.ops.length, plain.ops.length);
  let maxError = 0;
  plain.ops.forEach((op, i) => {
    const other = mirrored.ops[i];
    assert.ok(Math.abs(other.globalAlpha - op.globalAlpha) < 1e-9);
    const xs = (o) => o.path.map(([x]) => x);
    const ys = (o) => o.path.map(([, y]) => y);
    maxError = Math.max(maxError,
      Math.abs(Math.min(...xs(other)) - (1920 - Math.max(...xs(op)))),
      Math.abs(Math.max(...xs(other)) - (1920 - Math.min(...xs(op)))),
      Math.abs(Math.min(...ys(other)) - Math.min(...ys(op))),
      Math.abs(Math.max(...ys(other)) - Math.max(...ys(op))));
  });
  assert.ok(maxError < 1e-6, `mirror error ${maxError}`);
});

test("multiMonitorThemes - polaris mist lines up across a panoramic seam", () => {
  const topMist = (xOffset, suppressedEdges) => {
    loadTheme("polaris.js");
    const bands = { bass: 0.3, mids: 0.4, highs: 0.2 };
    const settings = { panoramic: { xOffset }, suppressedEdges };
    const t = runPolarisFrames(Array.from({ length: 60 }, () => ({ level: 0.4, bands })), 0, settings);
    const ctx = createPolarisContext();
    drawPolarisFrame(ctx, { time: t + 1 / 60, smoothedLevel: 0.4, audioBands: bands, settings });
    // Silhouettes are the long polylines along the top.
    return ctx.ops.filter((op) => op.path.length > 50 && op.path.every(([, y]) => y < 200));
  };
  const left = topMist(0, { right: true });
  const right = topMist(1920, { left: true });
  assert.ok(left.length > 0 && left.length === right.length);
  const heightAt = (op, x) => {
    for (let i = 1; i < op.path.length; i++) {
      const [x0, y0] = op.path[i - 1];
      const [x1, y1] = op.path[i];
      if ((x0 - x) * (x1 - x) <= 0 && x1 !== x0) return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
    }
    return null;
  };
  left.forEach((op, i) => {
    const a = heightAt(op, 1920);
    const b = heightAt(right[i], 0);
    assert.ok(a !== null && b !== null && Math.abs(a - b) < 0.5, `silhouette ${i}: ${a} vs ${b}`);
  });
});

test("multiMonitorThemes - polaris freezes on pause and survives clock resets", () => {
  loadTheme("polaris.js");
  const frames = polarisTrack(4);
  let time = runPolarisFrames(frames);
  const first = createPolarisContext();
  drawPolarisFrame(first, { time: (time += 1 / 60), smoothedLevel: 0.6, audioBands: { bass: 0.9, mids: 0.6, highs: 0.8 } });
  const frozen = polarisSnapshot();
  const shape = (ctx) => JSON.stringify(ctx.ops.map((op) => [op.globalAlpha, op.path]));
  for (let i = 0; i < 4; i++) {
    const again = createPolarisContext();
    drawPolarisFrame(again, { time, smoothedLevel: 1, audioBands: { bass: 1, mids: 1, highs: 1 } });
    assert.strictEqual(shape(again), shape(first));
    assert.deepStrictEqual(polarisSnapshot(), frozen);
  }
  drawPolarisFrame(createPolarisQuietContext(), { time: NaN, smoothedLevel: 1 });
  assert.deepStrictEqual(polarisSnapshot(), frozen);

  // Backward clock jump: one small step; long stall: capped at 50 ms.
  drawPolarisFrame(createPolarisQuietContext(), { time: 0.5, smoothedLevel: 0.5 });
  const reset = polarisSnapshot();
  assert.ok(Math.abs(reset.simTime - frozen.simTime - 1 / 60) < 1e-9);
  assert.ok(reset.lightTravel - frozen.lightTravel < 1, "the light moves one frame only");
  drawPolarisFrame(createPolarisQuietContext(), { time: 90, smoothedLevel: 0.5 });
  assert.ok(Math.abs(polarisSnapshot().simTime - reset.simTime - 0.05) < 1e-9);
});

test("multiMonitorThemes - polaris dual-theme layer opacity and offscreen buffer", () => {
  const frames = polarisTrack(3);
  const last = frames[frames.length - 1];
  loadTheme("polaris.js");
  let time = runPolarisFrames(frames);
  const direct = createPolarisContext();
  drawPolarisFrame(direct, { time: time + 1 / 60, smoothedLevel: last.level, audioBands: last.bands });
  loadTheme("polaris.js");
  time = runPolarisFrames(frames);
  const target = createPolarisContext();
  drawPolarisFrame(createLayerProxy(target, 0.5), { time: time + 1 / 60, smoothedLevel: last.level, audioBands: last.bands });
  assert.strictEqual(target.ops.length, direct.ops.length);
  target.ops.forEach((op, i) => assert.ok(Math.abs(op.globalAlpha - direct.ops[i].globalAlpha * 0.5) < 1e-9, `op ${i}`));
  assert.strictEqual(target.shadowBlur, 0);

  // With a canvas available, the atmosphere goes into a small buffer that is
  // scaled up smoothly (and resized with the screen); frost stays crisp on top.
  const buffers = [];
  global.document = {
    createElement(tag) {
      assert.strictEqual(tag, "canvas");
      const ctx = createPolarisContext();
      const canvas = { width: 0, height: 0, getContext: () => ctx, ctx };
      buffers.push(canvas);
      return canvas;
    }
  };
  try {
    loadTheme("polaris.js");
    time = runPolarisFrames(frames.slice(0, 30));
    const screen = createPolarisContext();
    drawPolarisFrame(createLayerProxy(screen, 0.5), { time: time + 1 / 60, smoothedLevel: 0.5 });
    assert.strictEqual(buffers.length, 1);
    assert.deepStrictEqual([buffers[0].width, buffers[0].height], [320, 180], "1/6 resolution in quality mode");
    assert.strictEqual(screen.images.length, 1);
    const image = screen.images[0];
    assert.ok(image.smoothing, "smooth upscale diffuses the mist");
    assert.ok(Math.abs(image.globalAlpha - 0.5 * 0.5) < 1e-9, "buffer is drawn at 1 / gain, scaled by layer opacity");
    assert.deepStrictEqual(image.args.slice(5), [0, 0, 1920, 1080]);
    assert.ok(buffers[0].ctx.ops.length > 10, "atmosphere is drawn into the buffer");
    assert.ok(screen.ops.every((op) => typeof op.fillStyle === "string"), "only frost is drawn on screen directly");
    // Resize and performance mode reuse the same canvas.
    drawPolarisFrame(createPolarisContext(), { time: time + 2 / 60, width: 2560, height: 1440, performanceMode: "performance" });
    assert.strictEqual(buffers.length, 1);
    assert.deepStrictEqual([buffers[0].width, buffers[0].height], [256, 144]);
    assert.strictEqual(polarisSnapshot().buffered, true);
  } finally {
    delete global.document;
  }
});

test("multiMonitorThemes - polaris falls back to smoothedLevel for missing bands", () => {
  const near = (a, b) => Math.abs(a - b) < 0.02;
  loadTheme("polaris.js");
  runPolarisFrames(Array.from({ length: 240 }, () => ({ level: 0.5 })));
  let s = polarisSnapshot();
  assert.ok(near(s.bass, 0.5) && near(s.mids, 0.5) && near(s.highs, 0.5), JSON.stringify(s));
  loadTheme("polaris.js");
  runPolarisFrames(Array.from({ length: 240 }, () => ({ level: 0.2, bands: { bass: 0.8, mids: NaN, highs: "x" } })));
  s = polarisSnapshot();
  assert.ok(near(s.bass, 0.8) && near(s.mids, 0.2) && near(s.highs, 0.2), JSON.stringify(s));

  // Level-only input (simulated audio / Linux) still breathes with kicks.
  loadTheme("polaris.js");
  const levelOnly = polarisTrack(8).map((f) => ({ level: f.level }));
  let time = 0;
  const glow = [];
  levelOnly.forEach((frame, i) => {
    time += 1 / 60;
    drawPolarisFrame(createPolarisQuietContext(), { time, smoothedLevel: frame.level });
    if (i >= 240) glow.push(polarisSnapshot().bassGlow);
  });
  assert.ok(Math.max(...glow) - Math.min(...glow) > 0.2, `level-only glow swing ${(Math.max(...glow) - Math.min(...glow)).toFixed(2)}`);
  assert.strictEqual(window.ParalinePolaris.getPolarisAudioMultiplier({}), 3.0);
});

// --- Frostbite ---

// Records nothing, but its gradients keep their stops.
function createFrostbiteQuietContext() {
  const gradient = () => ({ stops: [], addColorStop(p, c) { this.stops.push([p, c]); } });
  return { ...createPolarisQuietContext(), createRadialGradient: gradient, createLinearGradient: gradient };
}

// Polaris' transform-aware recording context, plus each stroke's lineWidth
// and each image's composite operation.
function createFrostbiteContext() {
  const ctx = createPolarisContext();
  const baseStroke = ctx.stroke;
  ctx.stroke = () => {
    baseStroke();
    ctx.ops[ctx.ops.length - 1].lineWidth = ctx.lineWidth;
  };
  ctx.drawImage = (...args) => ctx.images.push({ args, globalAlpha: ctx.globalAlpha, composite: ctx.globalCompositeOperation });
  return ctx;
}

function drawFrostbiteFrame(ctx, overrides = {}) {
  window.ParalineFrostbite.drawFrostbite({
    context: ctx,
    width: 1920,
    height: 1080,
    time: 1.0,
    smoothedLevel: 0.4,
    performanceMode: "quality",
    ...overrides,
    settings: {
      colorStyle: "glacier",
      density: "medium",
      expansion: "balanced",
      reach: "medium",
      glowStrength: "medium",
      sensitivity: "medium",
      suppressedEdges: { left: false, right: false, top: false, bottom: false },
      isMirrored: false,
      ...(overrides.settings || {})
    }
  });
}

function runFrostbiteFrames(frames, startTime = 0, settings = {}, performanceMode = "quality", size = {}) {
  let time = startTime;
  for (const frame of frames) {
    time += 1 / 60;
    drawFrostbiteFrame(createFrostbiteQuietContext(), { time, smoothedLevel: frame.level, audioBands: frame.bands, settings, performanceMode, ...size });
  }
  return time;
}

// Records one frame after the given input.
function frostbiteFrameAfter(frames, settings = {}, performanceMode = "quality", size = {}) {
  loadTheme("frostbite.js");
  const time = runFrostbiteFrames(frames.slice(0, -1), 0, settings, performanceMode, size);
  const last = frames[frames.length - 1];
  const ctx = createFrostbiteContext();
  drawFrostbiteFrame(ctx, { time: time + 1 / 60, smoothedLevel: last.level, audioBands: last.bands, settings, performanceMode, ...size });
  return ctx;
}

const frostbiteSnapshot = () => window.ParalineFrostbite.getFrostbiteSnapshot();
const frostbiteSilence = (count) => Array.from({ length: count }, () => ({ level: 0, bands: { bass: 0, mids: 0, highs: 0 } }));

// Glacier pass colors (see getStyles in themes/frostbite.js).
function frostbiteMix(a, b, t) {
  return `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * t)).join(", ")})`;
}
const FROSTBITE_HAZE = [79, 143, 198];
const FROSTBITE_VEIN = [143, 208, 245];
const FROSTBITE_LIGHT = [238, 249, 255];
const FROSTBITE_COLORS = {
  halo: frostbiteMix(FROSTBITE_VEIN, FROSTBITE_HAZE, 0.3),
  cores: [0.55, 0.3, 0.28, 0.08, 0.12, 0, 0.22].map((t) => frostbiteMix(FROSTBITE_VEIN, FROSTBITE_LIGHT, t)),
  fringe: frostbiteMix(FROSTBITE_VEIN, FROSTBITE_LIGHT, 0.22),
  light: frostbiteMix(FROSTBITE_LIGHT, [255, 255, 255], 0.35),
  glint: frostbiteMix(FROSTBITE_LIGHT, [255, 255, 255], 0.6)
};

function frostbitePasses(ctx) {
  const strokes = ctx.ops.filter((op) => op.type === "stroke");
  return {
    haze: ctx.ops.filter((op) => op.type === "fill" && op.fillStyle && typeof op.fillStyle === "object"),
    halos: strokes.filter((op) => op.strokeStyle === FROSTBITE_COLORS.halo),
    cores: strokes.filter((op) => FROSTBITE_COLORS.cores.includes(op.strokeStyle)),
    fringe: strokes.filter((op) => op.strokeStyle === FROSTBITE_COLORS.fringe),
    light: strokes.filter((op) => op.strokeStyle === FROSTBITE_COLORS.light),
    glints: ctx.ops.filter((op) => op.type === "fill" && op.fillStyle === FROSTBITE_COLORS.glint)
  };
}

// Distance from a point to the nearest active screen edge.
function frostbiteDepth(x, y, width, height, suppressed = {}) {
  let d = Infinity;
  if (!suppressed.top) d = Math.min(d, y);
  if (!suppressed.bottom) d = Math.min(d, height - y);
  if (!suppressed.left) d = Math.min(d, x);
  if (!suppressed.right) d = Math.min(d, width - x);
  return d;
}

function frostbiteVeinLength(ops) {
  let total = 0;
  for (const op of ops) {
    for (let i = 0; i + 1 < op.path.length; i += 2) total += Math.hypot(op.path[i + 1][0] - op.path[i][0], op.path[i + 1][1] - op.path[i][1]);
  }
  return total;
}

function frostbiteSegLength(s) {
  return Math.hypot(s.x2 - s.x1, s.y2 - s.y1);
}

// Distance from point (x, y) to segment s.
function frostbitePointToSeg(x, y, s) {
  const ex = s.x2 - s.x1;
  const ey = s.y2 - s.y1;
  const u = Math.max(0, Math.min(1, ((x - s.x1) * ex + (y - s.y1) * ey) / (ex * ex + ey * ey || 1)));
  return Math.hypot(x - (s.x1 + ex * u), y - (s.y1 + ey * u));
}

// A fake document whose canvases record into Polaris-style contexts.
function withFrostbiteCanvases(run) {
  const canvases = [];
  global.document = {
    createElement(tag) {
      assert.strictEqual(tag, "canvas");
      const ctx = createFrostbiteContext();
      const canvas = { width: 0, height: 0, getContext: () => ctx, ctx };
      canvases.push(canvas);
      return canvas;
    }
  };
  try {
    return run(canvases);
  } finally {
    delete global.document;
  }
}

const FROSTBITE_STEM = 0;
const FROSTBITE_PINNA = 1;
const FROSTBITE_BARB = 2;

test("multiMonitorThemes - frostbite grows ice-fern fronds from uneven nucleation on every edge", () => {
  loadTheme("frostbite.js");
  const { getFrostbiteLayout } = window.ParalineFrostbite;
  for (const [width, height] of [[1920, 1080], [1080, 1920], [3440, 1440], [1280, 720]]) {
    const layout = getFrostbiteLayout({}, width, height, "quality");
    const where = `${width}x${height}`;
    const { segs, sites, maxReach } = layout;
    // Nucleation in all four corners and along every edge, unevenly spaced.
    assert.strictEqual(sites.filter((s) => s.corner).length, 4, `${where}: four frozen corners`);
    for (const edge of ["top", "bottom", "left", "right"]) {
      const along = sites.filter((s) => s.edge === edge && !s.corner).map((s) => (edge === "top" || edge === "bottom" ? s.x : s.y)).sort((a, b) => a - b);
      const length = edge === "top" || edge === "bottom" ? width : height;
      assert.ok(along.length >= length / 120, `${where}: ${along.length} sites on the ${edge}`);
      const gaps = along.slice(1).map((v, i) => v - along[i]);
      const mean = gaps.reduce((a, b) => a + b, 0) / gaps.length;
      const cv = Math.sqrt(gaps.reduce((a, b) => a + (b - mean) ** 2, 0) / gaps.length) / mean;
      assert.ok(cv > 0.3, `${where}: ${edge} spacing is irregular (cv ${cv.toFixed(2)})`);
    }
    // Frond roots sit on the frame; nothing grows past the maximum reach.
    for (const s of segs) {
      if (s.parent < 0) assert.ok(frostbiteDepth(s.x1, s.y1, width, height) < 0.5, `${where}: root on the frame`);
      assert.ok(frostbiteDepth(s.x2, s.y2, width, height) <= maxReach * 1.1 + 1e-6, `${where}: within the reach`);
    }
    // Uneven coverage: deep frost in places, shallow in others.
    const binSize = 60;
    const bins = new Map();
    for (const s of segs) {
      if (s.y2 > maxReach * 1.2 || s.x2 < 200 || s.x2 > width - 200) continue;
      const bin = Math.floor(s.x2 / binSize);
      bins.set(bin, Math.max(bins.get(bin) || 0, s.y2));
    }
    const depths = [...bins.values()].sort((a, b) => a - b);
    const quantile = (q) => depths[Math.floor((depths.length - 1) * q)];
    assert.ok(quantile(0.9) > quantile(0.1) * 1.5, `${where}: top edge depth ${quantile(0.1).toFixed(0)}..${quantile(0.9).toFixed(0)} px`);
    // Corners freeze deepest.
    const cornerDepth = Math.max(...segs.filter((s) => s.x2 < maxReach * 2 && s.y2 < maxReach * 2).map((s) => Math.hypot(s.x2, s.y2)));
    assert.ok(cornerDepth > maxReach * 0.9, `${where}: corner frost ${cornerDepth.toFixed(0)} px`);
  }

  const layout = getFrostbiteLayout({}, 1920, 1080, "quality");
  const { segs } = layout;
  // Fern anatomy: ribs, side branches and barbs, side branches leaving the
  // rib at about 60 degrees and leaning toward its tip.
  const counts = [0, 0, 0];
  segs.forEach((s) => counts[s.cls]++);
  assert.ok(counts[FROSTBITE_PINNA] > counts[FROSTBITE_STEM] * 2 && counts[FROSTBITE_BARB] > 1000, `classes ${counts}`);
  const angles = [];
  for (const s of segs) {
    if (s.cls !== FROSTBITE_PINNA || s.parent < 0 || segs[s.parent].cls !== FROSTBITE_STEM) continue;
    const p = segs[s.parent];
    const dot = ((s.x2 - s.x1) * (p.x2 - p.x1) + (s.y2 - s.y1) * (p.y2 - p.y1)) / (frostbiteSegLength(s) * frostbiteSegLength(p));
    angles.push((Math.acos(Math.max(-1, Math.min(1, dot))) * 180) / Math.PI);
  }
  angles.sort((a, b) => a - b);
  const median = angles[Math.floor(angles.length / 2)];
  assert.ok(median > 52 && median < 66, `median side-branch angle ${median.toFixed(1)}`);
  assert.ok(angles.filter((a) => a > 40 && a < 76).length > angles.length * 0.9, "side branches at the hexagonal angle");
  // Every crystal continues from its parent (barbs sprout along theirs).
  for (const s of segs) {
    if (s.parent < 0) continue;
    const p = segs[s.parent];
    if (s.cls === FROSTBITE_BARB) assert.ok(frostbitePointToSeg(s.x1, s.y1, p) < 0.01);
    else assert.ok(Math.hypot(s.x1 - p.x2, s.y1 - p.y2) < 0.01);
  }
  // Fronds run into each other and interlock; some fork.
  assert.ok(layout.merges > layout.fronds * 0.5, `${layout.merges} meetings for ${layout.fronds} fronds`);
  assert.ok(segs.filter((s) => s.cls === FROSTBITE_STEM && s.parent >= 0 && segs[s.parent].cls === FROSTBITE_STEM && segs.filter((o) => o.parent === s.parent && o.cls === FROSTBITE_STEM).length > 1).length > 10, "forking fronds");
  // A hoar fringe lines the whole frame.
  for (const [x0, x1, y0, y1] of [[0, 1920, 0, 8], [0, 1920, 1072, 1080], [0, 8, 0, 1080], [1912, 1920, 0, 1080]]) {
    assert.ok(layout.fringe.filter((f) => f.x1 >= x0 && f.x1 <= x1 && f.y1 >= y0 && f.y1 <= y1).length > 300, "fringe on every edge");
  }

  // Deterministic, and denser with Frost Density.
  assert.deepStrictEqual(layout, getFrostbiteLayout({}, 1920, 1080, "quality"));
  const count = (settings) => getFrostbiteLayout(settings, 1920, 1080, "quality").segments;
  assert.ok(count({ density: "low" }) < count({}) && count({}) < count({ density: "high" }));
  assert.strictEqual(count({ density: "custom", customGap: 7 }), count({}));

  // Every edge gets a fair share of frost at every density (per px of edge).
  for (const density of ["low", "medium", "high"]) {
    const share = { top: 0, bottom: 0, left: 0, right: 0 };
    for (const s of getFrostbiteLayout({ density }, 1920, 1080, "balanced").segs) {
      const d = { top: s.y1, bottom: 1080 - s.y1, left: s.x1, right: 1920 - s.x1 };
      const edge = Object.keys(d).reduce((a, b) => (d[a] <= d[b] ? a : b));
      share[edge] += frostbiteSegLength(s) / (edge === "top" || edge === "bottom" ? 1920 : 1080);
    }
    const values = Object.values(share);
    assert.ok(Math.max(...values) < Math.min(...values) * 1.7, `${density}: ${JSON.stringify(share)}`);
  }
});

test("multiMonitorThemes - frostbite reveals frost outward from the frame, corners first", () => {
  loadTheme("frostbite.js");
  const layout = window.ParalineFrostbite.getFrostbiteLayout({}, 1920, 1080, "quality");
  const { segs } = layout;
  // Reveal values grow along every crystal, so any growth level leaves the
  // visible frost attached to the frame.
  for (const s of segs) {
    assert.ok(s.t0 >= 0 && s.t1 <= 1 && s.t1 >= s.t0);
    if (s.parent < 0) continue;
    const p = segs[s.parent];
    assert.ok(s.t0 >= p.t0 - 1e-6 && s.t0 <= p.t1 + 1e-6);
    if (s.cls !== FROSTBITE_BARB) assert.ok(Math.abs(s.t0 - p.t1) < 1e-6);
  }
  for (const g of [0.08, 0.3, 0.6, 0.95]) {
    for (const s of segs) {
      if (s.t0 >= g) continue;
      let p = s.parent;
      while (p >= 0) {
        assert.ok(segs[p].t0 < g, `orphaned frost at growth ${g}`);
        p = segs[p].parent;
      }
    }
  }
  // g is linear in the amount of frost.
  const total = segs.reduce((sum, s) => sum + frostbiteSegLength(s), 0);
  const grown = (g) => segs.filter((s) => s.t1 <= g).reduce((sum, s) => sum + frostbiteSegLength(s), 0) / total;
  for (const g of [0.25, 0.5, 0.75]) assert.ok(Math.abs(grown(g) - g) < 0.03, `growth ${g}: ${grown(g).toFixed(3)} of the frost`);
  // Corners freeze first; warm stretches last.
  const near = (s) => Math.min(Math.hypot(s.x1, s.y1), Math.hypot(1920 - s.x1, s.y1), Math.hypot(s.x1, 1080 - s.y1), Math.hypot(1920 - s.x1, 1080 - s.y1)) < 120;
  const meanT = (list) => list.reduce((sum, s) => sum + s.t0, 0) / list.length;
  assert.ok(meanT(segs.filter(near)) < meanT(segs) * 0.8, `corner ${meanT(segs.filter(near)).toFixed(2)} vs ${meanT(segs).toFixed(2)}`);
  const early = segs.filter((s) => s.t1 <= layout.idleGrowth);
  const share = (list) => list.filter(near).length / list.length;
});

test("multiMonitorThemes - frostbite draws layered crystal vectors without shadowBlur", () => {
  const ctx = frostbiteFrameAfter(polarisTrack(8.1));
  assert.ok(ctx.ops.length > 15);
  assert.ok(ctx.ops.every((op) => op.shadowBlur === 0), "no shadowBlur anywhere");
  assert.strictEqual(ctx.globalAlpha, 1);
  assert.strictEqual(ctx.shadowBlur, 0);
  const p = frostbitePasses(ctx);
  for (const name of ["haze", "halos", "cores", "fringe", "light", "glints"]) assert.ok(p[name].length > 0, name);
  assert.strictEqual(p.haze.length + p.halos.length + p.cores.length + p.light.length + p.glints.length, ctx.ops.length);
  // Back to front: haze, fringe, halos, crisp crystals, light, sparkles.
  const at = (ops) => ops.map((op) => ctx.ops.indexOf(op));
  const crystals = p.cores.filter((op) => op.strokeStyle !== FROSTBITE_COLORS.fringe);
  assert.ok(Math.max(...at(p.haze)) < Math.min(...at(p.fringe)));
  assert.ok(Math.max(...at(p.fringe)) < Math.min(...at(p.halos)));
  assert.ok(Math.max(...at(p.halos)) < Math.min(...at(crystals)));
  assert.ok(Math.min(...at(p.light)) > Math.max(...at(crystals)));
  assert.ok(Math.min(...at(p.glints)) > Math.max(...at(p.light)));
  // Refined, never opaque: faint haze, restrained halos, hairline crystals.
  assert.ok(Math.max(...p.haze.map((op) => op.globalAlpha)) <= 0.12 + 1e-9);
  assert.ok(Math.max(...p.halos.map((op) => op.globalAlpha)) < 0.3);
  assert.ok(Math.max(...p.cores.map((op) => op.lineWidth)) < 2);
  assert.ok(Math.max(...[...p.halos, ...p.cores, ...p.light].map((op) => op.lineWidth)) < 8);
  for (const op of p.haze) assert.ok(op.fillStyle.stops[op.fillStyle.stops.length - 1][1].endsWith(", 0)"));
  // Ribs, side branches and barbs differ in weight and tone.
  assert.ok(new Set(crystals.map((op) => op.lineWidth.toFixed(3))).size >= 3);
  assert.strictEqual(new Set(crystals.map((op) => op.strokeStyle)).size, 6);

  // Performance mode: fewer crystals, one halo pass.
  const { getFrostbiteLayout } = window.ParalineFrostbite;
  assert.ok(getFrostbiteLayout({}, 1920, 1080, "performance").segments < getFrostbiteLayout({}, 1920, 1080, "quality").segments * 0.6);
  const perf = frostbitePasses(frostbiteFrameAfter(polarisTrack(8.1), {}, "performance"));
  assert.ok(perf.halos.length < p.halos.length);
});

test("multiMonitorThemes - frostbite bakes grown frost into a bitmap and strokes only the front", () => {
  withFrostbiteCanvases((canvases) => {
    loadTheme("frostbite.js");
    const layout = window.ParalineFrostbite.getFrostbiteLayout({}, 1920, 1080, "quality");
    let time = 0;
    const baked = [];
    const stroked = [];
    for (const frame of polarisTrack(10, { loud: 1.3 })) {
      time = runFrostbiteFrames([frame], time);
      baked.push(frostbiteSnapshot().bakedBands);
      stroked.push(frostbiteSnapshot().stroked);
    }
    const snap = frostbiteSnapshot();
    assert.ok(snap.cached, "uses the cache when canvases exist");
    assert.strictEqual(canvases.length, 2, "a grown layer and a checkpoint");
    assert.deepStrictEqual([canvases[0].width, canvases[0].height], [1920, 1080]);
    assert.ok(canvases[0].ctx.ops.length > 50, "frost is baked into the bitmap");
    assert.ok(baked[baked.length - 1] >= 16, `${baked[baked.length - 1]} bands baked`);
    assert.ok(baked.slice(1).every((b, i) => b - baked[i] <= 2), "at most two thin bands baked per frame");
    // Live work per frame is a small fraction of the frost.
    const maxStroked = Math.max(...stroked.slice(60));
    assert.ok(maxStroked < layout.segments * 0.2, `${maxStroked} of ${layout.segments} segments stroked in a frame`);

    // The screen gets edge strips of the bitmap, plus a bloom on the beat.
    const screen = createFrostbiteContext();
    drawFrostbiteFrame(screen, { time: (time += 1 / 60), smoothedLevel: 0.5, audioBands: { bass: 0.5, mids: 0.4, highs: 0.3 } });
    const plain = screen.images.filter((image) => image.composite === "source-over");
    assert.strictEqual(plain.length, 4, "four edge strips");
    const area = plain.reduce((sum, image) => sum + image.args[7] * image.args[8], 0);
    assert.ok(area < 1920 * 1080 * 0.4, "strips, not the whole screen");
    for (const image of plain) {
      assert.strictEqual(image.args[0], canvases[0]);
      assert.deepStrictEqual(image.args.slice(1, 5), image.args.slice(5, 9), "1:1 at device scale 1");
    }
    assert.ok(screen.ops.every((op) => op.type !== "stroke" || frostbiteDepth(op.path[0][0], op.path[0][1], 1920, 1080) < 200));

    // Thawing in silence copies the checkpoint back instead of re-baking.
    const before = frostbiteSnapshot();
    const thaw = [];
    for (let i = 0; i < 20 * 60; i++) {
      time = runFrostbiteFrames(frostbiteSilence(1), time);
      thaw.push(frostbiteSnapshot());
    }
    const after = thaw[thaw.length - 1];
    assert.ok(after.bakedBands < before.bakedBands - 8, `bands ${before.bakedBands} -> ${after.bakedBands}`);
    assert.ok(after.rebuilds - before.rebuilds <= before.bakedBands, "one copy per few bands thawed");
    assert.ok(Math.max(...thaw.map((s) => s.stroked)) < layout.segments * 0.25, "thawing stays cheap");
    assert.strictEqual(canvases.length, 2, "canvases are reused");

    // A settings change rebuilds the frost a few ms per frame; the old frost
    // stays up meanwhile.
    const slices = [];
    for (let i = 0; i < 600; i++) {
      const ctx = createFrostbiteContext();
      drawFrostbiteFrame(ctx, { time: (time += 1 / 60), smoothedLevel: 0.4, settings: { density: "high" } });
      slices.push({ building: frostbiteSnapshot().building, drawn: ctx.images.length > 0 });
      if (!frostbiteSnapshot().building) break;
    }
    assert.ok(slices.length > 3 && slices.length < 600, `rebuilt over ${slices.length} frames`);
    assert.ok(slices.every((s) => s.drawn), "the old frost stays up while the new one builds");
  });

  // Device pixels: the bitmap follows the context's scale.
  withFrostbiteCanvases((canvases) => {
    loadTheme("frostbite.js");
    let screen = null;
    for (let i = 1; !screen || frostbiteSnapshot().building || canvases.length === 0; i++) {
      screen = createFrostbiteContext();
      screen.getTransform = () => ({ a: 2, b: 0, c: 0, d: 2, e: 0, f: 0 });
      drawFrostbiteFrame(screen, { time: i / 60 });
      assert.ok(i < 600, "the layout finishes building");
    }
    assert.deepStrictEqual([canvases[0].width, canvases[0].height], [3840, 2160]);
    const strip = screen.images.find((image) => image.composite === "source-over");
    assert.ok(Math.abs(strip.args[3] - strip.args[7] * 2) < 1e-9 && Math.abs(strip.args[4] - strip.args[8] * 2) < 1e-9);
  });

  // The beat bloom brightens the grown frost through an additive blit.
  withFrostbiteCanvases(() => {
    const bloom = (seconds) => {
      loadTheme("frostbite.js");
      const frames = polarisTrack(seconds);
      const time = runFrostbiteFrames(frames.slice(0, -1));
      const last = frames[frames.length - 1];
      const screen = createFrostbiteContext();
      drawFrostbiteFrame(screen, { time: time + 1 / 60, smoothedLevel: last.level, audioBands: last.bands });
      return screen.images.filter((image) => image.composite === "lighter").reduce((max, image) => Math.max(max, image.globalAlpha), 0);
    };
    assert.ok(bloom(8.05) > 0.2, `bloom ${bloom(8.05).toFixed(2)} on the kick`);
    assert.ok(bloom(8.05) > bloom(8.45) * 2.5, `bloom ${bloom(8.05).toFixed(2)} vs ${bloom(8.45).toFixed(2)}`);
  });
});

test("multiMonitorThemes - frostbite keeps frozen corners and a hoar fringe in silence", () => {
  loadTheme("frostbite.js");
  const time = runFrostbiteFrames(frostbiteSilence(30 * 60));
  const snap = frostbiteSnapshot();
  assert.ok(Math.abs(snap.growth - snap.idleGrowth) < 0.01, `silent growth ${snap.growth.toFixed(3)}`);
  const ctx = createFrostbiteContext();
  drawFrostbiteFrame(ctx, { time: time + 1 / 60, smoothedLevel: 0, audioBands: { bass: 0, mids: 0, highs: 0 } });
  const p = frostbitePasses(ctx);
  // The fringe all around, and fern growth in each corner.
  for (const [x0, x1, y0, y1] of [[0, 1920, 0, 10], [0, 1920, 1070, 1080], [0, 10, 0, 1080], [1910, 1920, 0, 1080]]) {
    assert.ok(p.fringe.some((op) => op.path.some(([x, y]) => x >= x0 && x <= x1 && y >= y0 && y <= y1)), "fringe on every edge");
  }
  const crystals = p.cores.filter((op) => op.strokeStyle !== FROSTBITE_COLORS.fringe);
  const points = crystals.flatMap((op) => op.path);
  for (const [cx, cy] of [[0, 0], [1920, 0], [0, 1080], [1920, 1080]]) {
    assert.ok(points.some(([x, y]) => Math.hypot(x - cx, y - cy) < 150 && frostbiteDepth(x, y, 1920, 1080) > 6), `frost in the corner ${cx},${cy}`);
  }
  assert.ok(p.haze.every((op) => op.globalAlpha < 0.06), "a faint icy glow");
  assert.ok(frostbiteSnapshot().pulsesLaunched >= 1, "an occasional ambient light");
  assert.strictEqual(frostbiteSnapshot().beats, 0);
  // Much less than with music.
  const music = frostbitePasses(frostbiteFrameAfter(polarisTrack(10, { loud: 1.3 })));
  const length = (list) => frostbiteVeinLength(list.filter((op) => op.strokeStyle !== FROSTBITE_COLORS.fringe));
  assert.ok(length(music.cores) > length(crystals) * 4, `crystals ${length(crystals).toFixed(0)} -> ${length(music.cores).toFixed(0)} px`);
});

test("multiMonitorThemes - frostbite freezes in with the music and thaws slowly", () => {
  loadTheme("frostbite.js");
  let time = runFrostbiteFrames(frostbiteSilence(240));
  const idle = frostbiteSnapshot().growth;
  const trace = [];
  for (const frame of polarisTrack(10, { loud: 1.3 })) {
    time = runFrostbiteFrames([frame], time);
    trace.push(frostbiteSnapshot().growth);
  }
  const peak = Math.max(...trace);
  assert.ok(peak > 0.6, `peak growth ${peak.toFixed(2)}`);
  assert.ok(trace[30] < peak - 0.3, "freezing in takes time, not one frame");
  const steps = trace.slice(1).map((v, i) => v - trace[i]);
  assert.ok(Math.max(...steps.map(Math.abs)) < 0.02, `largest per-frame change ${Math.max(...steps.map(Math.abs)).toFixed(3)}`);

  // Thaw: gradual, still frozen a second later, back to the idle frost.
  const thaw = [];
  for (let i = 0; i < 30 * 60; i++) {
    time = runFrostbiteFrames(frostbiteSilence(1), time);
    thaw.push(frostbiteSnapshot().growth);
  }
  assert.ok(thaw[60] > trace[trace.length - 1] - 0.12, "one second later the frost is still there");
  assert.ok(thaw.slice(1).every((v, i) => v <= thaw[i] + 1e-9 && thaw[i] - v < 0.004), "no sudden collapse");
  assert.ok(thaw[thaw.length - 1] < idle + 0.02);

  // Drawn frost follows the growth.
  const silent = frostbitePasses(frostbiteFrameAfter(frostbiteSilence(300)));
  const music = frostbitePasses(frostbiteFrameAfter(polarisTrack(10, { loud: 1.3 })));
  assert.ok(frostbiteVeinLength(music.cores) > frostbiteVeinLength(silent.cores) * 2.5,
    `veins ${frostbiteVeinLength(silent.cores).toFixed(0)} -> ${frostbiteVeinLength(music.cores).toFixed(0)} px`);
});

test("multiMonitorThemes - frostbite beats flash the ice, flare its growth and send light through it", () => {
  loadTheme("frostbite.js");
  let time = runFrostbiteFrames(polarisTrack(4));
  const before = frostbiteSnapshot();
  const trace = [];
  for (const frame of polarisTrack(12).slice(240)) {
    time = runFrostbiteFrames([frame], time);
    const s = frostbiteSnapshot();
    trace.push({ t: frame.t, flare: s.visible - s.growth, flash: s.flash });
  }
  const after = frostbiteSnapshot();
  const kicks = 16;
  assert.ok(after.beats - before.beats >= kicks * 0.8 && after.beats - before.beats <= kicks * 1.25, `${after.beats - before.beats} beats for ${kicks} kicks`);
  assert.ok(after.pulsesLaunched - before.pulsesLaunched >= kicks * 0.8);

  // Flash and growth flare right after each kick, gone before the next.
  const profile = (key) => {
    const bins = Array.from({ length: 10 }, () => []);
    trace.forEach((r) => bins[Math.floor(((r.t * 2) % 1) * 10)].push(r[key]));
    return bins.map((b) => b.reduce((a, c) => a + c, 0) / b.length);
  };
  for (const key of ["flash", "flare"]) {
    const values = profile(key);
    assert.ok(values.indexOf(Math.max(...values)) <= 3, `${key} peaks right after the kick`);
    assert.ok(Math.max(...values) > Math.min(...values) * 3, `${key} ${values.map((v) => v.toFixed(2))}`);
  }
  assert.ok(Math.max(...profile("flare")) > 0.04, "the frost flares visibly ahead of its front");

  // Direct drawing: crystals brighten on the kick, and the flare is light.
  const coreAlpha = (seconds) => frostbitePasses(frostbiteFrameAfter(polarisTrack(seconds))).cores.reduce((s, op) => s + op.globalAlpha, 0);
  assert.ok(coreAlpha(8.05) > coreAlpha(8.45) * 1.15, `crystals ${coreAlpha(8.05).toFixed(2)} vs ${coreAlpha(8.45).toFixed(2)}`);
  const lit = frostbitePasses(frostbiteFrameAfter(polarisTrack(8.1))).light;
  assert.ok(frostbiteVeinLength(lit) > 800, `light ${frostbiteVeinLength(lit).toFixed(0)} px`);

  // The light runs outward through the frost along the reveal order.
  const pulse = frostbiteSnapshot().pulses[0];
  assert.ok(pulse);
  const fronts = [];
  for (let i = 0; i < 8; i++) {
    time = runFrostbiteFrames([{ level: 0.3, bands: { bass: 0.25, mids: 0.3, highs: 0.15 } }], time);
    const same = frostbiteSnapshot().pulses.find((p) => Math.abs(p.strength - pulse.strength) < 1e-9);
    if (same) fronts.push(same.front);
  }
  const steps = fronts.slice(1).map((f, i) => f - fronts[i]);
  assert.ok(steps.length >= 3 && steps.every((s) => s > 0.005 && s < 0.05), `front steps ${steps.map((s) => s.toFixed(3))}`);

  // A steady tone neither flashes nor counts beats.
  loadTheme("frostbite.js");
  time = 0;
  const steady = [];
  polarisTrack(10, { kicks: false, hats: false, melody: false }).forEach((frame, i) => {
    time = runFrostbiteFrames([frame], time);
    if (i >= 300) steady.push(frostbiteSnapshot());
  });
  assert.strictEqual(frostbiteSnapshot().beats, 0);
  assert.ok(Math.max(...steady.map((s) => s.flash + s.surge)) < 0.01);
});

test("multiMonitorThemes - frostbite highs make the ice sparkle", () => {
  const sparkleSum = (hats) => {
    const frames = polarisTrack(8, { hats });
    loadTheme("frostbite.js");
    let time = runFrostbiteFrames(frames.slice(0, -40));
    let total = 0;
    for (const frame of frames.slice(-40)) {
      const ctx = createFrostbiteContext();
      drawFrostbiteFrame(ctx, { time: (time += 1 / 60), smoothedLevel: frame.level, audioBands: frame.bands });
      total += frostbitePasses(ctx).glints.reduce((s, op) => s + op.globalAlpha * op.path.length, 0);
    }
    return total;
  };
  assert.ok(sparkleSum(true) > sparkleSum(false) * 1.2, "hi-hats make the frost glint");
});

test("multiMonitorThemes - frostbite never reaches past its limit or into the workspace", () => {
  for (const [width, height] of [[1920, 1080], [1080, 1920], [3840, 2160], [800, 600]]) {
    for (const reach of ["subtle", "medium", "deep"]) {
      const settings = { reach, expansion: "bold", density: "high", glowStrength: "strong", sensitivity: "high" };
      loadTheme("frostbite.js");
      let time = runFrostbiteFrames(polarisTrack(6, { loud: 1.5 }), 0, settings, "quality", { width, height });
      assert.ok(frostbiteSnapshot().growth > 0.85, `${width}x${height} ${reach}: fully frozen in`);
      assert.ok(frostbiteSnapshot().growth > 0.85, "fully frozen in");
      const limit = frostbiteSnapshot().maxReach;
      assert.ok(limit <= Math.min(width, height) * 0.14 + 1e-6, `${width}x${height} ${reach}: limit ${limit}`);
      for (let i = 0; i < 2; i++) {
        const ctx = createFrostbiteContext();
        drawFrostbiteFrame(ctx, { time: (time += 1 / 60), smoothedLevel: 1, audioBands: { bass: 1, mids: 1, highs: 1 }, settings, width, height });
        const box = { x0: width * 0.15, x1: width * 0.85, y0: height * 0.15, y1: height * 0.85 };
        for (const op of ctx.ops) {
          const pad = op.type === "stroke" ? op.lineWidth / 2 : 3;
          for (const [x, y] of op.path) {
            const where = `${width}x${height} ${reach}: ${op.type} at ${x.toFixed(1)},${y.toFixed(1)}`;
            const depth = frostbiteDepth(x, y, width, height);
            // Haze patches are clipped rectangles around their site.
            const allowed = op.type === "fill" && typeof op.fillStyle === "object" ? limit * 1.6 : limit * 1.1 + pad;
            assert.ok(depth <= allowed + 1e-6, `${where} past the limit ${limit.toFixed(1)}`);
            assert.ok(!(x > box.x0 && x < box.x1 && y > box.y0 && y < box.y1), `${where} inside the workspace`);
          }
        }
      }
    }
  }
  loadTheme("frostbite.js");
  const { getFrostbiteLayout } = window.ParalineFrostbite;
  const limits = ["subtle", "medium", "deep"].map((reach) => getFrostbiteLayout({ reach }, 1920, 1080, "balanced").maxReach);
  assert.deepStrictEqual(limits, [70, 100, 135]);
});

test("multiMonitorThemes - frostbite settings: expansion, glow, sensitivity and tint", () => {
  const meanGrowth = (settings) => {
    loadTheme("frostbite.js");
    let time = runFrostbiteFrames(polarisTrack(4), 0, settings);
    let total = 0;
    for (const frame of polarisTrack(8).slice(240)) {
      time = runFrostbiteFrames([frame], time, settings);
      total += frostbiteSnapshot().visible;
    }
    return total;
  };
  assert.ok(meanGrowth({ expansion: "subtle" }) < meanGrowth({}) && meanGrowth({}) < meanGrowth({ expansion: "bold" }));

  const halo = (settings) => frostbitePasses(frostbiteFrameAfter(polarisTrack(3), settings)).halos.reduce((s, op) => s + op.globalAlpha, 0);
  assert.ok(halo({ glowStrength: "soft" }) < halo({}) && halo({}) < halo({ glowStrength: "strong" }));
  assert.ok(Math.abs(halo({ glowStrength: "custom", customGlowStrength: 30 }) - halo({})) < 1e-9);

  const { getFrostbiteAudioMultiplier, getFrostbitePalette } = window.ParalineFrostbite;
  assert.deepStrictEqual(["low", "medium", "high"].map((sensitivity) => getFrostbiteAudioMultiplier({ sensitivity })), [2.2, 3.0, 4.2]);
  assert.ok(Math.abs(getFrostbiteAudioMultiplier({ sensitivity: "custom", customSensitivity: 60 }) - 6) < 1e-9);
  assert.ok(meanGrowth({ sensitivity: "high" }) > meanGrowth({ sensitivity: "low" }));

  assert.deepStrictEqual(getFrostbitePalette({}), { haze: FROSTBITE_HAZE, vein: FROSTBITE_VEIN, light: FROSTBITE_LIGHT });
  assert.deepStrictEqual(getFrostbitePalette({ colorStyle: "unknown" }), getFrostbitePalette({}));
  assert.deepStrictEqual(getFrostbitePalette({ colorStyle: "silver" }).vein, [197, 210, 224]);
  assert.deepStrictEqual(getFrostbitePalette({ colorStyle: "midnight" }).vein, [134, 166, 240]);
  assert.deepStrictEqual(getFrostbitePalette({ colorStyle: "custom", customColors: ["#000814", "#9ec9ff", "#ffffff"] }),
    { haze: [0, 8, 20], vein: [158, 201, 255], light: [255, 255, 255] });
  const two = getFrostbitePalette({ colorStyle: "custom", customColors: ["#000814", "ice", "#9ec9ff"] });
  assert.deepStrictEqual([two.haze, two.vein], [[0, 8, 20], [158, 201, 255]]);
  assert.ok(two.light.every((v, i) => v >= two.vein[i]));
  for (const customColors of [["no", 3, null], "#ffffff", undefined]) {
    assert.deepStrictEqual(getFrostbitePalette({ colorStyle: "custom", customColors }), getFrostbitePalette({}));
  }
});

test("multiMonitorThemes - frostbite respects suppressed seams and mirroring", () => {
  loadTheme("frostbite.js");
  const { getFrostbiteLayout } = window.ParalineFrostbite;
  // Center display of three: frost along the top and bottom, running flush to
  // both seams; nothing nucleates on the seams themselves.
  const center = getFrostbiteLayout({ suppressedEdges: { left: true, right: true } }, 1920, 1080, "quality");
  assert.ok(center.sites.every((s) => s.edge === "top" || s.edge === "bottom") && center.sites.every((s) => !s.corner));
  assert.ok(center.segs.every((s) => Math.min(s.y1, 1080 - s.y1, s.y2, 1080 - s.y2) <= center.maxReach * 1.1 + 1e-3));
  assert.ok(center.fringe.some((f) => f.x1 < 4) && center.fringe.some((f) => f.x1 > 1916), "flush to the seams");

  // Right display of a pair: nothing grows from the left seam.
  const rightOfPair = frostbitePasses(frostbiteFrameAfter(polarisTrack(8), { suppressedEdges: { left: true } }));
  const leftMiddle = [...rightOfPair.cores, ...rightOfPair.halos].filter((op) => op.path.some(([x, y]) => x < 40 && y > 200 && y < 880));
  assert.strictEqual(leftMiddle.length, 0, "nothing on the left seam");
  const all = frostbiteFrameAfter(polarisTrack(2), { suppressedEdges: { left: true, right: true, top: true, bottom: true } });
  assert.strictEqual(all.ops.length, 0);

  // Mirroring flips everything horizontally, op for op.
  const plain = frostbiteFrameAfter(polarisTrack(5));
  const mirrored = frostbiteFrameAfter(polarisTrack(5), { isMirrored: true });
  assert.strictEqual(mirrored.ops.length, plain.ops.length);
  let maxError = 0;
  plain.ops.forEach((op, i) => {
    const other = mirrored.ops[i];
    assert.ok(Math.abs(other.globalAlpha - op.globalAlpha) < 1e-9, `op ${i}`);
    assert.strictEqual(other.path.length, op.path.length);
    if (op.type === "stroke") {
      op.path.forEach(([x, y], j) => {
        maxError = Math.max(maxError, Math.abs(other.path[j][0] - (1920 - x)), Math.abs(other.path[j][1] - y));
      });
    }
  });
  assert.ok(maxError < 1e-3, `mirror error ${maxError}`);
  const mirroredSeam = getFrostbiteLayout({ isMirrored: true, suppressedEdges: { left: true } }, 1920, 1080, "quality");
  assert.ok(mirroredSeam.segs.every((s) => Math.min(s.x1, s.x2) > 0.5 || Math.min(s.y1, 1080 - s.y1) <= mirroredSeam.maxReach * 1.1 + 1e-3),
    "suppression applies in screen space after mirroring");
  assert.deepStrictEqual(mirroredSeam.active, { top: true, right: true, bottom: true, left: false });
});

test("multiMonitorThemes - frostbite freezes on pause, survives clock resets and resizes", () => {
  loadTheme("frostbite.js");
  let time = runFrostbiteFrames(polarisTrack(6));
  const first = createFrostbiteContext();
  drawFrostbiteFrame(first, { time: (time += 1 / 60), smoothedLevel: 0.6, audioBands: { bass: 0.9, mids: 0.6, highs: 0.8 } });
  const frozen = frostbiteSnapshot();
  assert.ok(frozen.pulses.length > 0, "light is in flight when playback pauses");
  const shape = (ctx) => JSON.stringify(ctx.ops.map((op) => [op.globalAlpha, op.path]));
  for (let i = 0; i < 4; i++) {
    const again = createFrostbiteContext();
    drawFrostbiteFrame(again, { time, smoothedLevel: 1, audioBands: { bass: 1, mids: 1, highs: 1 } });
    assert.strictEqual(shape(again), shape(first));
    assert.deepStrictEqual(frostbiteSnapshot(), frozen);
  }
  drawFrostbiteFrame(createFrostbiteQuietContext(), { time: NaN, smoothedLevel: 1 });
  assert.deepStrictEqual(frostbiteSnapshot(), { ...frozen, stroked: frostbiteSnapshot().stroked });

  drawFrostbiteFrame(createFrostbiteQuietContext(), { time: 0.5, smoothedLevel: 0.6 });
  const reset = frostbiteSnapshot();
  assert.ok(Math.abs(reset.simTime - frozen.simTime - 1 / 60) < 1e-9);
  drawFrostbiteFrame(createFrostbiteQuietContext(), { time: 90, smoothedLevel: 0.6 });
  assert.ok(Math.abs(frostbiteSnapshot().simTime - reset.simTime - 0.05) < 1e-9);

  // Resize: new frost for the new size; the growth carries over.
  const grown = frostbiteSnapshot().growth;
  drawFrostbiteFrame(createFrostbiteQuietContext(), { time: 90.02, smoothedLevel: 0.6, width: 2560, height: 1440 });
  assert.ok(Math.abs(frostbiteSnapshot().growth - grown) < 0.02);
  assert.strictEqual(frostbiteSnapshot().pulses.length, 0, "light from the old frost is dropped");
  const big = createFrostbiteContext();
  drawFrostbiteFrame(big, { time: 90.04, smoothedLevel: 0.6, width: 2560, height: 1440 });
  assert.ok(big.ops.some((op) => op.path.some(([x]) => x > 2500)));
});

test("multiMonitorThemes - frostbite dual-theme layer opacity and band fallback", () => {
  const frames = polarisTrack(5);
  const last = frames[frames.length - 1];
  loadTheme("frostbite.js");
  let time = runFrostbiteFrames(frames);
  const direct = createFrostbiteContext();
  drawFrostbiteFrame(direct, { time: time + 1 / 60, smoothedLevel: last.level, audioBands: last.bands });
  loadTheme("frostbite.js");
  time = runFrostbiteFrames(frames);
  const target = createFrostbiteContext();
  drawFrostbiteFrame(createLayerProxy(target, 0.5), { time: time + 1 / 60, smoothedLevel: last.level, audioBands: last.bands });
  assert.strictEqual(target.ops.length, direct.ops.length);
  target.ops.forEach((op, i) => assert.ok(Math.abs(op.globalAlpha - direct.ops[i].globalAlpha * 0.5) < 1e-9, `op ${i}`));
  assert.strictEqual(target.shadowBlur, 0);

  // With the bitmap cache, the blits are scaled by layer opacity too.
  withFrostbiteCanvases(() => {
    loadTheme("frostbite.js");
    let t = runFrostbiteFrames(frames);
    const full = createFrostbiteContext();
    drawFrostbiteFrame(full, { time: (t += 1 / 60), smoothedLevel: last.level, audioBands: last.bands });
    loadTheme("frostbite.js");
    t = runFrostbiteFrames(frames);
    const half = createFrostbiteContext();
    drawFrostbiteFrame(createLayerProxy(half, 0.5), { time: (t += 1 / 60), smoothedLevel: last.level, audioBands: last.bands });
    assert.strictEqual(half.images.length, full.images.length);
    half.images.forEach((image, i) => assert.ok(Math.abs(image.globalAlpha - full.images[i].globalAlpha * 0.5) < 1e-9));
  });

  const near = (a, b) => Math.abs(a - b) < 0.02;
  loadTheme("frostbite.js");
  runFrostbiteFrames(Array.from({ length: 240 }, () => ({ level: 0.5 })));
  let s = frostbiteSnapshot();
  assert.ok(near(s.bass, 0.5) && near(s.mids, 0.5) && near(s.highs, 0.5), JSON.stringify(s));
  loadTheme("frostbite.js");
  runFrostbiteFrames(Array.from({ length: 240 }, () => ({ level: 0.2, bands: { bass: 0.8, mids: NaN, highs: "x" } })));
  s = frostbiteSnapshot();
  assert.ok(near(s.bass, 0.8) && near(s.mids, 0.2) && near(s.highs, 0.2), JSON.stringify(s));

  // Level-only input (simulated audio / Linux) still finds the beats.
  loadTheme("frostbite.js");
  runFrostbiteFrames(polarisTrack(8).map((f) => ({ level: f.level })));
  assert.ok(frostbiteSnapshot().beats >= 6, `${frostbiteSnapshot().beats} beats from the level only`);
});

// --- Event Horizon ---

// Polaris' transform-aware recording context, plus lineWidth per stroke and
// gradient endpoints.
function createHorizonContext() {
  const ctx = createPolarisContext();
  const baseStroke = ctx.stroke;
  ctx.stroke = () => {
    baseStroke();
    ctx.ops[ctx.ops.length - 1].lineWidth = ctx.lineWidth;
  };
  ctx.saves = 0;
  ctx.restores = 0;
  const baseSave = ctx.save;
  const baseRestore = ctx.restore;
  ctx.save = () => { ctx.saves += 1; baseSave(); };
  ctx.restore = () => { ctx.restores += 1; baseRestore(); };
  const gradient = (kind, args) => ({ kind, args, stops: [], addColorStop(p, c) { this.stops.push([p, c]); } });
  ctx.createLinearGradient = (...args) => gradient("linear", args);
  ctx.createRadialGradient = (...args) => gradient("radial", args);
  return ctx;
}

function createHorizonQuietContext() {
  const gradient = () => ({ stops: [], addColorStop(p, c) { this.stops.push([p, c]); } });
  return { ...createPolarisQuietContext(), createRadialGradient: gradient, createLinearGradient: gradient, translate() {}, scale() {} };
}

const HORIZON_DEFAULTS = {
  colorStyle: "gargantua",
  edgeMode: "bottom",
  horizonScale: "medium",
  sensitivity: "medium",
  motionStyle: "balanced",
  glowStrength: "medium",
  suppressedEdges: { left: false, right: false, top: false, bottom: false },
  isMirrored: false,
  panoramic: null
};

function drawHorizonFrame(ctx, overrides = {}) {
  window.ParalineEventHorizon.drawEventHorizon({
    context: ctx,
    width: 1920,
    height: 1080,
    time: 1.0,
    smoothedLevel: 0.4,
    performanceMode: "quality",
    ...overrides,
    settings: { ...HORIZON_DEFAULTS, ...(overrides.settings || {}) }
  });
}

function runHorizonFrames(frames, startTime = 0, settings = {}, performanceMode = "quality", size = {}) {
  let time = startTime;
  for (const frame of frames) {
    time += 1 / 60;
    drawHorizonFrame(createHorizonQuietContext(), { time, smoothedLevel: frame.level, audioBands: frame.bands, settings, performanceMode, ...size });
  }
  return time;
}

function horizonFrameAfter(frames, settings = {}, performanceMode = "quality", size = {}) {
  loadTheme("eventHorizon.js");
  const time = runHorizonFrames(frames.slice(0, -1), 0, settings, performanceMode, size);
  const last = frames[frames.length - 1];
  const ctx = createHorizonContext();
  drawHorizonFrame(ctx, { time: time + 1 / 60, smoothedLevel: last.level, audioBands: last.bands, settings, performanceMode, ...size });
  return ctx;
}

const horizonSnapshot = () => window.ParalineEventHorizon.getEventHorizonSnapshot();
const horizonSilence = (count) => Array.from({ length: count }, () => ({ level: 0, bands: { bass: 0, mids: 0, highs: 0 } }));
const stopAlpha = (stop) => Number(/,\s*([\d.]+)\)$/.exec(stop[1])[1]);

// Splits a frame into its five passes (per edge, in draw order).
function horizonPasses(ctx) {
  const shadowAt = ctx.ops.findIndex((op) => op.type === "fill" && op.fillStyle && op.fillStyle.kind === "linear" && op.fillStyle.stops[0][1].startsWith("rgba(2, 4, 10"));
  const shadows = ctx.ops.filter((op) => op.type === "fill" && op.fillStyle && op.fillStyle.kind === "linear" && op.fillStyle.stops[0][1].startsWith("rgba(2, 4, 10"));
  const lastShadow = ctx.ops.lastIndexOf(shadows[shadows.length - 1]);
  const before = ctx.ops.slice(0, shadowAt);
  const after = ctx.ops.slice(lastShadow + 1);
  return {
    halo: ctx.ops.filter((op) => op.type === "fill" && op.fillStyle && op.fillStyle.kind === "radial"),
    arcHalos: before.filter((op) => op.type === "stroke" && op.lineWidth > 2.4),
    filaments: before.filter((op) => op.type === "stroke" && op.lineWidth <= 2.4),
    shadows,
    bloom: after.filter((op) => op.type === "stroke" && op.lineWidth > 2.4),
    photon: after.filter((op) => op.type === "stroke" && op.lineWidth <= 2.4),
    dust: after.filter((op) => op.type === "fill"),
    shadowAt,
    index: (op) => ctx.ops.indexOf(op)
  };
}

test("multiMonitorThemes - eventHorizon draws five layered vector passes without shadowBlur", () => {
  const ctx = horizonFrameAfter(polarisTrack(8.1));
  assert.ok(ctx.ops.every((op) => op.shadowBlur === 0), "no shadowBlur anywhere");
  assert.strictEqual(ctx.globalAlpha, 1);
  assert.strictEqual(ctx.shadowBlur, 0);
  assert.strictEqual(ctx.saves, ctx.restores, "every save is restored");
  const p = horizonPasses(ctx);
  for (const name of ["halo", "arcHalos", "filaments", "shadows", "bloom", "photon", "dust"]) assert.ok(p[name].length > 0, name);
  // Back to front: halo, arcs (halo strokes before filaments), shadow, photon ring, dust.
  const at = (ops) => ops.map(p.index);
  assert.ok(Math.max(...at(p.halo)) < Math.min(...at(p.arcHalos)));
  assert.ok(Math.max(...at(p.arcHalos)) < Math.min(...at(p.filaments)));
  assert.ok(Math.max(...at(p.filaments)) < p.shadowAt);
  assert.ok(Math.max(...at(p.bloom)) < Math.min(...at(p.photon)));
  assert.ok(Math.max(...at(p.photon)) < Math.min(...at(p.dust)));

  // Low-contrast ranges.
  for (const op of p.halo) assert.ok(op.globalAlpha >= 0.07 && op.globalAlpha <= 0.22, `halo ${op.globalAlpha}`);
  for (const op of p.halo) assert.strictEqual(stopAlpha(op.fillStyle.stops[op.fillStyle.stops.length - 1]), 0, "halo fades out");
  // Feathered light curtains: wide, faint strokes (the shockwave arc is a touch brighter).
  for (const op of p.arcHalos) {
    assert.ok(op.globalAlpha <= 0.16 + 1e-9, `arc halo ${op.globalAlpha}`);
    assert.ok(op.lineWidth >= 8, `arc halo width ${op.lineWidth}`);
  }
  assert.ok(p.arcHalos.some((op) => op.globalAlpha >= 0.025 - 1e-9 && op.globalAlpha <= 0.11 + 1e-9 && op.lineWidth >= 24), "wide, faint halo strokes");
  assert.ok(Math.max(...p.arcHalos.filter((op) => op.lineWidth >= 24).map((op) => op.lineWidth)) <= 38 * 1.3 * 1.1 + 1e-9);
  for (const op of p.filaments) {
    assert.ok(op.lineWidth >= 0.7 - 1e-9 && op.lineWidth <= 1.35 + 1e-9, `filament width ${op.lineWidth}`);
    assert.ok(op.globalAlpha >= 0.1 - 1e-9 && op.globalAlpha <= 0.32 + 1e-9, `filament alpha ${op.globalAlpha}`);
  }
  for (const op of p.shadows) {
    // A whisper-soft veil: clear at the top curve, strongest mid-way, easing off to the bezel.
    assert.ok(op.globalAlpha >= 0.08 && op.globalAlpha <= 0.22, `shadow ${op.globalAlpha}`);
    const stops = op.fillStyle.stops;
    assert.strictEqual(stopAlpha(stops[0]), 0, "clear at the top of the curve");
    const peakAt = stops.findIndex((s) => stopAlpha(s) === Math.max(...stops.map(stopAlpha)));
    assert.ok(peakAt > 0 && peakAt < stops.length - 1, "peaks softly in the middle");
    assert.ok(stopAlpha(stops[stops.length - 1]) <= 0.4, "eases off toward the bezel and taskbar");
    assert.ok(op.globalAlpha * Math.max(...stops.map(stopAlpha)) <= 0.22 + 1e-9, "never an opaque dome");
    // The gradient runs from the dome top down to the bezel.
    assert.ok(op.fillStyle.args[1] < op.fillStyle.args[3] && Math.abs(op.fillStyle.args[3] - 1080) < 1e-6);
  }
  for (const op of p.photon) {
    assert.ok(op.lineWidth >= 0.9 - 1e-9 && op.lineWidth <= 1.5 + 1e-9, `photon ${op.lineWidth}`);
    assert.ok(op.globalAlpha >= 0.22 - 1e-9 && op.globalAlpha <= 0.68 + 1e-9, `photon alpha ${op.globalAlpha}`);
  }
  for (const op of p.bloom) {
    assert.ok(op.lineWidth >= 8 && op.lineWidth <= 12, `bloom ${op.lineWidth}`);
    assert.ok(op.globalAlpha >= 0.06 - 1e-9 && op.globalAlpha <= 0.16 + 1e-9, `bloom alpha ${op.globalAlpha}`);
  }

  // Relativistic Doppler asymmetry: the filaments are brighter on the side
  // the plasma orbits toward (the gradient's far end).
  for (const op of p.filaments) {
    const stops = op.strokeStyle.stops;
    const near = (u) => stops.reduce((best, s) => (Math.abs(s[0] - u) < Math.abs(best[0] - u) ? s : best));
    assert.ok(op.strokeStyle.args[2] > op.strokeStyle.args[0], "bright side on the right");
    assert.ok(stopAlpha(near(0.76)) > stopAlpha(near(0.24)) * 1.15, "Doppler bright side");
    assert.strictEqual(stopAlpha(stops[0]), 0);
    assert.strictEqual(stopAlpha(stops[stops.length - 1]), 0, "fades at the flanks");
  }
});

test("multiMonitorThemes - eventHorizon scales its passes with the performance mode", () => {
  const silentFrame = (mode) => horizonPasses(horizonFrameAfter(horizonSilence(120), {}, mode));
  const counts = ["quality", "balanced", "performance"].map((mode) => {
    const p = silentFrame(mode);
    return { arcs: p.filaments.length, halos: p.arcHalos.length, photon: p.photon.length + p.bloom.length, halo: p.halo.length };
  });
  assert.deepStrictEqual(counts.map((c) => c.arcs), [3, 2, 1]);
  assert.deepStrictEqual(counts.map((c) => c.halos), [6, 4, 1]);
  assert.ok(counts.every((c) => c.photon === 2 && c.halo === 1), "photon ring and lensing halo in every mode");
  const motes = (mode) => horizonPasses(horizonFrameAfter(polarisTrack(6, { hats: false }), {}, mode)).dust.reduce((n, op) => n + op.path.length / 3, 0);
  assert.ok(motes("quality") > motes("balanced") && motes("balanced") > 0, `motes ${motes("quality")} / ${motes("balanced")}`);
  assert.strictEqual(motes("performance"), 0, "no orbital dust in performance mode");
});

test("multiMonitorThemes - eventHorizon keeps the centre of the screen clear", () => {
  const { getEventHorizonLayout } = window.ParalineEventHorizon;
  loadTheme("eventHorizon.js");
  const extents = ["subtle", "medium", "grand"].map((horizonScale) => getEventHorizonLayout({ horizonScale }, 1920, 1080)[0].extent);
  assert.deepStrictEqual(extents.map((e) => Math.round(e * 10) / 10), [70.2, 102.6, 140.4]);
  assert.ok(extents[0] < extents[1] && extents[1] < extents[2], "subtle < medium < grand");
  const both = getEventHorizonLayout({ edgeMode: "both", horizonScale: "grand" }, 1920, 1080);
  assert.deepStrictEqual(both.map((e) => e.screen), ["bottom", "top"]);
  assert.ok(both.every((e) => Math.abs(e.extent - 97.2) < 1e-6), "both edges: 9% each, the central 82% clear");

  for (const [width, height] of [[1920, 1080], [1080, 1920], [3440, 1440], [3840, 2160], [800, 600]]) {
    for (const horizonScale of ["subtle", "medium", "grand"]) {
      for (const edgeMode of ["bottom", "top", "both"]) {
        const settings = { horizonScale, edgeMode, glowStrength: "strong", sensitivity: "high", motionStyle: "energetic" };
        loadTheme("eventHorizon.js");
        let time = runHorizonFrames(polarisTrack(5, { loud: 1.5 }), 0, settings, "quality", { width, height });
        const layout = getEventHorizonLayout(settings, width, height, "quality");
        const extent = layout[0].extent;
        const fraction = { subtle: 0.065, medium: 0.095, grand: 0.13 }[horizonScale];
        assert.ok(extent <= height * (edgeMode === "both" ? Math.min(fraction, 0.09) : fraction) + 1e-6);
        for (let i = 0; i < 3; i++) {
          const ctx = createHorizonContext();
          drawHorizonFrame(ctx, { time: (time += 1 / 60), smoothedLevel: 1, audioBands: { bass: 1, mids: 1, highs: 1 }, settings, width, height });
          for (const op of ctx.ops) {
            const pad = op.type === "stroke" ? op.lineWidth / 2 : 0;
            for (const [, y] of op.path) {
              const depth = edgeMode === "top" ? y : edgeMode === "bottom" ? height - y : Math.min(y, height - y);
              assert.ok(depth + pad <= extent + 0.5 || depth < -pad, `${width}x${height} ${horizonScale} ${edgeMode}: ${op.type} at depth ${depth.toFixed(1)} > ${extent.toFixed(1)}`);
            }
          }
        }
      }
    }
  }
  // Layout: dome, then lensing and accretion arcs, all inside the extent.
  for (const edge of getEventHorizonLayout({}, 1920, 1080, "quality")) {
    assert.ok(edge.centerDepth < 0, "the hole's centre lies below the bezel");
    assert.ok(edge.domePeak < edge.arcs[0].peak && edge.arcs[0].peak < edge.arcs[1].peak && edge.arcs[1].peak < edge.arcs[2].peak);
    assert.ok(edge.arcs[2].peak < edge.extent && edge.haloReach <= edge.extent);
    assert.ok(edge.arcs.every((arc) => arc.rx > edge.radius), "arcs wrap around the dome");
    assert.strictEqual(edge.centerX, 960);
  }
});

test("multiMonitorThemes - eventHorizon breathes with the level and fires a shockwave on kicks", () => {
  loadTheme("eventHorizon.js");
  runHorizonFrames(horizonSilence(300));
  const silent = horizonSnapshot();
  assert.strictEqual(silent.beats, 0);
  assert.ok(silent.lift < 0.05);
  const quietHalo = horizonPasses(horizonFrameAfter(horizonSilence(300))).halo[0].globalAlpha;
  const loudHalo = horizonPasses(horizonFrameAfter(polarisTrack(8.45, { loud: 1.3 }))).halo[0].globalAlpha;
  assert.ok(loudHalo > quietHalo * 1.4, `halo ${quietHalo.toFixed(3)} -> ${loudHalo.toFixed(3)}`);
  const { getEventHorizonLayout } = window.ParalineEventHorizon;
  assert.ok(getEventHorizonLayout({}, 1920, 1080, "quality", 1)[0].arcs[0].peak > getEventHorizonLayout({}, 1920, 1080, "quality", 0)[0].arcs[0].peak + 5, "lensing height breathes");

  // Beats: one per kick, each launching a shockwave that runs outward.
  loadTheme("eventHorizon.js");
  let time = runHorizonFrames(polarisTrack(4));
  const before = horizonSnapshot().beats;
  const spreads = [];
  for (const frame of polarisTrack(12).slice(240)) {
    time = runHorizonFrames([frame], time);
    const s = horizonSnapshot();
    if (s.ripples.length) spreads.push(s.ripples[s.ripples.length - 1].age);
  }
  const beats = horizonSnapshot().beats - before;
  assert.ok(beats >= 13 && beats <= 20, `${beats} beats for 16 kicks`);
  assert.ok(horizonSnapshot().ripples.length <= 3);

  // The photon ring flares on the kick and settles between kicks (no strobing).
  const ring = (seconds) => {
    const p = horizonPasses(horizonFrameAfter(polarisTrack(seconds)));
    return { width: p.photon[0].lineWidth, alpha: p.photon[0].globalAlpha };
  };
  const kick = ring(8.08);
  const between = ring(8.45);
  assert.ok(kick.width > between.width * 1.15 && kick.alpha > between.alpha, `ring ${JSON.stringify(kick)} vs ${JSON.stringify(between)}`);
  // Flare changes gradually frame to frame.
  loadTheme("eventHorizon.js");
  time = 0;
  const flares = [];
  for (const frame of polarisTrack(8)) {
    time = runHorizonFrames([frame], time);
    flares.push(horizonSnapshot().flare);
  }
  const steps = flares.slice(1).map((v, i) => Math.abs(v - flares[i]));
  assert.ok(Math.max(...steps) < 0.25, `largest flare step ${Math.max(...steps).toFixed(3)}`);

  // The shockwave: light bands leave the apex and travel to the flanks, and
  // an extra arc expands outward.
  const bandPeak = (seconds) => {
    const p = horizonPasses(horizonFrameAfter(polarisTrack(seconds)));
    const stops = p.photon[0].strokeStyle.stops.filter((s) => s[0] > 0.5);
    return stops.reduce((best, s) => (stopAlpha(s) > stopAlpha(best) ? s : best))[0];
  };
  assert.ok(bandPeak(8.3) > bandPeak(8.1), "the light runs outward along the ring");
  const extraArcs = (seconds) => horizonPasses(horizonFrameAfter(polarisTrack(seconds))).arcHalos.length;
  assert.ok(extraArcs(8.15) > 6, "a shockwave arc joins the accretion halos");

  // A steady tone never triggers the shockwave.
  loadTheme("eventHorizon.js");
  runHorizonFrames(polarisTrack(10, { kicks: false, hats: false, melody: false }));
  assert.strictEqual(horizonSnapshot().beats, 0);
  assert.strictEqual(horizonSnapshot().ripples.length, 0);
});

test("multiMonitorThemes - eventHorizon mids drive the plasma flow, highs ignite glints", () => {
  const flowOver = (settings, frames) => {
    loadTheme("eventHorizon.js");
    runHorizonFrames(frames.slice(0, 180), 0, settings);
    const start = horizonSnapshot().flow;
    runHorizonFrames(frames.slice(180), 3, settings);
    return horizonSnapshot().flow - start;
  };
  const steady = Array.from({ length: 480 }, () => ({ level: 0.4, bands: { bass: 0.3, mids: 0.3, highs: 0.2 } }));
  const rising = steady.map((f, i) => (i < 180 ? f : { level: 0.4, bands: { bass: 0.3, mids: 0.3 + 0.0015 * (i - 180), highs: 0.2 } }));
  assert.ok(flowOver({}, rising) > flowOver({}, steady) * 1.2, "mids speed up the orbit");
  assert.ok(flowOver({}, steady) > 0, "the plasma never stops");
  assert.ok(flowOver({ motionStyle: "energetic" }, steady) > flowOver({ motionStyle: "calm" }, steady) * 2);
  assert.ok(Math.abs(flowOver({ motionStyle: "custom", customSpeed: 30 }, steady) - flowOver({}, steady)) < 1e-9);

  const sparkles = (hats) => {
    loadTheme("eventHorizon.js");
    runHorizonFrames(polarisTrack(8, { hats }));
    return horizonSnapshot().sparkles;
  };
  assert.ok(sparkles(true) >= 8, `${sparkles(true)} treble transients`);
  assert.ok(sparkles(false) <= 1);
  // Glints show up as sparkle fills on the rim.
  loadTheme("eventHorizon.js");
  let time = 0;
  let glintFills = 0;
  for (const frame of polarisTrack(6)) {
    const ctx = createHorizonContext();
    drawHorizonFrame(ctx, { time: (time += 1 / 60), smoothedLevel: frame.level, audioBands: frame.bands });
    glintFills += ctx.ops.filter((op) => op.type === "fill" && op.path.length === 8).length;
  }
  assert.ok(glintFills > 20, `${glintFills} glint fills`);
});

test("multiMonitorThemes - eventHorizon palettes, glow and sensitivity", () => {
  loadTheme("eventHorizon.js");
  const { getEventHorizonAudioMultiplier, getEventHorizonPalette } = window.ParalineEventHorizon;
  const hex = (c) => "#" + c.map((v) => v.toString(16).padStart(2, "0")).join("");
  assert.deepStrictEqual(getEventHorizonPalette({}).map(hex), ["#fff7ed", "#f59e0b", "#ea580c"]);
  assert.deepStrictEqual(getEventHorizonPalette({ colorStyle: "singularity" }).map(hex), ["#ecfeff", "#22d3ee", "#6366f1"]);
  assert.deepStrictEqual(getEventHorizonPalette({ colorStyle: "crimsonNova" }).map(hex), ["#fff1f2", "#e11d48", "#9f1239"]);
  assert.deepStrictEqual(getEventHorizonPalette({ colorStyle: "monolith" }).map(hex), ["#f8fafc", "#94a3b8", "#3b82f6"]);
  assert.deepStrictEqual(getEventHorizonPalette({ colorStyle: "nope" }), getEventHorizonPalette({}));
  const custom = getEventHorizonPalette({ colorStyle: "custom", customColors: ["#ff0000", "#00ff00", "#0000ff"] });
  assert.deepStrictEqual(custom.slice(1).map(hex), ["#00ff00", "#0000ff"]);
  assert.ok(custom[0][0] === 255 && custom[0][1] > 40 && custom[0][1] < 90, "photon core lifted toward white");
  const partial = getEventHorizonPalette({ colorStyle: "custom", customColors: ["#ff0000", "plasma", "#0000ff"] });
  assert.deepStrictEqual(partial.slice(1).map(hex), ["#800080", "#0000ff"], "invalid entries dropped");
  for (const customColors of [["x", 2, null], "#fff", undefined]) {
    assert.deepStrictEqual(getEventHorizonPalette({ colorStyle: "custom", customColors }), getEventHorizonPalette({}));
  }

  assert.deepStrictEqual(["low", "medium", "high"].map((sensitivity) => getEventHorizonAudioMultiplier({ sensitivity })), [2.2, 3.0, 4.2]);
  assert.ok(Math.abs(getEventHorizonAudioMultiplier({ sensitivity: "custom", customSensitivity: 60 }) - 6) < 1e-9);
  assert.strictEqual(getEventHorizonAudioMultiplier({}), 3.0);

  const glow = (settings) => horizonPasses(horizonFrameAfter(polarisTrack(3), settings)).arcHalos.reduce((s, op) => s + op.globalAlpha, 0);
  assert.ok(glow({ glowStrength: "soft" }) < glow({}) && glow({}) < glow({ glowStrength: "strong" }));
  assert.ok(Math.abs(glow({ glowStrength: "custom", customGlowStrength: 30 }) - glow({})) < 1e-9);
});

test("multiMonitorThemes - eventHorizon respects seams, mirroring and panoramic spans", () => {
  loadTheme("eventHorizon.js");
  const { getEventHorizonLayout } = window.ParalineEventHorizon;
  // Suppressed seams.
  assert.strictEqual(horizonFrameAfter(polarisTrack(2), { suppressedEdges: { bottom: true } }).ops.length, 0);
  const stacked = getEventHorizonLayout({ edgeMode: "both", suppressedEdges: { top: true } }, 1920, 1080);
  assert.deepStrictEqual(stacked.map((e) => e.screen), ["bottom"]);
  assert.ok(Math.abs(stacked[0].extent - 102.6) < 1e-6, "a single remaining edge gets the full extent");
  const topOnly = horizonFrameAfter(polarisTrack(3), { edgeMode: "both", suppressedEdges: { bottom: true } });
  assert.ok(topOnly.ops.every((op) => op.path.every(([, y]) => y <= 200)), "only the top edge draws");

  // Mirroring is an exact horizontal flip: Doppler side and orbit direction too.
  const plain = horizonFrameAfter(polarisTrack(5));
  const mirrored = horizonFrameAfter(polarisTrack(5), { isMirrored: true });
  assert.strictEqual(mirrored.ops.length, plain.ops.length);
  let maxError = 0;
  plain.ops.forEach((op, i) => {
    const other = mirrored.ops[i];
    assert.ok(Math.abs(other.globalAlpha - op.globalAlpha) < 1e-9, `op ${i}`);
    if (op.type !== "stroke") return;
    op.path.forEach(([x, y], j) => {
      maxError = Math.max(maxError, Math.abs(other.path[j][0] - (1920 - x)), Math.abs(other.path[j][1] - y));
    });
    assert.ok(Math.abs(other.strokeStyle.args[0] - (1920 - op.strokeStyle.args[0])) < 1e-6, "gradient flipped");
  });
  assert.ok(maxError < 1e-6, `mirror error ${maxError}`);
  const filament = horizonPasses(mirrored).filaments[0];
  assert.ok(filament.strokeStyle.args[2] < filament.strokeStyle.args[0], "mirrored: bright side on the left");
  const moteCenters = (ctx) => horizonPasses(ctx).dust.filter((op) => op.path.length % 3 === 0 && op.path.length !== 8)
    .flatMap((op) => op.path.filter((_, i) => i % 3 === 1).map((pt, k) => (pt[0] + op.path[k * 3 + 2][0]) / 2)).sort((a, b) => a - b);
  const a = moteCenters(plain);
  const b = moteCenters(mirrored).map((x) => 1920 - x).sort((p, q) => p - q);
  assert.strictEqual(a.length, b.length);
  a.forEach((x, i) => assert.ok(Math.abs(x - b[i]) < 1e-6, "orbit mirrored"));

  // Panoramic span: one black hole centred on the whole span.
  const span = (xOffset, extra = {}) => getEventHorizonLayout({ panoramic: { enabled: true, xOffset, spanWidth: 5760, ...extra } }, 1920, 1080)[0];
  assert.deepStrictEqual([0, 1920, 3840].map((x) => span(x).centerX), [2880, 960, -960]);
  assert.ok(Math.abs(span(1920).radius - 5760 * 0.4) < 1e-6, "sized to the span");
  assert.strictEqual(getEventHorizonLayout({ isMirrored: true, panoramic: { enabled: true, xOffset: 0, spanWidth: 5760 } }, 1920, 1080)[0].centerX, 1920 - 2880);
  assert.strictEqual(span(0, { orientation: "vertical" }).centerX, 960, "vertical stacks stay centred");
  assert.strictEqual(getEventHorizonLayout({ panoramic: { enabled: true, xOffset: 1920 } }, 1920, 1080)[0].centerX, 960, "no span width: centred");
  // Seam continuity: the dome rim meets at the shared edge of two displays.
  const left = horizonPasses(horizonFrameAfter(horizonSilence(60), { panoramic: { enabled: true, xOffset: 0, spanWidth: 3840 } })).photon[0];
  const right = horizonPasses(horizonFrameAfter(horizonSilence(60), { panoramic: { enabled: true, xOffset: 1920, spanWidth: 3840 } })).photon[0];
  const yAt = (op, x) => {
    for (let i = 1; i < op.path.length; i++) {
      const [x0, y0] = op.path[i - 1];
      const [x1, y1] = op.path[i];
      if ((x0 - x) * (x1 - x) <= 0 && x0 !== x1) return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
    }
    return null;
  };
  assert.ok(Math.abs(yAt(left, 1920) - yAt(right, 0)) < 0.5, "seamless across the seam");
});

test("multiMonitorThemes - eventHorizon freezes on pause, survives clock resets and layers", () => {
  loadTheme("eventHorizon.js");
  let time = runHorizonFrames(polarisTrack(6));
  const first = createHorizonContext();
  drawHorizonFrame(first, { time: (time += 1 / 60), smoothedLevel: 0.6, audioBands: { bass: 0.9, mids: 0.6, highs: 0.8 } });
  const frozen = horizonSnapshot();
  const shape = (ctx) => JSON.stringify(ctx.ops.map((op) => [op.globalAlpha, op.path]));
  for (let i = 0; i < 3; i++) {
    const again = createHorizonContext();
    drawHorizonFrame(again, { time, smoothedLevel: 1, audioBands: { bass: 1, mids: 1, highs: 1 } });
    assert.strictEqual(shape(again), shape(first));
    assert.deepStrictEqual(horizonSnapshot(), frozen);
  }
  drawHorizonFrame(createHorizonQuietContext(), { time: NaN, smoothedLevel: 1 });
  assert.deepStrictEqual(horizonSnapshot(), frozen);
  drawHorizonFrame(createHorizonQuietContext(), { time: 0.5, smoothedLevel: 0.6 });
  assert.ok(Math.abs(horizonSnapshot().simTime - frozen.simTime - 1 / 60) < 1e-9, "clock reset: one small step");
  const reset = horizonSnapshot().simTime;
  drawHorizonFrame(createHorizonQuietContext(), { time: 90, smoothedLevel: 0.6 });
  assert.ok(Math.abs(horizonSnapshot().simTime - reset - 0.05) < 1e-9, "long gaps are capped");

  // Dual Theme layer: every pass's alpha scales with the layer opacity.
  const frames = polarisTrack(5);
  const last = frames[frames.length - 1];
  loadTheme("eventHorizon.js");
  let t = runHorizonFrames(frames);
  const direct = createHorizonContext();
  drawHorizonFrame(direct, { time: t + 1 / 60, smoothedLevel: last.level, audioBands: last.bands });
  loadTheme("eventHorizon.js");
  t = runHorizonFrames(frames);
  const target = createHorizonContext();
  drawHorizonFrame(createLayerProxy(target, 0.5), { time: t + 1 / 60, smoothedLevel: last.level, audioBands: last.bands });
  assert.strictEqual(target.ops.length, direct.ops.length);
  target.ops.forEach((op, i) => assert.ok(Math.abs(op.globalAlpha - direct.ops[i].globalAlpha * 0.5) < 1e-9, `op ${i}`));
  assert.strictEqual(target.shadowBlur, 0);
  assert.strictEqual(target.saves, target.restores);

  // Band fallback: missing or invalid bands follow the level.
  const near = (a, b) => Math.abs(a - b) < 0.02;
  loadTheme("eventHorizon.js");
  runHorizonFrames(Array.from({ length: 240 }, () => ({ level: 0.5 })));
  let s = horizonSnapshot();
  assert.ok(near(s.bass, 0.5) && near(s.mids, 0.5) && near(s.highs, 0.5), JSON.stringify(s));
  loadTheme("eventHorizon.js");
  runHorizonFrames(Array.from({ length: 240 }, () => ({ level: 0.2, bands: { bass: 0.8, mids: NaN, highs: "x" } })));
  s = horizonSnapshot();
  assert.ok(near(s.bass, 0.8) && near(s.mids, 0.2) && near(s.highs, 0.2), JSON.stringify(s));
  loadTheme("eventHorizon.js");
  runHorizonFrames(polarisTrack(8).map((f) => ({ level: f.level })));
  assert.ok(horizonSnapshot().beats >= 6, `${horizonSnapshot().beats} beats from the level only`);
});

// --- Liquid Chrome ---

function createChromeContext() {
  const ctx = createHorizonContext();
  ctx.quadraticCurveTo = (cx, cy, x, y) => { ctx.lineTo(cx, cy); ctx.lineTo(x, y); };
  return ctx;
}

function createChromeQuietContext() {
  return { ...createHorizonQuietContext(), quadraticCurveTo() {} };
}

const CHROME_DEFAULTS = {
  colorStyle: "iridescent",
  edgeMode: "bottom",
  borderThickness: "medium",
  motionStyle: "balanced",
  sensitivity: "medium",
  glowStrength: "medium",
  suppressedEdges: { left: false, right: false, top: false, bottom: false },
  isMirrored: false,
  panoramic: null
};

function drawChromeFrame(ctx, overrides = {}) {
  window.ParalineLiquidChrome.drawLiquidChrome({
    context: ctx,
    width: 1920,
    height: 1080,
    time: 1.0,
    smoothedLevel: 0.4,
    performanceMode: "quality",
    ...overrides,
    settings: { ...CHROME_DEFAULTS, ...(overrides.settings || {}) }
  });
}

function runChromeFrames(frames, startTime = 0, settings = {}, performanceMode = "quality", size = {}) {
  let time = startTime;
  for (const frame of frames) {
    time += 1 / 60;
    drawChromeFrame(createChromeQuietContext(), { time, smoothedLevel: frame.level, audioBands: frame.bands, settings, performanceMode, ...size });
  }
  return time;
}

function chromeFrameAfter(frames, settings = {}, performanceMode = "quality", size = {}) {
  loadTheme("liquidChrome.js");
  const time = runChromeFrames(frames.slice(0, -1), 0, settings, performanceMode, size);
  const last = frames[frames.length - 1];
  const ctx = createChromeContext();
  drawChromeFrame(ctx, { time: time + 1 / 60, smoothedLevel: last.level, audioBands: last.bands, settings, performanceMode, ...size });
  return ctx;
}

const chromeSnapshot = () => window.ParalineLiquidChrome.getLiquidChromeSnapshot();
const chromeSilence = (count) => Array.from({ length: count }, () => ({ level: 0, bands: { bass: 0, mids: 0, highs: 0 } }));

function chromePasses(ctx) {
  const specular = `rgba(${window.ParalineLiquidChrome.getLiquidChromePalette(ctx.settings || {}).specular.join(", ")}`;
  const isSpecular = (op) => op.type === "stroke" && op.strokeStyle.stops.every((s) => s[1].startsWith(specular));
  const isBody = (op) => op.type === "fill" && op.fillStyle.stops[0][1].startsWith("rgba(8, 12, 20");
  const strokes = ctx.ops.filter((op) => op.type === "stroke");
  return {
    aura: ctx.ops.filter((op) => op.type === "fill" && !isBody(op)),
    body: ctx.ops.filter(isBody),
    sheen: strokes.filter((op) => !isSpecular(op)),
    blooms: strokes.filter((op) => isSpecular(op) && op.lineWidth > 1.8 + 1e-9),
    rim: strokes.filter((op) => isSpecular(op) && op.lineWidth <= 1.8 + 1e-9),
    index: (op) => ctx.ops.indexOf(op)
  };
}

const chromeDepth = (x, y, width, height, edgeMode) => {
  if (edgeMode === "bottom") return height - y;
  if (edgeMode === "top") return y;
  if (edgeMode === "both") return Math.min(y, height - y);
  return Math.min(x, width - x);
};

test("multiMonitorThemes - liquidChrome draws four layered metallic passes without shadowBlur", () => {
  const ctx = chromeFrameAfter(polarisTrack(8.1));
  assert.ok(ctx.ops.every((op) => op.shadowBlur === 0), "no shadowBlur anywhere");
  assert.strictEqual(ctx.globalAlpha, 1);
  assert.strictEqual(ctx.saves, ctx.restores);
  const p = chromePasses(ctx);
  for (const name of ["aura", "body", "sheen", "blooms", "rim"]) assert.ok(p[name].length > 0, name);
  assert.strictEqual(p.aura.length + p.body.length + p.sheen.length + p.blooms.length + p.rim.length, ctx.ops.length);
  const at = (ops) => ops.map(p.index);
  assert.ok(Math.max(...at(p.aura)) < Math.min(...at(p.body)));
  assert.ok(Math.max(...at(p.body)) < Math.min(...at(p.sheen)));
  assert.ok(Math.max(...at(p.sheen)) < Math.min(...at(p.blooms)));
  assert.ok(Math.max(...at(p.blooms)) < Math.min(...at(p.rim)));

  for (const op of p.aura) {
    assert.ok(op.globalAlpha >= 0.03 && op.globalAlpha <= 0.1, `aura ${op.globalAlpha}`);
    assert.strictEqual(stopAlpha(op.fillStyle.stops[op.fillStyle.stops.length - 1]), 0, "feathered");
  }
  for (const op of p.body) {
    const stops = op.fillStyle.stops;
    // Default Body Opacity is Soft (0.3 of the full dark mirror).
    assert.ok(stopAlpha(stops[0]) >= 0.55 * 0.3 - 1e-9 && stopAlpha(stops[0]) <= 0.78 * 0.3 + 1e-9, "a light dark-mirror veil at the bezel");
    assert.ok(stopAlpha(stops[stops.length - 1]) >= 0.22 * 0.3 - 1e-9 && stopAlpha(stops[stops.length - 1]) <= 0.42 * 0.3 + 1e-9, "silver tint at the crest");
    assert.ok(Math.max(...stops.map(stopAlpha)) <= 0.78 * 0.3 + 1e-9, "never opaque by default");
    assert.ok(!stops[stops.length - 1][1].startsWith("rgba(8, 12, 20"));
    assert.strictEqual(op.globalAlpha, 1);
  }
  const mainSheen = p.sheen.filter((op) => op.globalAlpha >= 0.1 - 1e-9);
  assert.ok(mainSheen.length > 0 && p.sheen.every((op) => op.globalAlpha <= 0.3 + 1e-9));
  for (const op of p.sheen) assert.ok(new Set(op.strokeStyle.stops.map((s) => s[1])).size >= 6, "multi-hue iridescent sheen");
  for (const op of p.rim) {
    assert.ok(op.lineWidth >= 0.9 - 1e-9 && op.lineWidth <= 1.8 + 1e-9, `rim width ${op.lineWidth}`);
    assert.ok(op.globalAlpha >= 0.45 - 1e-9 && op.globalAlpha <= 0.92 + 1e-9, `rim alpha ${op.globalAlpha}`);
  }
  // Thinner in quiet zones, thicker and brighter on the crests.
  const rims = [...p.rim].sort((a, b) => a.lineWidth - b.lineWidth);
  assert.ok(rims.length >= 2 && rims[rims.length - 1].lineWidth > rims[0].lineWidth && rims[rims.length - 1].globalAlpha > rims[0].globalAlpha);
  const stops = p.rim[0].strokeStyle.stops.map(stopAlpha);
  assert.ok(Math.max(...stops) - Math.min(...stops) > 0.2, "highlight varies along the crest");
});

test("multiMonitorThemes - liquidChrome scales sampling and passes with the performance mode", () => {
  loadTheme("liquidChrome.js");
  const samples = ["quality", "balanced", "performance"].map((mode) => window.ParalineLiquidChrome.getLiquidChromeLayout({}, 1920, 1080, mode)[0].samples);
  assert.deepStrictEqual(samples, [Math.ceil(1920 / 7) + 1, 1920 / 10 + 1, 1920 / 16 + 1]);
  const counts = ["quality", "balanced", "performance"].map((mode) => {
    const p = chromePasses(chromeFrameAfter(polarisTrack(3), {}, mode));
    return { sheen: p.sheen.length, blooms: p.blooms.length, sheenStops: p.sheen[0].strokeStyle.stops.length, bodyStops: p.body[0].fillStyle.stops.length };
  });
  assert.deepStrictEqual(counts.map((c) => c.blooms), [2, 1, 1]);
  assert.deepStrictEqual(counts.map((c) => c.sheen), [2, 2, 1]);
  assert.deepStrictEqual(counts.map((c) => c.sheenStops), [24, 14, 8]);
  assert.deepStrictEqual(counts.map((c) => c.bodyStops), [4, 4, 2]);
});

test("multiMonitorThemes - liquidChrome stays smooth, ambient and within 26-85 px of the bezel", () => {
  for (const [width, height] of [[1920, 1080], [1080, 1920], [3440, 1440], [3840, 2160], [800, 600]]) {
    for (const edgeMode of ["bottom", "top", "both", "sides"]) {
      for (const thickness of [{ borderThickness: "thick" }, { borderThickness: "custom", customThickness: 20 }]) {
        const settings = { edgeMode, ...thickness, glowStrength: "strong", sensitivity: "high", motionStyle: "energetic" };
        loadTheme("liquidChrome.js");
        let time = runChromeFrames(polarisTrack(5, { loud: 1.5 }), 0, settings, "quality", { width, height });
        const scale = Math.max(0.75, Math.min(1.3, Math.min(width, height) / 1080));
        for (const edge of window.ParalineLiquidChrome.getLiquidChromeLayout(settings, width, height, "quality")) {
          const cross = edge.screen === "top" || edge.screen === "bottom" ? height : width;
          assert.ok(edge.extent <= 85 * scale + 1e-9 && edge.extent <= cross * 0.11 + 1e-9, "the centre 78% stays clear");
        }
        for (let i = 0; i < 2; i++) {
          const ctx = createChromeContext();
          drawChromeFrame(ctx, { time: (time += 1 / 60), smoothedLevel: 1, audioBands: { bass: 1, mids: 1, highs: 1 }, settings, width, height });
          const extent = window.ParalineLiquidChrome.getLiquidChromeLayout(settings, width, height, "quality")[0].extent;
          for (const op of ctx.ops) {
            const pad = op.type === "stroke" ? op.lineWidth / 2 : 0;
            for (const [x, y] of op.path) {
              const depth = chromeDepth(x, y, width, height, edgeMode);
              assert.ok(depth + pad <= extent + 0.5, `${width}x${height} ${edgeMode}: ${op.type} at depth ${depth.toFixed(1)} > ${extent.toFixed(1)}`);
            }
          }
        }
      }
    }
  }
  // Quiet and thin still keeps a visible meniscus of at least ~26 px.
  loadTheme("liquidChrome.js");
  runChromeFrames(chromeSilence(300), 0, { borderThickness: "thin" });
  const quiet = window.ParalineLiquidChrome.getLiquidChromeLayout({ borderThickness: "thin" }, 1920, 1080, "quality")[0];
  assert.ok(quiet.meanCrest >= 26 - 1e-9, `quiet crest ${quiet.meanCrest}`);
  const thick = (settings) => window.ParalineLiquidChrome.getLiquidChromeLayout(settings, 1920, 1080, "quality", 0.5)[0].meanCrest;
  assert.ok(thick({ borderThickness: "thin" }) < thick({}) && thick({}) < thick({ borderThickness: "thick" }));
  assert.ok(Math.abs(thick({ borderThickness: "custom", customThickness: 4 }) - thick({})) < 1e-9);

  // Liquid, never jagged: small curvature everywhere, even mid-swell, and
  // smooth from frame to frame.
  loadTheme("liquidChrome.js");
  let time = 0;
  let previous = null;
  let maxCurve = 0;
  let maxStep = 0;
  for (const frame of polarisTrack(6, { loud: 1.3 })) {
    time = runChromeFrames([frame], time);
    const crest = window.ParalineLiquidChrome.getLiquidChromeLayout({}, 1920, 1080, "quality")[0].crest;
    for (let i = 1; i + 1 < crest.length; i++) maxCurve = Math.max(maxCurve, Math.abs(crest[i + 1] - 2 * crest[i] + crest[i - 1]));
    if (previous) for (let i = 0; i < crest.length; i++) maxStep = Math.max(maxStep, Math.abs(crest[i] - previous[i]));
    previous = crest;
  }
  assert.ok(maxCurve < 1.2, `largest second difference ${maxCurve.toFixed(2)} px`);
  assert.ok(maxStep < 3, `largest per-frame change ${maxStep.toFixed(2)} px`);
});

test("multiMonitorThemes - liquidChrome swells on kicks, glides with mids and glints on highs", () => {
  // Level: the meniscus swells and the reflection grows.
  loadTheme("liquidChrome.js");
  runChromeFrames(chromeSilence(300));
  const quiet = window.ParalineLiquidChrome.getLiquidChromeLayout({}, 1920, 1080, "quality")[0].meanCrest;
  const quietAura = chromePasses(chromeFrameAfter(chromeSilence(300))).aura[0].globalAlpha;
  loadTheme("liquidChrome.js");
  runChromeFrames(polarisTrack(8, { loud: 1.3 }));
  const loud = window.ParalineLiquidChrome.getLiquidChromeLayout({}, 1920, 1080, "quality")[0].meanCrest;
  assert.ok(loud > quiet + 11, `crest ${quiet.toFixed(0)} -> ${loud.toFixed(0)} px`);
  assert.ok(chromePasses(chromeFrameAfter(polarisTrack(8, { loud: 1.3 }))).aura[0].globalAlpha > quietAura * 1.4);

  // Kicks: one swell each, alternating centre and corners, rolling outward.
  loadTheme("liquidChrome.js");
  let time = runChromeFrames(polarisTrack(4));
  const before = chromeSnapshot().beats;
  const origins = new Set();
  for (const frame of polarisTrack(12).slice(240)) {
    time = runChromeFrames([frame], time);
    for (const swell of chromeSnapshot().swells) origins.add(swell.fromCenter);
  }
  const beats = chromeSnapshot().beats - before;
  assert.ok(beats >= 13 && beats <= 20, `${beats} beats for 16 kicks`);
  assert.deepStrictEqual([...origins].sort(), [false, true], "from the centre and from the corners");
  assert.ok(chromeSnapshot().swells.length <= 4);
  // A centre swell moves away from the middle over time.
  const peakFromCenter = (crest, base) => {
    let best = 0;
    let at = 0;
    crest.forEach((d, i) => { if (i < crest.length / 2 && d - base[i] > best) { best = d - base[i]; at = i; } });
    return { at, best };
  };
  loadTheme("liquidChrome.js");
  runChromeFrames(Array.from({ length: 240 }, () => ({ level: 0.4, bands: { bass: 0.3, mids: 0.3, highs: 0.2 } })));
  let state = chromeSnapshot();
  time = 4;
  const kickFrames = Array.from({ length: 6 }, () => ({ level: 0.5, bands: { bass: 0.9, mids: 0.3, highs: 0.2 } }));
  for (const frame of kickFrames) { time = runChromeFrames([frame], time); if (chromeSnapshot().beats > state.beats) break; }
  assert.ok(chromeSnapshot().swells.some((s) => s.fromCenter), "first kick rolls out from the centre");
  const sampleAt = (frames) => {
    time = runChromeFrames(frames, time);
    return window.ParalineLiquidChrome.getLiquidChromeLayout({}, 1920, 1080, "quality")[0].crest;
  };
  const hold = (n) => Array.from({ length: n }, () => ({ level: 0.4, bands: { bass: 0.3, mids: 0.3, highs: 0.2 } }));
  const early = sampleAt(hold(12));
  const late = sampleAt(hold(20));
  const early2 = peakFromCenter(early, early.map(() => 0));
  const late2 = peakFromCenter(late, late.map(() => 0));
  assert.ok(chromeSnapshot().swells.length > 0);
  assert.ok(early2.at !== late2.at || early2.best !== late2.best, "the surface moves with the swell");
  const swell = chromeSnapshot().swells.find((s) => s.fromCenter);
  assert.ok(swell.age > 0.4 && swell.envelope > 0.1);

  // A steady tone sends no swells.
  loadTheme("liquidChrome.js");
  runChromeFrames(polarisTrack(10, { kicks: false, hats: false, melody: false }));
  assert.strictEqual(chromeSnapshot().beats, 0);
  assert.strictEqual(chromeSnapshot().swells.length, 0);

  // Mids glide the iridescent spectrum faster.
  const glide = (frames) => {
    loadTheme("liquidChrome.js");
    runChromeFrames(frames.slice(0, 180));
    const start = chromeSnapshot().sheenPhase;
    runChromeFrames(frames.slice(180), 3);
    return chromeSnapshot().sheenPhase - start;
  };
  const steady = Array.from({ length: 480 }, () => ({ level: 0.4, bands: { bass: 0.3, mids: 0.3, highs: 0.2 } }));
  const rising = steady.map((f, i) => (i < 180 ? f : { level: 0.4, bands: { bass: 0.3, mids: 0.3 + 0.0015 * (i - 180), highs: 0.2 } }));
  assert.ok(glide(rising) > glide(steady) * 1.3, "mids glide the sheen");
  assert.ok(glide(steady) > 0, "the sheen always drifts");
  const sheenColors = (frames) => chromePasses(chromeFrameAfter(frames)).sheen[0].strokeStyle.stops.map((s) => s[1]).join("|");
  assert.notStrictEqual(sheenColors(steady.slice(0, 200)), sheenColors(steady.slice(0, 260)), "the spectrum shifts along the curve");

  // Highs: transients sharpen and brighten the rim.
  const glints = (hats) => {
    loadTheme("liquidChrome.js");
    runChromeFrames(polarisTrack(8, { hats }));
    return chromeSnapshot().glints;
  };
  assert.ok(glints(true) >= 8, `${glints(true)} glints`);
  assert.ok(glints(false) <= 1);
  const rimAt = (seconds, hats) => {
    const p = chromePasses(chromeFrameAfter(polarisTrack(seconds, { hats })));
    return { alpha: Math.max(...p.rim.map((op) => op.globalAlpha)), bloom: p.blooms[0].lineWidth, glint: chromeSnapshot().glint };
  };
  let bright = null;
  for (let t = 7.0; t < 7.5 && !bright; t += 1 / 60) {
    if (rimAt(t, true).glint > 0.6) bright = t;
  }
  assert.ok(bright, "a hi-hat glint");
  const sharp = rimAt(bright, true);
  const calm = rimAt(bright, false);
  assert.ok(sharp.alpha > calm.alpha && sharp.bloom < calm.bloom, `rim ${JSON.stringify(sharp)} vs ${JSON.stringify(calm)}`);
});

test("multiMonitorThemes - liquidChrome body opacity is adjustable from clear to solid", () => {
  loadTheme("liquidChrome.js");
  const { getLiquidChromeBodyOpacity } = window.ParalineLiquidChrome;
  assert.deepStrictEqual(["clear", "soft", "medium", "solid"].map((bodyOpacity) => getLiquidChromeBodyOpacity({ bodyOpacity })), [0, 0.3, 0.6, 1]);
  assert.strictEqual(getLiquidChromeBodyOpacity({}), 0.3, "soft by default");
  assert.strictEqual(getLiquidChromeBodyOpacity({ bodyOpacity: "weird" }), 0.3);
  assert.strictEqual(getLiquidChromeBodyOpacity({ bodyOpacity: "custom", customBodyOpacity: 45 }), 0.45);
  assert.strictEqual(getLiquidChromeBodyOpacity({ bodyOpacity: "custom", customBodyOpacity: 500 }), 1);
  assert.strictEqual(getLiquidChromeBodyOpacity({ bodyOpacity: "custom", customBodyOpacity: 0 }), 0.01);
  assert.strictEqual(getLiquidChromeBodyOpacity({ bodyOpacity: "custom" }), 0.3);

  const body = (settings, mode = "quality") => chromePasses(chromeFrameAfter(polarisTrack(3), settings, mode)).body;
  const strength = (settings) => {
    const fills = body(settings);
    return fills.length ? Math.max(...fills[0].fillStyle.stops.map(stopAlpha)) : 0;
  };
  // Clear removes the body altogether; the rest of the theme still draws.
  assert.strictEqual(body({ bodyOpacity: "clear" }).length, 0, "no body at all");
  const clear = chromePasses(chromeFrameAfter(polarisTrack(3), { bodyOpacity: "clear" }));
  assert.ok(clear.aura.length > 0 && clear.sheen.length > 0 && clear.rim.length > 0, "the sheen and chrome rim remain");
  // Soft < Medium < Solid, and Solid is the full dark mirror.
  const [soft, medium, solid] = ["soft", "medium", "solid"].map((bodyOpacity) => strength({ bodyOpacity }));
  assert.ok(soft > 0 && soft < medium && medium < solid, `${soft} < ${medium} < ${solid}`);
  const solidStops = body({ bodyOpacity: "solid" })[0].fillStyle.stops;
  assert.ok(stopAlpha(solidStops[0]) >= 0.55 && stopAlpha(solidStops[0]) <= 0.78, "Solid: the full dark obsidian mirror at the bezel");
  assert.ok(stopAlpha(solidStops[solidStops.length - 1]) >= 0.22 && stopAlpha(solidStops[solidStops.length - 1]) <= 0.42);
  assert.ok(soft <= 0.78 * 0.3 + 1e-9, "Soft stays light enough to see the taskbar through");
  // The slider is linear and matches the presets.
  assert.ok(Math.abs(strength({ bodyOpacity: "custom", customBodyOpacity: 30 }) - soft) < 1e-9);
  assert.ok(Math.abs(strength({ bodyOpacity: "custom", customBodyOpacity: 60 }) - medium) < 1e-9);
  assert.ok(Math.abs(strength({ bodyOpacity: "custom", customBodyOpacity: 100 }) - solid) < 1e-9);
  assert.ok(strength({ bodyOpacity: "custom", customBodyOpacity: 10 }) < strength({ bodyOpacity: "custom", customBodyOpacity: 50 }));
  // Every performance mode honours it, and it never affects the crest.
  for (const mode of ["quality", "balanced", "performance"]) {
    assert.strictEqual(body({ bodyOpacity: "clear" }, mode).length, 0);
    assert.ok(body({ bodyOpacity: "solid" }, mode).length > 0);
  }
  const crest = (bodyOpacity) => {
    loadTheme("liquidChrome.js");
    runChromeFrames(polarisTrack(4), 0, { bodyOpacity });
    return window.ParalineLiquidChrome.getLiquidChromeLayout({ bodyOpacity }, 1920, 1080, "quality")[0].crest;
  };
  assert.deepStrictEqual(crest("clear"), crest("solid"));
  // Layer opacity still scales it.
  const frames = polarisTrack(4);
  const last = frames[frames.length - 1];
  loadTheme("liquidChrome.js");
  const t = runChromeFrames(frames, 0, { bodyOpacity: "solid" });
  const layered = createChromeContext();
  drawChromeFrame(createLayerProxy(layered, 0.5), { time: t + 1 / 60, smoothedLevel: last.level, audioBands: last.bands, settings: { bodyOpacity: "solid" } });
  assert.ok(layered.ops.every((op) => op.shadowBlur === 0));
});

test("multiMonitorThemes - liquidChrome palettes, glow and sensitivity", () => {
  loadTheme("liquidChrome.js");
  const { getLiquidChromeAudioMultiplier, getLiquidChromePalette } = window.ParalineLiquidChrome;
  const hex = (c) => "#" + c.map((v) => v.toString(16).padStart(2, "0")).join("");
  assert.deepStrictEqual(getLiquidChromePalette({}).sheen.map(hex), ["#f8fafc", "#67e8f9", "#c084fc", "#f9a8d4"]);
  assert.deepStrictEqual(getLiquidChromePalette({ colorStyle: "mercury" }).sheen.map(hex), ["#ffffff", "#cbd5e1", "#64748b"]);
  assert.deepStrictEqual(getLiquidChromePalette({ colorStyle: "obsidianChrome" }).sheen.map(hex), ["#94a3b8", "#3b82f6", "#e0f2fe"]);
  assert.deepStrictEqual(getLiquidChromePalette({ colorStyle: "roseTitanium" }).sheen.map(hex), ["#fff1f2", "#fcd34d", "#fb7185"]);
  assert.deepStrictEqual(getLiquidChromePalette({ colorStyle: "nope" }), getLiquidChromePalette({}));
  const custom = getLiquidChromePalette({ colorStyle: "custom", customColors: ["#ff0000", "#00ff00", "#0000ff"] });
  assert.deepStrictEqual(custom.sheen.map(hex), ["#ff0000", "#00ff00", "#0000ff"]);
  assert.ok(custom.specular.every((v) => v >= 190), "the specular rim stays mirror-white");
  assert.deepStrictEqual(getLiquidChromePalette({ colorStyle: "custom", customColors: ["#ff0000", "chrome", "#0000ff"] }).sheen.map(hex), ["#ff0000", "#0000ff"]);
  assert.strictEqual(getLiquidChromePalette({ colorStyle: "custom", customColors: ["#22d3ee"] }).sheen.length, 2);
  for (const customColors of [["x", 2, null], "#fff", undefined]) {
    assert.deepStrictEqual(getLiquidChromePalette({ colorStyle: "custom", customColors }), getLiquidChromePalette({}));
  }
  // The dark mirror body is the same for every palette.
  for (const colorStyle of ["mercury", "custom"]) {
    const ctx = chromeFrameAfter(polarisTrack(3), { colorStyle, customColors: ["#ff0000", "#00ff00", "#0000ff"] });
    ctx.settings = { colorStyle, customColors: ["#ff0000", "#00ff00", "#0000ff"] };
    assert.ok(chromePasses(ctx).body[0].fillStyle.stops[0][1].startsWith("rgba(8, 12, 20"));
  }

  assert.deepStrictEqual(["low", "medium", "high"].map((sensitivity) => getLiquidChromeAudioMultiplier({ sensitivity })), [2.2, 3.0, 4.2]);
  assert.ok(Math.abs(getLiquidChromeAudioMultiplier({ sensitivity: "custom", customSensitivity: 60 }) - 6) < 1e-9);
  const glow = (settings) => chromePasses(chromeFrameAfter(polarisTrack(3), settings)).blooms.reduce((s, op) => s + op.globalAlpha, 0);
  assert.ok(glow({ glowStrength: "soft" }) < glow({}) && glow({}) < glow({ glowStrength: "strong" }));
  assert.ok(Math.abs(glow({ glowStrength: "custom", customGlowStrength: 30 }) - glow({})) < 1e-9);
});

test("multiMonitorThemes - liquidChrome edges, seams, mirroring and panoramic continuity", () => {
  loadTheme("liquidChrome.js");
  const screens = (settings) => window.ParalineLiquidChrome.getLiquidChromeLayout(settings, 1920, 1080).map((e) => e.screen);
  assert.deepStrictEqual(screens({}), ["bottom"]);
  assert.deepStrictEqual(screens({ edgeMode: "top" }), ["top"]);
  assert.deepStrictEqual(screens({ edgeMode: "both" }), ["bottom", "top"]);
  assert.deepStrictEqual(screens({ edgeMode: "sides" }), ["left", "right"]);
  // Seams: suppressed edges are skipped; a centre display of three keeps both sides.
  assert.strictEqual(chromeFrameAfter(polarisTrack(2), { suppressedEdges: { bottom: true } }).ops.length, 0);
  assert.deepStrictEqual(screens({ edgeMode: "both", suppressedEdges: { top: true } }), ["bottom"]);
  assert.deepStrictEqual(screens({ edgeMode: "sides", suppressedEdges: { left: true } }), ["right"]);
  assert.deepStrictEqual(screens({ edgeMode: "sides", suppressedEdges: { left: true, right: true } }), ["left", "right"]);
  assert.deepStrictEqual(window.ParalineLiquidChrome.getLiquidChromeLayout({ edgeMode: "sides", isMirrored: true }, 1920, 1080).map((e) => [e.logical, e.screen]), [["left", "right"], ["right", "left"]]);

  // Mirroring is an exact horizontal flip of the surface.
  const strokePoints = (ctx, flip) => ctx.ops.filter((op) => op.type === "stroke")
    .map((op) => op.path.map(([x, y]) => [flip ? 1920 - x : x, y].map((v) => v.toFixed(3)).join(",")).sort().join(";"));
  const plain = chromeFrameAfter(polarisTrack(5));
  const mirrored = chromeFrameAfter(polarisTrack(5), { isMirrored: true });
  assert.strictEqual(mirrored.ops.length, plain.ops.length);
  assert.deepStrictEqual(strokePoints(mirrored, true), strokePoints(plain, false));
  plain.ops.forEach((op, i) => assert.ok(Math.abs(op.globalAlpha - mirrored.ops[i].globalAlpha) < 1e-9));

  // Panoramic: the surface is continuous across the seam between displays,
  // and swells roll from the centre of the whole span.
  const across = (settings) => {
    loadTheme("liquidChrome.js");
    runChromeFrames(polarisTrack(6), 0, settings);
    return window.ParalineLiquidChrome.getLiquidChromeLayout(settings, 1920, 1080, "quality")[0];
  };
  const left = across({ panoramic: { enabled: true, xOffset: 0, spanWidth: 3840 } });
  const right = across({ panoramic: { enabled: true, xOffset: 1920, spanWidth: 3840 } });
  assert.ok(Math.abs(left.crest[left.crest.length - 1] - right.crest[0]) < 1e-6, "seamless at the seam");
  assert.ok(Math.abs(left.crest[left.crest.length - 2] - right.crest[1]) < 3, "and smooth across it");
  assert.strictEqual(left.span, 3840);
  const lone = across({});
  assert.notDeepStrictEqual(lone.crest, right.crest, "each display shows its own part of the span");
  // Mirrored displays read the span from the other side.
  const mirroredRight = across({ isMirrored: true, panoramic: { enabled: true, xOffset: 1920, spanWidth: 3840 } });
  assert.ok(Math.abs(mirroredRight.crest[mirroredRight.crest.length - 1] - right.crest[0]) < 1e-6);
});

test("multiMonitorThemes - liquidChrome freezes on pause, survives clock resets and layers", () => {
  loadTheme("liquidChrome.js");
  let time = runChromeFrames(polarisTrack(6));
  const first = createChromeContext();
  drawChromeFrame(first, { time: (time += 1 / 60), smoothedLevel: 0.6, audioBands: { bass: 0.9, mids: 0.6, highs: 0.8 } });
  const frozen = chromeSnapshot();
  const shape = (ctx) => JSON.stringify(ctx.ops.map((op) => [op.globalAlpha, op.path]));
  for (let i = 0; i < 3; i++) {
    const again = createChromeContext();
    drawChromeFrame(again, { time, smoothedLevel: 1, audioBands: { bass: 1, mids: 1, highs: 1 } });
    assert.strictEqual(shape(again), shape(first));
    assert.deepStrictEqual(chromeSnapshot(), frozen);
  }
  drawChromeFrame(createChromeQuietContext(), { time: NaN, smoothedLevel: 1 });
  assert.deepStrictEqual(chromeSnapshot(), frozen);
  drawChromeFrame(createChromeQuietContext(), { time: 0.5, smoothedLevel: 0.6 });
  assert.ok(Math.abs(chromeSnapshot().simTime - frozen.simTime - 1 / 60) < 1e-9, "clock reset: one small step");
  const reset = chromeSnapshot().simTime;
  drawChromeFrame(createChromeQuietContext(), { time: 90, smoothedLevel: 0.6 });
  assert.ok(Math.abs(chromeSnapshot().simTime - reset - 0.05) < 1e-9, "long gaps are capped");

  const frames = polarisTrack(5);
  const last = frames[frames.length - 1];
  loadTheme("liquidChrome.js");
  let t = runChromeFrames(frames);
  const direct = createChromeContext();
  drawChromeFrame(direct, { time: t + 1 / 60, smoothedLevel: last.level, audioBands: last.bands });
  loadTheme("liquidChrome.js");
  t = runChromeFrames(frames);
  const target = createChromeContext();
  drawChromeFrame(createLayerProxy(target, 0.5), { time: t + 1 / 60, smoothedLevel: last.level, audioBands: last.bands });
  assert.strictEqual(target.ops.length, direct.ops.length);
  target.ops.forEach((op, i) => assert.ok(Math.abs(op.globalAlpha - direct.ops[i].globalAlpha * 0.5) < 1e-9, `op ${i}`));
  assert.strictEqual(target.shadowBlur, 0);
  assert.strictEqual(target.saves, target.restores);

  const near = (a, b) => Math.abs(a - b) < 0.02;
  loadTheme("liquidChrome.js");
  runChromeFrames(Array.from({ length: 240 }, () => ({ level: 0.5 })));
  let s = chromeSnapshot();
  assert.ok(near(s.bass, 0.5) && near(s.mids, 0.5) && near(s.highs, 0.5), JSON.stringify(s));
  loadTheme("liquidChrome.js");
  runChromeFrames(Array.from({ length: 240 }, () => ({ level: 0.2, bands: { bass: 0.8, mids: NaN, highs: "x" } })));
  s = chromeSnapshot();
  assert.ok(near(s.bass, 0.8) && near(s.mids, 0.2) && near(s.highs, 0.2), JSON.stringify(s));
  loadTheme("liquidChrome.js");
  runChromeFrames(polarisTrack(8).map((f) => ({ level: f.level })));
  assert.ok(chromeSnapshot().beats >= 6, `${chromeSnapshot().beats} beats from the level only`);
});

// --- Bioluminescence ---

const BIO_DEFAULTS = {
  colorStyle: "abyssal",
  edgeMode: "bottom",
  density: "medium",
  motionStyle: "balanced",
  sensitivity: "medium",
  glowStrength: "medium",
  suppressedEdges: { left: false, right: false, top: false, bottom: false },
  isMirrored: false,
  panoramic: null
};

function drawBioFrame(ctx, overrides = {}) {
  window.ParalineBioluminescence.drawBioluminescence({
    context: ctx,
    width: 1920,
    height: 1080,
    time: 1.0,
    smoothedLevel: 0.4,
    performanceMode: "quality",
    ...overrides,
    settings: { ...BIO_DEFAULTS, ...(overrides.settings || {}) }
  });
}

function runBioFrames(frames, startTime = 0, settings = {}, performanceMode = "quality", size = {}) {
  let time = startTime;
  for (const frame of frames) {
    time += 1 / 60;
    drawBioFrame(createHorizonQuietContext(), { time, smoothedLevel: frame.level, audioBands: frame.bands, settings, performanceMode, ...size });
  }
  return time;
}

function bioFrameAfter(frames, settings = {}, performanceMode = "quality", size = {}) {
  loadTheme("bioluminescence.js");
  const time = runBioFrames(frames.slice(0, -1), 0, settings, performanceMode, size);
  const last = frames[frames.length - 1];
  const ctx = createHorizonContext();
  drawBioFrame(ctx, { time: time + 1 / 60, smoothedLevel: last.level, audioBands: last.bands, settings, performanceMode, ...size });
  return ctx;
}

const bioSnapshot = () => window.ParalineBioluminescence.getBioluminescenceSnapshot();
const bioLayout = (...args) => window.ParalineBioluminescence.getBioluminescenceLayout(...args);
const bioSilence = (count) => Array.from({ length: count }, () => ({ level: 0, bands: { bass: 0, mids: 0, highs: 0 } }));
const bioSteady = (count) => Array.from({ length: count }, () => ({ level: 0.4, bands: { bass: 0.3, mids: 0.3, highs: 0.2 } }));

// The five kinds of draw call, in the order they appear.
function bioPasses(ctx) {
  const isGradient = (style, kind, stops) => style && typeof style === "object" && style.kind === kind && (!stops || style.stops.length === stops);
  return {
    wash: ctx.ops.filter((op) => op.type === "fill" && isGradient(op.fillStyle, "linear")),
    blooms: ctx.ops.filter((op) => op.type === "fill" && isGradient(op.fillStyle, "radial")),
    membranes: ctx.ops.filter((op) => op.type === "stroke" && isGradient(op.strokeStyle, "linear", 5)),
    filaments: ctx.ops.filter((op) => op.type === "stroke" && isGradient(op.strokeStyle, "linear", 3)),
    motes: ctx.ops.filter((op) => op.type === "fill" && typeof op.fillStyle === "string"),
    index: (op) => ctx.ops.indexOf(op)
  };
}

test("multiMonitorThemes - bioluminescence draws four abyssal layers without shadowBlur", () => {
  const ctx = bioFrameAfter(polarisTrack(8.4));
  assert.ok(ctx.ops.every((op) => op.shadowBlur === 0), "no shadowBlur anywhere");
  assert.strictEqual(ctx.globalAlpha, 1);
  assert.strictEqual(ctx.saves, ctx.restores);
  const p = bioPasses(ctx);
  for (const name of ["wash", "blooms", "membranes", "filaments", "motes"]) assert.ok(p[name].length > 0, name);
  assert.strictEqual(p.wash.length + p.blooms.length + p.membranes.length + p.filaments.length + p.motes.length, ctx.ops.length);
  const at = (ops) => ops.map(p.index);
  assert.ok(Math.max(...at(p.wash)) < Math.min(...at(p.blooms)));
  assert.ok(Math.max(...at(p.blooms)) < Math.min(...at(p.membranes)));
  assert.ok(Math.max(...at(p.membranes)) < Math.min(...at(p.filaments)));
  assert.ok(Math.max(...at(p.filaments)) < Math.min(...at(p.motes)));

  for (const op of p.wash) {
    assert.ok(op.globalAlpha >= 0.04 && op.globalAlpha <= 0.14, `wash ${op.globalAlpha}`);
    assert.strictEqual(stopAlpha(op.fillStyle.stops[op.fillStyle.stops.length - 1]), 0);
    assert.strictEqual(op.fillStyle.stops[0][1], "rgba(79, 70, 229, 1)", "deep abyssal indigo at the bezel");
  }
  for (const op of [...p.blooms, ...p.membranes]) assert.ok(op.globalAlpha >= 0.04 - 1e-9 && op.globalAlpha <= 0.18 + 1e-9, `veil ${op.globalAlpha}`);
  for (const op of p.blooms) assert.strictEqual(stopAlpha(op.fillStyle.stops[op.fillStyle.stops.length - 1]), 0, "blooms fade out");
  for (const op of p.membranes) {
    const stops = op.strokeStyle.stops.map(stopAlpha);
    assert.deepStrictEqual([stops[0], stops[4]], [0, 0], "membranes dissolve at their skirts");
    assert.strictEqual(stops[2], 1);
  }
  for (const op of p.filaments) {
    assert.ok(op.lineWidth >= 0.6 - 1e-9 && op.lineWidth <= 1.4 + 1e-9, `filament width ${op.lineWidth}`);
    assert.ok(op.globalAlpha >= 0.12 - 1e-9 && op.globalAlpha <= 0.38 + 1e-9, `filament alpha ${op.globalAlpha}`);
    const stops = op.strokeStyle.stops;
    assert.strictEqual(stopAlpha(stops[stops.length - 1]), 0, "fades to nothing at the tip");
    const [x0, y0] = op.path[0];
    const [x1, y1] = op.path[op.path.length - 1];
    assert.ok(Math.abs(op.strokeStyle.args[0] - x0) < 1e-6 && Math.abs(op.strokeStyle.args[3] - y1) < 1e-6 && Math.abs(op.strokeStyle.args[2] - x1) < 1e-6 && Math.abs(op.strokeStyle.args[1] - y0) < 1e-6, "gradient runs root to tip");
  }
  // Motes: 0.7-2.1 px circles (the arcs record their bounding corners).
  for (const op of p.motes) {
    for (let i = 0; i + 2 < op.path.length; i += 3) {
      const r = (op.path[i + 2][0] - op.path[i + 1][0]) / 2;
      assert.ok(r >= 0.7 - 1e-9 && r <= 4.2 + 1e-9, `mote radius ${r}`);
    }
  }
  // Bells are organic domes: 3-5 per 1920 px at medium density.
  const pockets = bioLayout({}, 1920, 1080, "quality", 0.5)[0].pockets.filter((pk) => pk.p >= 0 && pk.p <= 1920);
  assert.ok(pockets.length >= 3 && pockets.length <= 5, `${pockets.length} bells`);
});

test("multiMonitorThemes - bioluminescence scales its layers with the performance mode", () => {
  const count = (mode) => {
    const ctx = bioFrameAfter(polarisTrack(6, { hats: false }), {}, mode);
    const p = bioPasses(ctx);
    const all = bioLayout({}, 1920, 1080, mode)[0].pockets;
    const visible = all.length;
    const onScreen = all.filter((pk) => pk.p >= 0 && pk.p <= 1920).length;
    const halos = p.motes.filter((op) => op.globalAlpha < 0.2).length;
    return { bloomsPerBell: p.blooms.length / visible, membranesPerBell: p.membranes.length / visible, tendrilsPerBell: p.filaments.length / visible, halos, pockets: onScreen };
  };
  const [quality, balanced, performance] = ["quality", "balanced", "performance"].map(count);
  assert.deepStrictEqual([quality.bloomsPerBell, balanced.bloomsPerBell, performance.bloomsPerBell], [2, 2, 1]);
  assert.deepStrictEqual([quality.membranesPerBell, balanced.membranesPerBell, performance.membranesPerBell], [6, 4, 1]);
  assert.deepStrictEqual([quality.tendrilsPerBell, balanced.tendrilsPerBell, performance.tendrilsPerBell], [3, 2, 1]);
  assert.ok(performance.pockets < quality.pockets, "fewer bells in performance mode");
  assert.strictEqual(performance.halos, 0, "crisp motes without halos");
  assert.ok(quality.halos >= 1, "soft mote halos in quality mode");
  // Balanced: halos only on motes lit by a treble sparkle.
  const balancedQuiet = bioPasses(bioFrameAfter(polarisTrack(6, { hats: false }), {}, "balanced")).motes;
  assert.ok(balancedQuiet.every((op) => op.globalAlpha >= 0.2), "no halos without a sparkle in balanced mode");
});

test("multiMonitorThemes - bioluminescence hugs the edges and keeps the centre clear", () => {
  for (const [width, height] of [[1920, 1080], [1080, 1920], [3440, 1440], [3840, 2160], [800, 600]]) {
    for (const edgeMode of ["bottom", "top", "both", "sides"]) {
      const settings = { edgeMode, density: "high", glowStrength: "strong", sensitivity: "high", motionStyle: "energetic" };
      loadTheme("bioluminescence.js");
      let time = runBioFrames(polarisTrack(5, { loud: 1.5 }), 0, settings, "quality", { width, height });
      const layout = bioLayout(settings, width, height, "quality");
      for (const edge of layout) {
        const cross = edge.screen === "top" || edge.screen === "bottom" ? height : width;
        const scale = Math.max(0.75, Math.min(1.3, Math.min(width, height) / 1080));
        assert.ok(edge.extent <= 135 * scale + 1e-9 && edge.extent <= cross * 0.125 + 1e-9, "the central 75% stays clear");
        for (const pocket of edge.pockets) assert.ok(pocket.top < edge.extent && pocket.rim > 0);
      }
      const extent = layout[0].extent;
      for (let i = 0; i < 2; i++) {
        const ctx = createHorizonContext();
        drawBioFrame(ctx, { time: (time += 1 / 60), smoothedLevel: 1, audioBands: { bass: 1, mids: 1, highs: 1 }, settings, width, height });
        for (const op of ctx.ops) {
          const pad = op.type === "stroke" ? op.lineWidth / 2 : 0;
          for (const [x, y] of op.path) {
            const depth = chromeDepth(x, y, width, height, edgeMode);
            assert.ok(depth + pad <= extent + 0.5, `${width}x${height} ${edgeMode}: ${op.type} at depth ${depth.toFixed(1)} > ${extent.toFixed(1)}`);
          }
        }
      }
    }
  }
  // At 1080p the veils reach between ~45 and 135 px from the bezel.
  loadTheme("bioluminescence.js");
  const tops = (lift) => bioLayout({}, 1920, 1080, "quality", lift)[0].pockets.map((pk) => pk.top);
  assert.ok(Math.min(...tops(0)) >= 45, `quiet veils ${Math.min(...tops(0)).toFixed(0)} px`);
  assert.ok(Math.max(...tops(1)) <= 135 && Math.max(...tops(1)) > Math.max(...tops(0)) + 20, "louder veils reach further");
  // Density spaces the bells.
  const spacing = (settings) => bioLayout(settings, 1920, 1080, "quality")[0].spacing;
  assert.ok(spacing({ density: "low" }) > spacing({}) && spacing({}) > spacing({ density: "high" }));
  assert.ok(Math.abs(spacing({ density: "custom", customGap: 7 }) - spacing({})) < 1e-9);
});

test("multiMonitorThemes - bioluminescence breathes and surges liquidly on kicks", () => {
  // Bells breathe on their own, slowly, even in silence.
  loadTheme("bioluminescence.js");
  let time = runBioFrames(bioSilence(60));
  const breathe0 = bioLayout({}, 1920, 1080, "quality")[0].pockets.map((pk) => pk.breathe);
  time = runBioFrames(bioSilence(180), time);
  const breathe1 = bioLayout({}, 1920, 1080, "quality")[0].pockets.map((pk) => pk.breathe);
  assert.ok(breathe0.some((b, i) => Math.abs(b - breathe1[i]) > 0.1), "the bells breathe");
  assert.strictEqual(bioSnapshot().beats, 0);

  // Level: filaments extend further with the music.
  const tendrilReach = (frames) => {
    const p = bioPasses(bioFrameAfter(frames));
    return Math.max(...p.filaments.map((op) => Math.hypot(op.path[op.path.length - 1][0] - op.path[0][0], op.path[op.path.length - 1][1] - op.path[0][1])));
  };
  assert.ok(tendrilReach(polarisTrack(8, { loud: 1.3 })) > tendrilReach(bioSilence(480)) * 1.3, "filaments extend with the level");

  // Kicks: one surge each; a steady tone none.
  loadTheme("bioluminescence.js");
  time = runBioFrames(polarisTrack(4));
  const before = bioSnapshot().beats;
  runBioFrames(polarisTrack(12).slice(240), time);
  const beats = bioSnapshot().beats - before;
  assert.ok(beats >= 13 && beats <= 20, `${beats} beats for 16 kicks`);
  assert.ok(bioSnapshot().surges.length <= 4);
  loadTheme("bioluminescence.js");
  runBioFrames(polarisTrack(10, { kicks: false, hats: false, melody: false }));
  assert.strictEqual(bioSnapshot().beats, 0);

  // One kick: the centre bell contracts first, then blooms; the surge reaches
  // the outer bells later. Changes are gradual (no strobing).
  loadTheme("bioluminescence.js");
  time = runBioFrames(bioSteady(240));
  for (let i = 0; i < 10 && bioSnapshot().beats === 0; i++) time = runBioFrames([{ level: 0.5, bands: { bass: 0.9, mids: 0.3, highs: 0.2 } }], time);
  assert.strictEqual(bioSnapshot().beats, 1);
  const trace = new Map();
  let maxStep = 0;
  let previous = null;
  for (let f = 0; f < 150; f++) {
    time = runBioFrames(bioSteady(1), time);
    const pockets = bioLayout({}, 1920, 1080, "quality")[0].pockets;
    for (const pk of pockets) {
      if (!trace.has(pk.k)) trace.set(pk.k, []);
      trace.get(pk.k).push({ f, u: pk.u, bloom: pk.surge, contract: pk.contract, top: pk.top });
    }
    if (previous) for (const pk of pockets) {
      const old = previous.find((o) => o.k === pk.k);
      if (old) maxStep = Math.max(maxStep, Math.abs(pk.top - old.top));
    }
    previous = pockets;
  }
  const tracks = [...trace.values()].filter((t) => t.length === 150);
  const peakFrame = (t, key) => t.reduce((best, s) => (s[key] > best[key] ? s : best))[ "f" ];
  const byDistance = tracks.slice().sort((a, b) => Math.abs(a[0].u - 960) - Math.abs(b[0].u - 960));
  const centre = byDistance[0];
  const outer = byDistance[byDistance.length - 1];
  assert.ok(Math.max(...centre.map((s) => s.bloom)) > 0.4, "the centre bell blooms");
  assert.ok(Math.max(...centre.map((s) => s.contract)) > 0.2, "after contracting");
  assert.ok(peakFrame(centre, "contract") < peakFrame(centre, "bloom"), "contract, then bloom");
  assert.ok(peakFrame(outer, "bloom") > peakFrame(centre, "bloom") + 20, "the surge propagates outward along the edge");
  assert.ok(maxStep < 2.5, `largest per-frame change in a bell ${maxStep.toFixed(2)} px`);

  // The bloom brightens the veils.
  const veilAlpha = (frames) => bioPasses(bioFrameAfter(frames)).blooms.reduce((s, op) => s + op.globalAlpha, 0);
  const kick = [...bioSteady(240), ...Array.from({ length: 3 }, () => ({ level: 0.5, bands: { bass: 0.9, mids: 0.3, highs: 0.2 } })), ...bioSteady(24)];
  assert.ok(veilAlpha(kick) > veilAlpha(bioSteady(267)) * 1.1, "the surge glows through the veils within ~0.4 s of the kick");
});

test("multiMonitorThemes - bioluminescence mids sway the current, highs wake the plankton", () => {
  const over = (frames, key, settings = {}) => {
    loadTheme("bioluminescence.js");
    runBioFrames(frames.slice(0, 180), 0, settings);
    const start = bioSnapshot()[key];
    runBioFrames(frames.slice(180), 3, settings);
    return bioSnapshot()[key] - start;
  };
  const steady = bioSteady(480);
  const rising = steady.map((f, i) => (i < 180 ? f : { level: 0.4, bands: { bass: 0.3, mids: 0.3 + 0.0015 * (i - 180), highs: 0.2 } }));
  assert.ok(over(rising, "swayPhase") > over(steady, "swayPhase") * 1.2, "mids sway the tendrils faster");
  assert.ok(over(rising, "drift") > over(steady, "drift") * 1.2, "mids speed the current");
  assert.ok(over(steady, "drift") > 0 && over(steady, "swayPhase") > 0, "the water never stops");
  assert.ok(over(steady, "drift", { motionStyle: "energetic" }) > over(steady, "drift", { motionStyle: "calm" }) * 2);
  assert.ok(Math.abs(over(steady, "drift", { motionStyle: "custom", customSpeed: 30 }) - over(steady, "drift")) < 1e-9);
  // The tendrils actually move.
  const tendrils = (frames) => JSON.stringify(bioPasses(bioFrameAfter(frames)).filaments.map((op) => op.path));
  assert.notStrictEqual(tendrils(bioSteady(200)), tendrils(bioSteady(230)));

  // Highs: treble transients send sparkle waves through brighter plankton.
  const sparkles = (hats) => {
    loadTheme("bioluminescence.js");
    runBioFrames(polarisTrack(8, { hats }));
    return bioSnapshot().sparkles;
  };
  assert.ok(sparkles(true) >= 8, `${sparkles(true)} treble transients`);
  assert.ok(sparkles(false) <= 1);
  const glow = (hats) => {
    const frames = polarisTrack(8, { hats });
    loadTheme("bioluminescence.js");
    let time = runBioFrames(frames.slice(0, -40));
    let total = 0;
    for (const frame of frames.slice(-40)) {
      const ctx = createHorizonContext();
      drawBioFrame(ctx, { time: (time += 1 / 60), smoothedLevel: frame.level, audioBands: frame.bands });
      total += bioPasses(ctx).motes.reduce((s, op) => s + op.globalAlpha * op.path.length, 0);
    }
    return total;
  };
  assert.ok(glow(true) > glow(false) * 1.15, "hi-hats make the plankton sparkle");
  assert.ok(bioSnapshot().motes > 0);
});

test("multiMonitorThemes - bioluminescence palettes, glow and sensitivity", () => {
  loadTheme("bioluminescence.js");
  const { getBioluminescenceAudioMultiplier, getBioluminescencePalette } = window.ParalineBioluminescence;
  const hex = (c) => "#" + c.map((v) => v.toString(16).padStart(2, "0")).join("");
  assert.deepStrictEqual(getBioluminescencePalette({}).map(hex), ["#ecfeff", "#2dd4bf", "#4f46e5"]);
  assert.deepStrictEqual(getBioluminescencePalette({ colorStyle: "seafoam" }).map(hex), ["#f0fdfa", "#06b6d4", "#1d4ed8"]);
  assert.deepStrictEqual(getBioluminescencePalette({ colorStyle: "coralViolet" }).map(hex), ["#fdf2f8", "#e879f9", "#4338ca"]);
  assert.deepStrictEqual(getBioluminescencePalette({ colorStyle: "moonJelly" }).map(hex), ["#f8fafc", "#7dd3fc", "#8b5cf6"]);
  assert.deepStrictEqual(getBioluminescencePalette({ colorStyle: "nope" }), getBioluminescencePalette({}));
  assert.deepStrictEqual(getBioluminescencePalette({ colorStyle: "custom", customColors: ["#ff0000", "#00ff00", "#0000ff"] }).map(hex), ["#ff0000", "#00ff00", "#0000ff"]);
  const two = getBioluminescencePalette({ colorStyle: "custom", customColors: ["#ffffff", "plankton", "#22d3ee"] });
  assert.deepStrictEqual(two.slice(0, 2).map(hex), ["#ffffff", "#22d3ee"]);
  assert.ok(two[2].every((v, i) => v <= two[1][i]), "a deepened abyss");
  const one = getBioluminescencePalette({ colorStyle: "custom", customColors: ["#22d3ee"] });
  assert.ok(one[0].every((v, i) => v >= one[1][i]) && one[2].every((v, i) => v <= one[1][i]), "pale core, deep abyss");
  for (const customColors of [["x", 2, null], "#fff", undefined]) {
    assert.deepStrictEqual(getBioluminescencePalette({ colorStyle: "custom", customColors }), getBioluminescencePalette({}));
  }
  assert.deepStrictEqual(["low", "medium", "high"].map((sensitivity) => getBioluminescenceAudioMultiplier({ sensitivity })), [2.2, 3.0, 4.2]);
  assert.ok(Math.abs(getBioluminescenceAudioMultiplier({ sensitivity: "custom", customSensitivity: 60 }) - 6) < 1e-9);
  const glow = (settings) => bioPasses(bioFrameAfter(polarisTrack(3), settings)).blooms.reduce((s, op) => s + op.globalAlpha, 0);
  assert.ok(glow({ glowStrength: "soft" }) < glow({}) && glow({}) < glow({ glowStrength: "strong" }));
  assert.ok(Math.abs(glow({ glowStrength: "custom", customGlowStrength: 30 }) - glow({})) < 1e-9);
});

test("multiMonitorThemes - bioluminescence edges, seams, mirroring and panoramic continuity", () => {
  loadTheme("bioluminescence.js");
  const screens = (settings) => bioLayout(settings, 1920, 1080).map((e) => e.screen);
  assert.deepStrictEqual(screens({}), ["bottom"]);
  assert.deepStrictEqual(screens({ edgeMode: "top" }), ["top"]);
  assert.deepStrictEqual(screens({ edgeMode: "both" }), ["bottom", "top"]);
  assert.deepStrictEqual(screens({ edgeMode: "sides" }), ["left", "right"]);
  assert.strictEqual(bioFrameAfter(polarisTrack(2), { suppressedEdges: { bottom: true } }).ops.length, 0);
  assert.deepStrictEqual(screens({ edgeMode: "both", suppressedEdges: { top: true } }), ["bottom"]);
  assert.deepStrictEqual(screens({ edgeMode: "sides", suppressedEdges: { left: true } }), ["right"]);
  assert.deepStrictEqual(screens({ edgeMode: "sides", suppressedEdges: { left: true, right: true } }), ["left", "right"], "centre display of three keeps both sides");
  assert.deepStrictEqual(bioLayout({ edgeMode: "sides", isMirrored: true }, 1920, 1080).map((e) => [e.logical, e.screen]), [["left", "right"], ["right", "left"]]);
  const sides = bioFrameAfter(polarisTrack(3), { edgeMode: "sides" });
  assert.ok(sides.ops.every((op) => op.path.every(([x]) => x <= 140 || x >= 1780)), "sides stay at the sides");

  // Mirroring is an exact horizontal flip.
  const strokePoints = (ctx, flip) => ctx.ops.filter((op) => op.type === "stroke")
    .map((op) => op.path.map(([x, y]) => [flip ? 1920 - x : x, y].map((v) => v.toFixed(3)).join(",")).sort().join(";")).sort();
  const plain = bioFrameAfter(polarisTrack(5));
  const mirrored = bioFrameAfter(polarisTrack(5), { isMirrored: true });
  assert.strictEqual(mirrored.ops.length, plain.ops.length);
  assert.deepStrictEqual(strokePoints(mirrored, true), strokePoints(plain, false));
  plain.ops.forEach((op, i) => assert.ok(Math.abs(op.globalAlpha - mirrored.ops[i].globalAlpha) < 1e-9, `op ${i}`));

  // Panoramic: bells continue across the seam between displays.
  const across = (settings) => {
    loadTheme("bioluminescence.js");
    runBioFrames(polarisTrack(6), 0, settings);
    return bioLayout(settings, 1920, 1080, "quality")[0];
  };
  const left = across({ panoramic: { enabled: true, xOffset: 0, spanWidth: 3840 } });
  const right = across({ panoramic: { enabled: true, xOffset: 1920, spanWidth: 3840 } });
  const shared = left.pockets.filter((pk) => right.pockets.some((o) => o.k === pk.k));
  assert.ok(shared.length >= 1, "a bell near the seam shows on both displays");
  for (const pk of shared) {
    const other = right.pockets.find((o) => o.k === pk.k);
    assert.ok(Math.abs(pk.u - other.u) < 1e-6 && Math.abs(pk.top - other.top) < 1e-6 && Math.abs(pk.halfWidth - other.halfWidth) < 1e-6, "the same bell, the same shape");
    assert.ok(Math.abs(other.p - (pk.p - 1920)) < 1e-6, "at the matching position");
  }
  assert.ok(right.pockets.some((pk) => !left.pockets.some((o) => o.k === pk.k)), "each display shows its own part of the span");
});

test("multiMonitorThemes - bioluminescence freezes on pause, survives clock resets and layers", () => {
  loadTheme("bioluminescence.js");
  let time = runBioFrames(polarisTrack(6));
  const first = createHorizonContext();
  drawBioFrame(first, { time: (time += 1 / 60), smoothedLevel: 0.6, audioBands: { bass: 0.9, mids: 0.6, highs: 0.8 } });
  const frozen = bioSnapshot();
  const shape = (ctx) => JSON.stringify(ctx.ops.map((op) => [op.globalAlpha, op.path]));
  for (let i = 0; i < 3; i++) {
    const again = createHorizonContext();
    drawBioFrame(again, { time, smoothedLevel: 1, audioBands: { bass: 1, mids: 1, highs: 1 } });
    assert.strictEqual(shape(again), shape(first), "paused frames are identical, motes included");
    assert.deepStrictEqual(bioSnapshot(), frozen);
  }
  drawBioFrame(createHorizonQuietContext(), { time: NaN, smoothedLevel: 1 });
  assert.deepStrictEqual(bioSnapshot(), frozen);
  drawBioFrame(createHorizonQuietContext(), { time: 0.5, smoothedLevel: 0.6 });
  assert.ok(Math.abs(bioSnapshot().simTime - frozen.simTime - 1 / 60) < 1e-9, "clock reset: one small step");
  const reset = bioSnapshot().simTime;
  drawBioFrame(createHorizonQuietContext(), { time: 90, smoothedLevel: 0.6 });
  assert.ok(Math.abs(bioSnapshot().simTime - reset - 0.05) < 1e-9, "long gaps are capped");

  const frames = polarisTrack(5);
  const last = frames[frames.length - 1];
  loadTheme("bioluminescence.js");
  let t = runBioFrames(frames);
  const direct = createHorizonContext();
  drawBioFrame(direct, { time: t + 1 / 60, smoothedLevel: last.level, audioBands: last.bands });
  loadTheme("bioluminescence.js");
  t = runBioFrames(frames);
  const target = createHorizonContext();
  drawBioFrame(createLayerProxy(target, 0.5), { time: t + 1 / 60, smoothedLevel: last.level, audioBands: last.bands });
  assert.strictEqual(target.ops.length, direct.ops.length);
  target.ops.forEach((op, i) => assert.ok(Math.abs(op.globalAlpha - direct.ops[i].globalAlpha * 0.5) < 1e-9, `op ${i}`));
  assert.strictEqual(target.shadowBlur, 0);
  assert.strictEqual(target.saves, target.restores);

  const near = (a, b) => Math.abs(a - b) < 0.02;
  loadTheme("bioluminescence.js");
  runBioFrames(Array.from({ length: 240 }, () => ({ level: 0.5 })));
  let s = bioSnapshot();
  assert.ok(near(s.bass, 0.5) && near(s.mids, 0.5) && near(s.highs, 0.5), JSON.stringify(s));
  loadTheme("bioluminescence.js");
  runBioFrames(Array.from({ length: 240 }, () => ({ level: 0.2, bands: { bass: 0.8, mids: NaN, highs: "x" } })));
  s = bioSnapshot();
  assert.ok(near(s.bass, 0.8) && near(s.mids, 0.2) && near(s.highs, 0.2), JSON.stringify(s));
  loadTheme("bioluminescence.js");
  runBioFrames(polarisTrack(8).map((f) => ({ level: f.level })));
  assert.ok(bioSnapshot().beats >= 6, `${bioSnapshot().beats} beats from the level only`);
});


test("multiMonitorThemes - shared hexToHsl, custom multipliers, pause freeze, and dual-layer state resets", () => {
  loadTheme("shared.js");
  assert.deepStrictEqual(window.ParalineShared.hexToHsl("not-a-color"), { h: 0, s: 0, l: 0 });

  function makeFullCtx() {
    const ops = [];
    const ctx = {
      ops,
      saves: 0,
      restores: 0,
      globalAlpha: 1,
      shadowBlur: 0,
      shadowColor: "transparent",
      lineWidth: 1,
      strokeStyle: "",
      fillStyle: "",
      save() { ctx.saves += 1; },
      restore() { ctx.restores += 1; },
      beginPath() {},
      closePath() {},
      clip() {},
      moveTo(x, y) { ops.push(["moveTo", Number(x.toFixed(2)), Number(y.toFixed(2))]); },
      lineTo(x, y) { ops.push(["lineTo", Number(x.toFixed(2)), Number(y.toFixed(2))]); },
      quadraticCurveTo(cx, cy, x, y) { ops.push(["quad", Number(x.toFixed(2)), Number(y.toFixed(2))]); },
      arc(x, y, r) { ops.push(["arc", Number(x.toFixed(2)), Number(y.toFixed(2)), Number(r.toFixed(2))]); },
      rect(x, y, w, h) { ops.push(["rect", x, y, w, h]); },
      roundRect(x, y, w, h) { ops.push(["roundRect", Number(x.toFixed(2)), Number(y.toFixed(2))]); },
      fillRect(x, y, w, h) { ops.push(["fillRect", x, y, w, h, ctx.globalAlpha]); },
      fill() { ops.push(["fill", ctx.globalAlpha]); },
      stroke() { ops.push(["stroke", ctx.globalAlpha, ctx.lineWidth]); },
      createLinearGradient() {
        const stops = [];
        return { stops, addColorStop(_p, c) { stops.push(c); } };
      },
      createRadialGradient() {
        const stops = [];
        return { stops, addColorStop(_p, c) { stops.push(c); } };
      },
      setTransform() {}
    };
    return ctx;
  }

  // FlowBorder: balanced save/restore and shadow reset with invalid custom colors
  loadTheme("flowBorder.js");
  const flowCtx = makeFullCtx();
  window.ParalineFlowBorder.drawFlowBorder({
    context: flowCtx,
    width: 1920,
    height: 1080,
    smoothedLevel: 0.5,
    flowTravelDistance: 120,
    settings: { colorStyle: "custom", customColors: ["invalid", "bad"] },
    performanceMode: "quality"
  });
  assert.strictEqual(flowCtx.saves, flowCtx.restores);
  assert.strictEqual(flowCtx.shadowBlur, 0);
  assert.strictEqual(flowCtx.globalAlpha, 1);

  // RippleFlow: custom sensitivity multiplier and custom intensity profile
  loadTheme("rippleFlow.js");
  assert.ok(Math.abs(window.ParalineRippleFlow.getRippleFlowAudioMultiplier({ sensitivity: "custom", customSensitivity: 60 }) - 6.4) < 1e-9);
  const rippleCtx = makeFullCtx();
  window.ParalineRippleFlow.drawRippleFlow({
    context: createLayerProxy(rippleCtx, 0.5),
    width: 1920,
    height: 1080,
    time: 1.0,
    smoothedLevel: 0.6,
    settings: { mode: "flatRipples", intensity: "custom", customSensitivity: 60 }
  });
  assert.strictEqual(rippleCtx.saves, rippleCtx.restores);
  assert.strictEqual(rippleCtx.shadowBlur, 0);

  // CrimsonDusk: balanced save/restore, no option mutation, shadow & alpha reset
  loadTheme("crimsonDusk.js");
  const crimsonOptions = {
    context: makeFullCtx(),
    width: 1920,
    height: 1080,
    time: 2.0,
    smoothedLevel: 0.5,
    settings: { barMode: "both", glowStrength: "strong" },
    performanceMode: "quality"
  };
  window.ParalineCrimsonDusk.drawCrimsonDusk(crimsonOptions);
  assert.strictEqual("reducedMotion" in crimsonOptions, false);
  assert.strictEqual(crimsonOptions.context.saves, crimsonOptions.context.restores);
  assert.strictEqual(crimsonOptions.context.shadowBlur, 0);
  assert.strictEqual(crimsonOptions.context.globalAlpha, 1);

  // DotParticles & AuroraDrift: pause frames (delta === 0) are identical
  loadTheme("dotParticles.js");
  const dotFirst = makeFullCtx();
  window.ParalineDotParticles.drawDotParticles({ context: dotFirst, width: 1920, height: 1080, time: 1.0, smoothedLevel: 0.5, settings: { directionBehavior: "beatReactive" } });
  const dotSecond = makeFullCtx();
  window.ParalineDotParticles.drawDotParticles({ context: dotSecond, width: 1920, height: 1080, time: 1.0, smoothedLevel: 0.9, settings: { directionBehavior: "beatReactive" } });
  assert.deepStrictEqual(dotSecond.ops, dotFirst.ops);
  assert.strictEqual(dotSecond.saves, dotSecond.restores);
  assert.strictEqual(dotSecond.shadowBlur, 0);

  loadTheme("auroraDrift.js");
  const aurFirst = makeFullCtx();
  window.ParalineAuroraDrift.drawAuroraDrift({ context: aurFirst, width: 1920, height: 1080, time: 2.0, smoothedLevel: 0.5, settings: {} });
  const aurSecond = makeFullCtx();
  window.ParalineAuroraDrift.drawAuroraDrift({ context: aurSecond, width: 1920, height: 1080, time: 2.0, smoothedLevel: 0.9, settings: {} });
  assert.deepStrictEqual(aurSecond.ops, aurFirst.ops);
  assert.strictEqual(aurSecond.saves, aurSecond.restores);
});

test("multiMonitorThemes - auroraDrift palette gating, layer density, audio bands, driftSpeed freeze, and safe stops", () => {
  loadTheme("shared.js");
  loadTheme("auroraDrift.js");

  function makeAuroraCtx() {
    const fills = [];
    const strokes = [];
    const gradients = [];
    const ctx = {
      fills,
      strokes,
      gradients,
      saves: 0,
      restores: 0,
      globalAlpha: 1,
      globalCompositeOperation: "source-over",
      shadowBlur: 0,
      shadowColor: "transparent",
      lineWidth: 1,
      lineCap: "butt",
      lineJoin: "miter",
      strokeStyle: "",
      fillStyle: "",
      save() { ctx.saves += 1; },
      restore() { ctx.restores += 1; },
      beginPath() {},
      closePath() {},
      moveTo() {},
      lineTo() {},
      quadraticCurveTo() {},
      fillRect() {},
      fill() { fills.push(ctx.fillStyle); },
      stroke() { strokes.push({ strokeStyle: ctx.strokeStyle, lineWidth: ctx.lineWidth }); },
      createLinearGradient() {
        const stops = [];
        const g = {
          stops,
          addColorStop(offset, color) {
            assert.ok(offset >= 0 && offset <= 1, `Gradient offset out of bounds: ${offset}`);
            stops.push({ offset, color });
          }
        };
        gradients.push(g);
        return g;
      }
    };
    return ctx;
  }

  // 1. Preset colorPalette ignores leftover gradientStops; "custom" uses gradientStops
  const emeraldCtx = makeAuroraCtx();
  window.ParalineAuroraDrift.drawAuroraDrift({
    context: emeraldCtx,
    width: 1920,
    height: 1080,
    time: 1.0,
    smoothedLevel: 0.4,
    settings: {
      colorPalette: "emeraldSky",
      gradientStops: [{ pos: 0, color: "#ff0000" }, { pos: 1, color: "#ff0000" }]
    }
  });
  const emeraldHue = parseHue(emeraldCtx.fills[0].stops[1].color);
  assert.ok(emeraldHue >= 135 && emeraldHue <= 195, `Expected emeraldSky hue, got ${emeraldHue}`);

  const customColorCtx = makeAuroraCtx();
  window.ParalineAuroraDrift.drawAuroraDrift({
    context: customColorCtx,
    width: 1920,
    height: 1080,
    time: 1.05,
    smoothedLevel: 0.4,
    settings: {
      colorPalette: "custom",
      gradientStops: [{ pos: 0, color: "#ff0000" }, { pos: 1, color: "#ff0000" }]
    }
  });
  const customHue = parseHue(customColorCtx.fills[0].stops[1].color);
  assert.ok(customHue <= 5 || customHue >= 355, `Expected red custom hue, got ${customHue}`);
  assert.strictEqual(customColorCtx.saves, customColorCtx.restores);

  // 2. layerDensity presets ignore layerCount unless layerDensity === "custom"
  const lightCtx = makeAuroraCtx();
  window.ParalineAuroraDrift.drawAuroraDrift({
    context: lightCtx,
    width: 1920,
    height: 1080,
    time: 1.1,
    smoothedLevel: 0.4,
    settings: { layerDensity: "light", layerCount: 6 }
  });
  assert.strictEqual(lightCtx.fills.length, 3);

  const customLayerCtx = makeAuroraCtx();
  window.ParalineAuroraDrift.drawAuroraDrift({
    context: customLayerCtx,
    width: 1920,
    height: 1080,
    time: 1.15,
    smoothedLevel: 0.4,
    settings: { layerDensity: "custom", layerCount: 2 }
  });
  assert.strictEqual(customLayerCtx.fills.length, 2);

  // 3. Extreme atmosphericFade keeps gradient stop offsets in [0, 1] without throwing
  const fadeCtx = makeAuroraCtx();
  assert.doesNotThrow(() => {
    window.ParalineAuroraDrift.drawAuroraDrift({
      context: fadeCtx,
      width: 1920,
      height: 1080,
      time: 1.2,
      smoothedLevel: 0.5,
      settings: { atmosphericFade: 2.5 }
    });
  });

  // 4. driftSpeed: 0 with motionSpeed: "custom" freezes horizon & layer colors across frames
  loadTheme("auroraDrift.js");
  const freeze1 = makeAuroraCtx();
  window.ParalineAuroraDrift.drawAuroraDrift({
    context: freeze1,
    width: 1920,
    height: 1080,
    time: 1.0,
    smoothedLevel: 0.4,
    audioBands: { bass: 0.4, mids: 0.4, highs: 0.4 },
    settings: { colorPalette: "cyanViolet", motionSpeed: "custom", driftSpeed: 0 }
  });
  const freeze2 = makeAuroraCtx();
  window.ParalineAuroraDrift.drawAuroraDrift({
    context: freeze2,
    width: 1920,
    height: 1080,
    time: 10.0,
    smoothedLevel: 0.4,
    audioBands: { bass: 0.4, mids: 0.4, highs: 0.4 },
    settings: { colorPalette: "cyanViolet", motionSpeed: "custom", driftSpeed: 0 }
  });
  assert.strictEqual(
    parseHue(freeze2.fills[0].stops[1].color),
    parseHue(freeze1.fills[0].stops[1].color)
  );
  assert.strictEqual(
    parseHue(freeze2.fills[2].stops[1].color),
    parseHue(freeze1.fills[2].stops[1].color)
  );

  // 5. audioReactivity multiplier supports presets and custom frequency influences
  assert.strictEqual(window.ParalineAuroraDrift.getAuroraDriftAudioMultiplier({ audioReactivity: "subtle" }), 1.8);
  assert.strictEqual(window.ParalineAuroraDrift.getAuroraDriftAudioMultiplier({ audioReactivity: "responsive" }), 5.5);
  assert.ok(
    window.ParalineAuroraDrift.getAuroraDriftAudioMultiplier({
      audioReactivity: "custom",
      bassInfluence: 2.0,
      midInfluence: 2.0,
      highShimmer: 2.0
    }) > window.ParalineAuroraDrift.getAuroraDriftAudioMultiplier({
      audioReactivity: "custom",
      bassInfluence: 0.2,
      midInfluence: 0.2,
      highShimmer: 0.2
    })
  );
});
