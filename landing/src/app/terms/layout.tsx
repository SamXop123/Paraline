import { JsonLd } from "@/components/JsonLd";
import { buildPageGraph, buildPageMetadata } from "@/lib/seo";

const PATH = "/terms";
const TITLE = "Terms & Conditions";
const DESCRIPTION =
  "Read the Paraline Terms & Conditions: open-source GNU GPL v3.0 license terms and usage disclaimers for the Windows audio visualizer.";

export const metadata = buildPageMetadata({
  path: PATH,
  title: TITLE,
  description: DESCRIPTION,
});

export default function TermsLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <JsonLd
        data={buildPageGraph({
          path: PATH,
          name: "Paraline Terms & Conditions",
          description: DESCRIPTION,
          breadcrumbName: "Terms & Conditions",
        })}
      />
      {children}
    </>
  );
}
