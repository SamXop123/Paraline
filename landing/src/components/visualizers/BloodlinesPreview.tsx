"use client";

import { createBloodlines } from "@/lib/desktopThemes/bloodlines";
import type { DesktopThemeConfig } from "@/lib/desktopThemes/runner";
import { DesktopThemeCanvas, type PreviewProps } from "./DesktopThemeCanvas";

type BloodlinesApi = ReturnType<typeof createBloodlines>;

/**
 * Bloodlines: the real themes/bloodlines.js (carved bronze channels with
 * forking tributaries around rounded corners, velvet-crimson liquid with ruby
 * tails, molten-gold crest filaments, corner pools, astrolabe dials and
 * antique-gold sparks). The whole perimeter is shown.
 */
const config: DesktopThemeConfig<BloodlinesApi> = {
  create: createBloodlines,
  draw: (api, frame) => api.drawBloodlines(frame),
  settings: (mode) => ({
    colorStyle: "bloodline",
    edgeMode: "perimeter",
    density: mode === "card" ? "high" : "medium",
    motionStyle: "balanced",
    sensitivity: mode === "card" ? "high" : "medium",
    glowStrength: mode === "card" ? "strong" : "medium"
  }),
  card: { zoom: 1.2, visible: 1 }
};

export function BloodlinesPreview(props: PreviewProps) {
  return <DesktopThemeCanvas config={config} {...props} />;
}
