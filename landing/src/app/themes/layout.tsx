import { JsonLd } from "@/components/JsonLd";
import { THEME_CATALOG, THEME_COUNT } from "@/lib/themeCatalog";
import { absoluteUrl, buildPageGraph, buildPageMetadata } from "@/lib/seo";

const PATH = "/themes";
const TITLE = "20 Edge Audio Visualizer Themes for Windows";
const DESCRIPTION =
  "Preview all 20 Paraline edge visualizer themes: 13 classics plus 7 v3.0 Winter Update themes. Compare performance impact and best use for each.";

export const metadata = buildPageMetadata({
  path: PATH,
  title: TITLE,
  description: DESCRIPTION,
  ownSocialImage: true,
  keywords: [
    "Windows audio visualizer themes",
    "screen edge music visualizer",
    "desktop audio visualizer themes",
    "Polaris Frostbite Event Horizon themes",
    "audio reactive desktop themes",
    "Paraline themes",
  ],
});

const themeList = {
  "@type": "ItemList",
  "@id": `${absoluteUrl(PATH)}#themes`,
  name: "Paraline edge visualizer themes",
  numberOfItems: THEME_COUNT,
  itemListOrder: "https://schema.org/ItemListUnordered",
  itemListElement: THEME_CATALOG.map((theme, index) => ({
    "@type": "ListItem",
    position: index + 1,
    name: theme.name,
    description: theme.description,
  })),
};

export default function ThemesLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <JsonLd
        data={buildPageGraph({
          path: PATH,
          name: TITLE,
          description: DESCRIPTION,
          breadcrumbName: "Themes",
          pageType: "CollectionPage",
          mainEntityId: themeList["@id"],
          extra: [themeList],
        })}
      />
      {children}
    </>
  );
}
