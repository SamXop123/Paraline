"use client";

import { createPolaris } from "@/lib/desktopThemes/polaris";
import type { DesktopThemeConfig } from "@/lib/desktopThemes/runner";
import { DesktopThemeCanvas, type PreviewProps } from "./DesktopThemeCanvas";

type PolarisApi = ReturnType<typeof createPolaris>;

/**
 * Polaris: the real themes/polaris.js (value-noise glacial mist banks across
 * the crown and down the sides, rendered into a low-resolution atmosphere
 * buffer that diffuses like frozen air, plus frost motes and treble shimmer).
 * The whole frame is shown.
 */
const config: DesktopThemeConfig<PolarisApi> = {
  create: createPolaris,
  draw: (api, frame) => api.drawPolaris(frame),
  settings: (mode) => ({
    colorStyle: "polar",
    intensity: mode === "card" ? "high" : "medium",
    density: mode === "card" ? "high" : "medium",
    motionStyle: "balanced",
    frostParticles: "medium"
  }),
  card: { zoom: 1.5, visible: 1 }
};

export function PolarisPreview(props: PreviewProps) {
  return <DesktopThemeCanvas config={config} {...props} />;
}
