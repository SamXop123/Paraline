/* global window, document */
// Renders one of the real desktop themes (themes/*.js) into the same 640x360
// card the other README previews use, driven by a synthetic music feed.
// Loaded by harness.html inside a hidden Electron window (see capture.js).
(() => {
  // Card geometry, identical to the hand-made previews in /previews.
  const CARD = { w: 640, h: 360, r: 32 };
  const SCREEN = { x: 34, y: 34, w: 572, h: 292, r: 26 };
  const SS = 2;                          // supersampling; build.mjs downsizes 2x
  const PX_W = SCREEN.w * SS;            // pixels of the card's "display"
  const PX_H = SCREEN.h * SS;
  const SIM_DT = 1 / 60;

  // ---- Synthetic music (port of landing/src/lib/desktopThemes/syntheticAudio.ts) ----
  function createSyntheticAudio(seed) {
    let rng = seed >>> 0;
    const random = () => {
      rng = (Math.imul(rng, 1664525) + 1013904223) >>> 0;
      return rng / 4294967296;
    };
    const clamp01 = (v) => Math.max(0, Math.min(1, v));
    let t = 0;
    let kick = 0;
    let hat = 0;
    let nextKick = 0.35;
    let hatAt = [];
    let level = 0.18;
    const bands = { bass: 0.15, mids: 0.17, highs: 0.09 };
    return {
      step(dt) {
        t += dt;
        if (t >= nextKick) {
          const gap = 0.6 + 0.3 * random();
          kick = 0.78 + 0.22 * random();
          hatAt = [t + gap * 0.5];
          if (random() < 0.35) hatAt.push(t + gap * 0.75);
          nextKick = t + gap;
        }
        kick *= Math.exp(-15 * dt);
        hat *= Math.exp(-34 * dt);
        for (let i = hatAt.length - 1; i >= 0; i--) {
          if (t >= hatAt[i]) {
            hat = 0.7 + 0.3 * random();
            hatAt.splice(i, 1);
          }
        }
        const tune = 0.5 + 0.5 * Math.sin(t * 1.3) * Math.sin(t * 0.37 + 1);
        const swell = 0.5 + 0.5 * Math.sin(t * 0.21 + 2) * Math.sin(t * 0.53);
        const jitter = () => 0.01 * (random() - 0.5);
        const loud = 1.15;
        const targetLevel = clamp01(loud * (0.12 + 0.06 * kick + 0.03 * tune + 0.025 * swell + jitter()) * 3) + 0.003;
        const targetBass = clamp01(loud * (0.08 + 0.2 * kick + 0.012 * swell + jitter()) * 3);
        const targetMids = clamp01(loud * (0.08 + 0.07 * tune + 0.025 * swell + jitter()) * 3);
        const targetHighs = clamp01(loud * (0.05 + 0.09 * hat + jitter()) * 3);
        const k = 1 - Math.exp(-13.4 * dt);
        level += (targetLevel - level) * k;
        bands.bass += (targetBass - bands.bass) * k;
        bands.mids += (targetMids - bands.mids) * k;
        bands.highs += (targetHighs - bands.highs) * k;
        return { smoothedLevel: level, audioBands: bands };
      }
    };
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  let state = null;

  function init(id, config) {
    const api = window[config.global];
    if (!api || typeof api[config.draw] !== "function") {
      throw new Error(`Theme ${id}: window.${config.global}.${config.draw} not found`);
    }
    const out = document.getElementById("out");
    out.width = CARD.w * SS;
    out.height = CARD.h * SS;
    const screen = document.createElement("canvas");
    screen.width = PX_W;
    screen.height = PX_H;

    // Same model as the landing-site cards (landing/src/lib/desktopThemes/runner.ts):
    // the theme lays itself out on a virtual screen `layoutWidth` px wide; for
    // single-edge themes only the bottom `visible` fraction of its height is in
    // frame. The virtual screen is drawn straight at the card's pixel density.
    const layoutWidth = config.view.layoutWidth;
    const visible = config.view.visible || 1;
    const shownHeight = layoutWidth * SCREEN.h / SCREEN.w;
    const layout = { width: layoutWidth, height: shownHeight / visible };
    const scale = PX_W / layoutWidth;
    const transform = [scale, 0, 0, scale, 0, -(layout.height - shownHeight) * scale];

    state = {
      draw: (frame) => api[config.draw](frame),
      audio: createSyntheticAudio(12345),
      out,
      outCtx: out.getContext("2d"),
      screen,
      screenCtx: screen.getContext("2d"),
      layout,
      transform,
      time: 0,
      settings: {
        suppressedEdges: { left: false, right: false, top: false, bottom: false },
        isMirrored: false,
        panoramic: null,
        ...config.settings
      }
    };
    return { layout };
  }

  // Advances the theme by one 60 Hz step, drawing into the virtual screen.
  function step() {
    const s = state;
    s.time += SIM_DT;
    const music = s.audio.step(SIM_DT);
    s.screenCtx.setTransform(1, 0, 0, 1, 0, 0);
    s.screenCtx.globalAlpha = 1;
    s.screenCtx.globalCompositeOperation = "source-over";
    s.screenCtx.clearRect(0, 0, PX_W, PX_H);
    s.screenCtx.setTransform(...s.transform);
    s.draw({
      context: s.screenCtx,
      width: s.layout.width,
      height: s.layout.height,
      time: s.time,
      smoothedLevel: music.smoothedLevel,
      audioBands: music.audioBands,
      settings: s.settings,
      performanceMode: "quality"
    });
  }

  function warmup(seconds) {
    const steps = Math.round(seconds / SIM_DT);
    for (let i = 0; i < steps; i++) step();
  }

  // Composes the card around the current virtual-screen frame.
  function compose() {
    const s = state;
    const ctx = s.outCtx;
    ctx.setTransform(SS, 0, 0, SS, 0, 0);
    ctx.clearRect(0, 0, CARD.w, CARD.h);

    // Card background (same as the other previews).
    const bg = ctx.createLinearGradient(0, 0, 0, CARD.h);
    bg.addColorStop(0, "#08090d");
    bg.addColorStop(1, "#0c0e14");
    roundRect(ctx, 0, 0, CARD.w, CARD.h, CARD.r);
    ctx.fillStyle = bg;
    ctx.fill();

    // The "display": a dark, slightly lit wallpaper under the transparent overlay.
    ctx.save();
    roundRect(ctx, SCREEN.x, SCREEN.y, SCREEN.w, SCREEN.h, SCREEN.r);
    ctx.clip();
    const wall = ctx.createRadialGradient(
      SCREEN.x + SCREEN.w * 0.5, SCREEN.y + SCREEN.h * 0.32, 0,
      SCREEN.x + SCREEN.w * 0.5, SCREEN.y + SCREEN.h * 0.32, SCREEN.w * 0.7
    );
    wall.addColorStop(0, "#131d31");
    wall.addColorStop(0.55, "#090f1b");
    wall.addColorStop(1, "#04070d");
    ctx.fillStyle = wall;
    ctx.fillRect(SCREEN.x, SCREEN.y, SCREEN.w, SCREEN.h);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(s.screen, SCREEN.x, SCREEN.y, SCREEN.w, SCREEN.h);
    ctx.restore();

    // Bezel hairline.
    roundRect(ctx, SCREEN.x - 0.5, SCREEN.y - 0.5, SCREEN.w + 1, SCREEN.h + 1, SCREEN.r + 0.5);
    ctx.strokeStyle = "rgba(255,255,255,0.07)";
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  // Advances `steps` simulation steps and returns the composed card as RGBA bytes (base64).
  function frame(steps) {
    for (let i = 0; i < steps; i++) step();
    compose();
    return state.out.toDataURL("image/png");
  }

  window.previewHarness = { init, warmup, frame };
})();
