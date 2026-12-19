"use client";

import { createLiquidChrome } from "@/lib/desktopThemes/liquidChrome";
import type { DesktopThemeConfig } from "@/lib/desktopThemes/runner";
import { DesktopThemeCanvas, type PreviewProps } from "./DesktopThemeCanvas";

type LiquidChromeApi = ReturnType<typeof createLiquidChrome>;

/**
 * Liquid Chrome: the real themes/liquidChrome.js (a spline meniscus from four
 * harmonic waves and beat-launched swells, a dark mirror body, a smoothly
 * gliding iridescent sheen and a specular rim that gleams on the crests).
 * The body is set to Medium so the mirror depth reads in a small card; Soft is
 * the app's default. Cards show the bottom of a taller virtual screen.
 */
const config: DesktopThemeConfig<LiquidChromeApi> = {
  create: createLiquidChrome,
  draw: (api, frame) => api.drawLiquidChrome(frame),
  settings: (mode) => ({
    colorStyle: "iridescent",
    edgeMode: "bottom",
    borderThickness: mode === "card" ? "thick" : "medium",
    motionStyle: "balanced",
    sensitivity: mode === "card" ? "high" : "medium",
    glowStrength: mode === "card" ? "strong" : "medium",
    bodyOpacity: "medium"
  }),
  card: { zoom: 1, visible: 0.45 }
};

export function LiquidChromePreview(props: PreviewProps) {
  return <DesktopThemeCanvas config={config} {...props} />;
}
