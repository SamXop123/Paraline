import { JsonLd } from "@/components/JsonLd";
import { buildPageGraph, buildPageMetadata } from "@/lib/seo";

const PATH = "/requirements";
const TITLE = "Windows 10 & 11 System Requirements";
const DESCRIPTION =
  "Paraline runs on 64-bit Windows 10 and 11 with a dual-core CPU, 4 GB RAM, about 500 MB of storage and any WASAPI audio device. Windows only, and no internet needed after install.";

export const metadata = buildPageMetadata({
  path: PATH,
  title: TITLE,
  description: DESCRIPTION,
  keywords: [
    "Paraline system requirements",
    "Windows 10 audio visualizer requirements",
    "Windows 11 audio visualizer",
    "Wallpaper Engine alternative",
    "WASAPI compatible audio visualizer",
  ],
});

export default function RequirementsLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <JsonLd
        data={buildPageGraph({
          path: PATH,
          name: "Paraline system requirements",
          description: DESCRIPTION,
          breadcrumbName: "System Requirements",
        })}
      />
      {children}
    </>
  );
}
