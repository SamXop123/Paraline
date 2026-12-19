import type { Metadata } from "next";
import { GITHUB_URL } from "@/lib/paraline-api";

/**
 * Central SEO / GEO constants and helpers shared by the root layout, route
 * layouts, sitemap, manifest and Open Graph images. Keep every product fact
 * here truthful to what the Paraline desktop app actually ships.
 */
export const SITE_URL = "https://paraline.vercel.app";
export const SITE_NAME = "Paraline";
export const APP_VERSION = "3.0.0";
export const RELEASES_URL = `${GITHUB_URL}/releases/latest`;
export const LICENSE_URL = "https://opensource.org/licenses/MIT";

export const SITE_TAGLINE = "Windows Audio Visualizer & Desktop Lyrics";
export const SITE_DESCRIPTION =
  "Free, open-source Windows 10 & 11 audio visualizer: 20 edge themes, synced Spotify Desktop Lyrics behind your apps, multi-monitor support. No audio recorded.";

export const SOFTWARE_DESCRIPTION =
  "Paraline is a free, open-source, audio-reactive edge visualizer for Windows 10 and 11. It paints motion along your screen edges from system audio captured with WASAPI loopback, offers 20 themes, shows synced Spotify and Windows media lyrics behind open app windows, and supports multi-monitor setups. No audio is recorded, stored or transmitted.";

export const ID_WEBSITE = `${SITE_URL}/#website`;
export const ID_SOFTWARE = `${SITE_URL}/#software`;
export const ID_ORGANIZATION = `${SITE_URL}/#organization`;

export const OG_IMAGE_SIZE = { width: 1200, height: 630 } as const;
const DEFAULT_SOCIAL_ALT =
  "Paraline: audio-reactive edge visualizer for Windows with 20 themes and Desktop Lyrics behind your apps";

export const SOFTWARE_FEATURES = [
  "Audio-reactive visualizer drawn along your Windows screen edges",
  "20 edge visualizer themes, including 7 new v3.0.0 Winter Update themes",
  "Desktop Lyrics that sit behind open app windows with synced Spotify and Windows media lyrics",
  "5 lyrics typography styles with a plus or minus 3000 ms sync offset and Ctrl+Alt+L hotkey",
  "Dual Theme Layering with independent secondary opacity",
  "Multi-monitor support with Panoramic Span and Desk Symmetry",
  "Theme Automation that switches between a day theme and a night theme on a schedule",
  "Focus Mode that dims the visualizer while you are actively using your PC",
  "WASAPI loopback capture of system audio with no audio recorded, stored or transmitted",
  "Transparent click-through overlay controlled from the system tray",
  "Free and open source under the MIT license",
];

export const SOFTWARE_REQUIREMENTS =
  "Windows 10 or Windows 11 (64-bit); any WASAPI-compatible audio output device; minimum dual-core Intel i3 or AMD Ryzen 3 CPU, 4 GB RAM and about 500 MB of free storage";

type JsonObject = Record<string, unknown>;

export interface Crumb {
  name: string;
  path: string;
}

export function absoluteUrl(path: string): string {
  return path === "/" ? `${SITE_URL}/` : `${SITE_URL}${path}`;
}

/**
 * Builds route metadata with a unique title, description, canonical URL and
 * matching Open Graph / Twitter cards. The title is passed through the root
 * `title.template` ("%s — Paraline"). Social images come from the
 * `opengraph-image` / `twitter-image` file conventions.
 */
export function buildPageMetadata(input: {
  path: string;
  title: string;
  description: string;
  keywords?: string[];
  socialTitle?: string;
  /** Set when the route segment has its own opengraph-image / twitter-image file. */
  ownSocialImage?: boolean;
}): Metadata {
  const socialTitle = input.socialTitle ?? `${input.title} — ${SITE_NAME}`;
  // A route-level `openGraph` replaces the root one, so routes without their own
  // image file point back to the site-wide share card explicitly.
  const defaultImages = input.ownSocialImage
    ? {}
    : {
        openGraph: [{ url: "/opengraph-image", ...OG_IMAGE_SIZE, alt: DEFAULT_SOCIAL_ALT }],
        twitter: [{ url: "/twitter-image", ...OG_IMAGE_SIZE, alt: DEFAULT_SOCIAL_ALT }],
      };
  return {
    title: input.title,
    description: input.description,
    keywords: input.keywords,
    alternates: { canonical: input.path },
    openGraph: {
      type: "website",
      siteName: SITE_NAME,
      locale: "en_US",
      url: absoluteUrl(input.path),
      title: socialTitle,
      description: input.description,
      ...(defaultImages.openGraph ? { images: defaultImages.openGraph } : {}),
    },
    twitter: {
      card: "summary_large_image",
      title: socialTitle,
      description: input.description,
      ...(defaultImages.twitter ? { images: defaultImages.twitter } : {}),
    },
  };
}

export function breadcrumbJsonLd(path: string, crumbs: Crumb[]): JsonObject {
  const items: Crumb[] = [{ name: "Home", path: "/" }, ...crumbs];
  return {
    "@type": "BreadcrumbList",
    "@id": `${absoluteUrl(path)}#breadcrumb`,
    itemListElement: items.map((crumb, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: crumb.name,
      item: absoluteUrl(crumb.path),
    })),
  };
}

/**
 * JSON-LD graph for a subpage: a WebPage (or CollectionPage / FAQPage / etc.)
 * linked to the site-wide WebSite and SoftwareApplication entities, plus its
 * BreadcrumbList and any extra nodes (HowTo, ItemList, ...).
 */
export function buildPageGraph(input: {
  path: string;
  name: string;
  description: string;
  breadcrumbName: string;
  pageType?: string;
  mainEntityId?: string;
  extra?: JsonObject[];
}): JsonObject {
  const url = absoluteUrl(input.path);
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": input.pageType ?? "WebPage",
        "@id": `${url}#webpage`,
        url,
        name: input.name,
        description: input.description,
        inLanguage: "en",
        isPartOf: { "@id": ID_WEBSITE },
        about: { "@id": ID_SOFTWARE },
        breadcrumb: { "@id": `${url}#breadcrumb` },
        ...(input.mainEntityId ? { mainEntity: { "@id": input.mainEntityId } } : {}),
      },
      breadcrumbJsonLd(input.path, [{ name: input.breadcrumbName, path: input.path }]),
      ...(input.extra ?? []),
    ],
  };
}
