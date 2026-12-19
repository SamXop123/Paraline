import { JsonLd } from "@/components/JsonLd";
import { FAQS } from "@/lib/faqData";
import { absoluteUrl, buildPageGraph, buildPageMetadata } from "@/lib/seo";

const PATH = "/faq";
const TITLE = "FAQ: Performance, Privacy, Lyrics & Multi-Monitor";
const DESCRIPTION =
  "Answers on game performance, Wallpaper Engine and Rainmeter comparisons, Desktop Lyrics behind windows, privacy and multi-monitor support in Paraline.";

export const metadata = buildPageMetadata({
  path: PATH,
  title: TITLE,
  description: DESCRIPTION,
  keywords: [
    "Paraline FAQ",
    "Wallpaper Engine alternative",
    "Rainmeter audio visualizer alternative",
    "does audio visualizer slow games",
    "desktop lyrics behind windows",
    "multi monitor audio visualizer Windows",
  ],
});

// Built from the same FAQS array that renders the visible accordion on the page.
const faqPage = {
  "@type": "FAQPage",
  "@id": `${absoluteUrl(PATH)}#faq`,
  mainEntity: FAQS.map((faq) => ({
    "@type": "Question",
    name: faq.question,
    acceptedAnswer: {
      "@type": "Answer",
      text: faq.answer,
    },
  })),
};

export default function FAQLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <JsonLd
        data={buildPageGraph({
          path: PATH,
          name: "Paraline FAQ",
          description: DESCRIPTION,
          breadcrumbName: "FAQ",
          mainEntityId: faqPage["@id"],
          extra: [faqPage],
        })}
      />
      {children}
    </>
  );
}
