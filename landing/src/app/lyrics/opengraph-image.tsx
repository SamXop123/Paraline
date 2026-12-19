import { LyricsPanel, OG_CONTENT_TYPE, OG_SIZE, renderOgImage } from "@/lib/og";

export const alt = "Paraline Desktop Lyrics: synced Spotify and Windows media lyrics behind your open apps";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export default function LyricsOpengraphImage() {
  return renderOgImage({
    eyebrow: "NEW IN V3.0.0  ·  DESKTOP LYRICS",
    title: "Live lyrics on your desktop",
    subtitle: "Synced Spotify and Windows media lyrics render behind your open apps. Toggle with Ctrl+Alt+L.",
    badges: ["5 styles", "Behind windows", "±3000 ms offset"],
    panel: (
      <LyricsPanel
        footer="NOW PLAYING · SPOTIFY"
        lines={[
          { text: "Neon lights softly trace", tone: "dim" },
          { text: "the edge of the night", tone: "active" },
          { text: "Drifting slowly behind the glass", tone: "dim" },
        ]}
      />
    ),
  });
}
