"use client";

import { createBioluminescence } from "@/lib/desktopThemes/bioluminescence";
import type { DesktopThemeConfig } from "@/lib/desktopThemes/runner";
import { DesktopThemeCanvas, type PreviewProps } from "./DesktopThemeCanvas";

type BioluminescenceApi = ReturnType<typeof createBioluminescence>;

/**
 * Bioluminescence: the real themes/bioluminescence.js (an abyssal wash, living
 * light bells that contract then bloom as bass surges sweep out, damped
 * harmonic tendrils fading to nothing, and plankton motes with treble
 * sparkle waves). Cards show the bottom of a taller virtual screen, with a
 * higher veil density so a narrow card still holds three or four bells.
 */
const config: DesktopThemeConfig<BioluminescenceApi> = {
  create: createBioluminescence,
  draw: (api, frame) => api.drawBioluminescence(frame),
  settings: (mode) => ({
    colorStyle: "abyssal",
    edgeMode: "bottom",
    density: mode === "card" ? "high" : "medium",
    motionStyle: "balanced",
    sensitivity: mode === "card" ? "high" : "medium",
    glowStrength: mode === "card" ? "strong" : "medium"
  }),
  card: { zoom: 1, visible: 0.45 }
};

export function BioluminescencePreview(props: PreviewProps) {
  return <DesktopThemeCanvas config={config} {...props} />;
}
