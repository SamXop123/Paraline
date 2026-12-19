import { JsonLd } from "@/components/JsonLd";
import { buildPageGraph, buildPageMetadata } from "@/lib/seo";

const PATH = "/lyrics";
const TITLE = "Spotify Desktop Lyrics Behind Your Windows Apps";
const DESCRIPTION =
  "Paraline Desktop Lyrics shows synced Spotify and Windows media lyrics on your desktop, behind open apps. 5 styles, adjustable sync offset, Ctrl+Alt+L toggle.";

export const metadata = buildPageMetadata({
  path: PATH,
  title: TITLE,
  description: DESCRIPTION,
  ownSocialImage: true,
  keywords: [
    "Spotify desktop lyrics",
    "desktop lyrics Windows 11",
    "desktop lyrics Windows 10",
    "transparent lyrics widget",
    "live lyrics wallpaper",
    "synced lyrics behind windows",
    "Paraline Desktop Lyrics",
  ],
});

export default function LyricsLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <JsonLd
        data={buildPageGraph({
          path: PATH,
          name: "Paraline Desktop Lyrics",
          description: DESCRIPTION,
          breadcrumbName: "Desktop Lyrics",
        })}
      />
      {children}
    </>
  );
}
