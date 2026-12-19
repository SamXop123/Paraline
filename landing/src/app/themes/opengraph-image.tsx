import { ChipGridPanel, OG_CONTENT_TYPE, OG_SIZE, renderOgImage } from "@/lib/og";
import { WINTER_THEMES } from "@/lib/themeCatalog";

export const alt = "Paraline theme gallery: 20 audio-reactive edge visualizer themes for Windows";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export default function ThemesOpengraphImage() {
  return renderOgImage({
    eyebrow: "THEME GALLERY",
    title: "20 edge visualizer themes",
    subtitle: "13 classic presets and 7 Winter Update themes. Preview each one live before you download.",
    badges: ["13 classic", "7 new in v3.0", "Windows 10 & 11"],
    panel: (
      <ChipGridPanel
        heading="7 NEW IN V3.0.0"
        chips={[
          ...WINTER_THEMES.map((theme) => ({ label: theme.name, accent: true })),
          { label: "+ 13 classics" },
        ]}
      />
    ),
  });
}
