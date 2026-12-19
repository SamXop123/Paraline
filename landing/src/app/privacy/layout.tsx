import { JsonLd } from "@/components/JsonLd";
import { buildPageGraph, buildPageMetadata } from "@/lib/seo";

const PATH = "/privacy";
const TITLE = "Privacy Policy";
const DESCRIPTION =
  "Read the Paraline Privacy Policy: local-first audio processing, locally stored settings, and the limited anonymous website analytics we use.";

export const metadata = buildPageMetadata({
  path: PATH,
  title: TITLE,
  description: DESCRIPTION,
});

export default function PrivacyLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <JsonLd
        data={buildPageGraph({
          path: PATH,
          name: "Paraline Privacy Policy",
          description: DESCRIPTION,
          breadcrumbName: "Privacy Policy",
        })}
      />
      {children}
    </>
  );
}
