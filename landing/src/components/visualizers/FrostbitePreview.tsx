"use client";

import { createFrostbite } from "@/lib/desktopThemes/frostbite";
import type { DesktopThemeConfig } from "@/lib/desktopThemes/runner";
import { DesktopThemeCanvas, type PreviewProps } from "./DesktopThemeCanvas";

type FrostbiteApi = ReturnType<typeof createFrostbite>;

// The frost starts (and idles) already 70% grown, so a card is never an empty
// frame while it waits for sound; music then freezes it further in and every
// kick flares it, exactly as in the app.
const IDLE_GROWTH = 0.7;
const ACTIVE_GROWTH = 0.74;

/**
 * Frostbite: the real themes/frostbite.js (ice-fern fronds nucleating in the
 * corners and cold spots, hexagonal side branches and barbs, a hoar fringe,
 * a cached crystal bitmap, light pulses and treble glints). The whole frame
 * is shown.
 */
const config: DesktopThemeConfig<FrostbiteApi> = {
  create: createFrostbite,
  draw: (api, frame) => api.drawFrostbite(frame),
  settings: () => ({
    colorStyle: "glacier",
    density: "medium",
    expansion: "bold",
    reach: "medium",
    glowStrength: "medium",
    sensitivity: "high"
  }),
  card: { zoom: 1.4, visible: 1 },
  onActive: (api, active) => api.setGrowthFloor(active ? ACTIVE_GROWTH : IDLE_GROWTH)
};

export function FrostbitePreview(props: PreviewProps) {
  return <DesktopThemeCanvas config={config} {...props} />;
}
