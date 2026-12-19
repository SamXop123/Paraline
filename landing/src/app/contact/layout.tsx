import { JsonLd } from "@/components/JsonLd";
import { buildPageGraph, buildPageMetadata } from "@/lib/seo";

const PATH = "/contact";
const TITLE = "Contact & Support";
const DESCRIPTION =
  "Contact the Paraline team for support, bug reports, feature requests or general questions. Reach us through the contact form, Discord, or GitHub Issues.";

export const metadata = buildPageMetadata({
  path: PATH,
  title: TITLE,
  description: DESCRIPTION,
  keywords: ["Paraline support", "Paraline contact", "Paraline bug report", "Paraline GitHub issues"],
});

export default function ContactLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <JsonLd
        data={buildPageGraph({
          path: PATH,
          name: "Contact Paraline",
          description: DESCRIPTION,
          breadcrumbName: "Contact",
        })}
      />
      {children}
    </>
  );
}
