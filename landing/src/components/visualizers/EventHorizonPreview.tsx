"use client";

import { createEventHorizon } from "@/lib/desktopThemes/eventHorizon";
import type { DesktopThemeConfig } from "@/lib/desktopThemes/runner";
import { DesktopThemeCanvas, type PreviewProps } from "./DesktopThemeCanvas";

type EventHorizonApi = ReturnType<typeof createEventHorizon>;

/**
 * Event Horizon: the real themes/eventHorizon.js (Gargantua palette, a
 * whisper-soft dusk veil under the hole, threadlike lensing filaments in wide
 * soft halos with Doppler asymmetry, a photon ring that flares on kicks,
 * gravitational shockwaves, orbital motes and glints). Cards show the bottom
 * of a taller virtual screen, so the edge fills the card.
 */
const config: DesktopThemeConfig<EventHorizonApi> = {
  create: createEventHorizon,
  draw: (api, frame) => api.drawEventHorizon(frame),
  settings: (mode) => ({
    colorStyle: "gargantua",
    edgeMode: "bottom",
    horizonScale: mode === "card" ? "grand" : "medium",
    sensitivity: mode === "card" ? "high" : "medium",
    motionStyle: "balanced",
    glowStrength: mode === "card" ? "strong" : "medium"
  }),
  card: { zoom: 1, visible: 0.45 }
};

export function EventHorizonPreview(props: PreviewProps) {
  return <DesktopThemeCanvas config={config} {...props} />;
}
