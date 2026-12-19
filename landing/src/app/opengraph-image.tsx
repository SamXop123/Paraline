import { ChipGridPanel, OG_CONTENT_TYPE, OG_SIZE, renderOgImage } from "@/lib/og";
import { WINTER_THEMES } from "@/lib/themeCatalog";

export const alt =
  "Paraline: audio-reactive edge visualizer for Windows with 20 themes and Desktop Lyrics behind your apps";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export default function OpengraphImage() {
  return renderOgImage({
    eyebrow: "WINDOWS 10 & 11  ·  FREE & OPEN SOURCE",
    title: "Audio-reactive edge visualizer",
    subtitle: "Your screen edges move with your music. Synced Desktop Lyrics sit quietly behind your open apps.",
    badges: ["20 themes", "Desktop Lyrics", "Multi-monitor"],
    panel: (
      <ChipGridPanel
        heading="V3.0.0 WINTER UPDATE"
        chips={[
          ...WINTER_THEMES.map((theme) => ({ label: theme.name, accent: true })),
          { label: "+ 13 classics" },
        ]}
      />
    ),
  });
}
