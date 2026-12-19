"use client";

import { setupOptimizedCanvas } from "@/lib/useCanvasOptimizer";
import { createSyntheticAudio, type SyntheticAudioFrame } from "./syntheticAudio";

/** What every desktop theme's draw function receives (see themes/*.js). */
export interface DesktopThemeFrame {
  context: CanvasRenderingContext2D;
  width: number;
  height: number;
  time: number;
  smoothedLevel: number;
  audioBands: SyntheticAudioFrame["audioBands"];
  settings: Record<string, unknown>;
  performanceMode: "quality" | "balanced" | "performance";
}

/**
 * How a card shows the theme. The themes lay themselves out in screen pixels
 * (extents are fractions of the screen, strokes are fractions of a 1080p
 * screen), so a card renders a virtual screen `zoom` times larger than itself
 * and scales it down. For single-edge themes `visible` crops the virtual
 * screen to its bottom part, so the edge fills the card the way it does when
 * you look at the bottom of a real display. The overlay (transparent) always
 * uses the real viewport, 1:1.
 */
export interface DesktopThemeView {
  zoom: number;
  visible: number;
}

export interface DesktopThemeConfig<Api> {
  create: () => Api;
  draw: (api: Api, frame: DesktopThemeFrame) => void;
  /** Settings the app would have (merged over the multi-monitor defaults). */
  settings: (mode: "card" | "overlay") => Record<string, unknown>;
  card: DesktopThemeView;
  /** Called once after creation and whenever hover state changes. */
  onActive?: (api: Api, active: boolean, mode: "card" | "overlay") => void;
}

export interface DesktopThemeRunOptions<Api> {
  canvas: HTMLCanvasElement;
  config: DesktopThemeConfig<Api>;
  transparent: boolean;
  isActive: () => boolean;
}

// The themes are made to sit over a desktop wallpaper, so a card shows them on
// a dark, slightly lit backdrop rather than flat black.
function createBackdrop(ctx: CanvasRenderingContext2D, width: number, height: number): CanvasGradient {
  const gradient = ctx.createRadialGradient(width * 0.5, height * 0.3, 0, width * 0.5, height * 0.3, Math.max(width, height) * 0.85);
  gradient.addColorStop(0, "#18263f");
  gradient.addColorStop(0.55, "#0b1322");
  gradient.addColorStop(1, "#05080f");
  return gradient;
}
const REDUCED_MOTION_SCALE = 0.2;

function watchReducedMotion(): { get: () => boolean; dispose: () => void } {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return { get: () => false, dispose: () => {} };
  }
  const query = window.matchMedia("(prefers-reduced-motion: reduce)");
  let reduced = query.matches;
  const onChange = (event: MediaQueryListEvent) => {
    reduced = event.matches;
  };
  query.addEventListener("change", onChange);
  return { get: () => reduced, dispose: () => query.removeEventListener("change", onChange) };
}

/**
 * Runs a real desktop theme (a generated copy of themes/*.js) on a canvas
 * with a synthetic audio feed. Returns a cleanup function.
 */
export function runDesktopTheme<Api>({ canvas, config, transparent, isActive }: DesktopThemeRunOptions<Api>): () => void {
  const mode = transparent ? "overlay" : "card";
  const api = config.create();
  const audio = createSyntheticAudio();
  const reduced = watchReducedMotion();

  const settings: Record<string, unknown> = {
    suppressedEdges: { left: false, right: false, top: false, bottom: false },
    isMirrored: false,
    panoramic: null,
    ...config.settings(mode)
  };
  const frame: DesktopThemeFrame = {
    context: null as unknown as CanvasRenderingContext2D,
    width: 0,
    height: 0,
    time: 0,
    smoothedLevel: 0,
    audioBands: { bass: 0, mids: 0, highs: 0 },
    settings,
    performanceMode: transparent ? "quality" : "balanced"
  };

  let themeTime = 0;
  let backdrop: CanvasGradient | null = null;
  let backdropWidth = 0;
  let backdropHeight = 0;
  let wasActive = isActive();
  config.onActive?.(api, wasActive, mode);

  const stop = setupOptimizedCanvas({
    canvas,
    active: isActive,
    idleFps: 30,
    onRender: (ctx, width, height, deltaTime) => {
      const active = isActive();
      if (active !== wasActive) {
        wasActive = active;
        config.onActive?.(api, active, mode);
      }
      const calm = reduced.get();
      const dt = deltaTime * (calm ? REDUCED_MOTION_SCALE : 1);
      themeTime += dt;
      const music = audio.step(dt, active && !calm);

      ctx.clearRect(0, 0, width, height);
      if (!transparent) {
        if (!backdrop || backdropWidth !== width || backdropHeight !== height) {
          backdrop = createBackdrop(ctx, width, height);
          backdropWidth = width;
          backdropHeight = height;
        }
        ctx.fillStyle = backdrop;
        ctx.fillRect(0, 0, width, height);
      }

      const zoom = transparent ? 1 : config.card.zoom;
      const visible = transparent ? 1 : config.card.visible;
      const virtualWidth = width * zoom;
      const virtualHeight = (height * zoom) / visible;
      ctx.save();
      ctx.scale(1 / zoom, 1 / zoom);
      ctx.translate(0, -(virtualHeight - height * zoom));
      frame.context = ctx;
      frame.width = virtualWidth;
      frame.height = virtualHeight;
      frame.time = themeTime;
      frame.smoothedLevel = music.smoothedLevel;
      frame.audioBands.bass = music.audioBands.bass;
      frame.audioBands.mids = music.audioBands.mids;
      frame.audioBands.highs = music.audioBands.highs;
      config.draw(api, frame);
      ctx.restore();
    }
  });

  return () => {
    stop();
    reduced.dispose();
  };
}
