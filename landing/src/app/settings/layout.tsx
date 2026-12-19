import { JsonLd } from "@/components/JsonLd";
import { buildPageGraph, buildPageMetadata } from "@/lib/seo";

const PATH = "/settings";
const TITLE = "Settings: Dual Themes, Multi-Monitor & Automation";
const DESCRIPTION =
  "Tour Paraline's Windows settings: Dual Theme Layering, multi-monitor Panoramic Span and Desk Symmetry, Focus Mode, Theme Automation and Desktop Lyrics.";

export const metadata = buildPageMetadata({
  path: PATH,
  title: TITLE,
  description: DESCRIPTION,
  keywords: [
    "dual monitor music visualizer",
    "panoramic audio visualizer Windows",
    "Windows audio visualizer settings",
    "WASAPI loopback visualizer",
    "dual theme layering",
    "Paraline settings",
  ],
});

export default function SettingsLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <JsonLd
        data={buildPageGraph({
          path: PATH,
          name: "Paraline client settings",
          description: DESCRIPTION,
          breadcrumbName: "Settings",
        })}
      />
      {children}
    </>
  );
}
