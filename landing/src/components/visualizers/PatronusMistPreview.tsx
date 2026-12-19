"use client";

import { createPatronusMist } from "@/lib/desktopThemes/patronusMist";
import type { DesktopThemeConfig } from "@/lib/desktopThemes/runner";
import { DesktopThemeCanvas, type PreviewProps } from "./DesktopThemeCanvas";

type PatronusMistApi = ReturnType<typeof createPatronusMist>;

/**
 * Patronus Mist: the real themes/patronusMist.js (pure vapor and stardust: a
 * feathered wash, drifting silver-core mist puffs, pearlescent ribbons with
 * whisper-soft wisps, and stardust that ignites in shield blooms). Cards show
 * the bottom of a taller virtual screen, so the edge fills the card.
 */
const config: DesktopThemeConfig<PatronusMistApi> = {
  create: createPatronusMist,
  draw: (api, frame) => api.drawPatronusMist(frame),
  settings: (mode) => ({
    colorStyle: "silver",
    edgeMode: "bottom",
    density: mode === "card" ? "high" : "medium",
    motionStyle: "balanced",
    sensitivity: mode === "card" ? "high" : "medium",
    glowStrength: mode === "card" ? "strong" : "medium"
  }),
  card: { zoom: 1, visible: 0.45 }
};

export function PatronusMistPreview(props: PreviewProps) {
  return <DesktopThemeCanvas config={config} {...props} />;
}
