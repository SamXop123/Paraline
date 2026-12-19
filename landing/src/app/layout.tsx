import { BackToTop } from "@/components/BackToTop";
import type { Metadata, Viewport } from "next";
import { Geist, JetBrains_Mono } from "next/font/google";
import { Sidebar } from "@/components/Sidebar";
import { Footer } from "@/components/Footer";
import { MainWrapper } from "@/components/MainWrapper";
import { GlobalThemeOverlay } from "@/components/GlobalThemeOverlay";
import { Analytics } from "@vercel/analytics/react";
import Script from "next/script";
import { JsonLd } from "@/components/JsonLd";
import { GITHUB_URL } from "@/lib/paraline-api";
import {
  APP_VERSION,
  ID_ORGANIZATION,
  ID_SOFTWARE,
  ID_WEBSITE,
  LICENSE_URL,
  OG_IMAGE_SIZE,
  RELEASES_URL,
  SITE_DESCRIPTION,
  SITE_NAME,
  SITE_TAGLINE,
  SITE_URL,
  SOFTWARE_DESCRIPTION,
  SOFTWARE_FEATURES,
  SOFTWARE_REQUIREMENTS,
} from "@/lib/seo";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains-mono",
  subsets: ["latin"],
});

export const viewport: Viewport = {
  themeColor: "#060913",
  colorScheme: "dark",
  width: "device-width",
  initialScale: 1,
};

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  applicationName: SITE_NAME,
  title: {
    default: `${SITE_NAME} — ${SITE_TAGLINE}`,
    template: `%s — ${SITE_NAME}`,
  },
  description: SITE_DESCRIPTION,
  keywords: [
    "Windows audio visualizer",
    "desktop audio visualizer",
    "screen edge music visualizer",
    "audio reactive desktop overlay",
    "WASAPI loopback visualizer",
    "Spotify desktop lyrics",
    "desktop lyrics Windows 10",
    "desktop lyrics Windows 11",
    "Wallpaper Engine alternative",
    "Rainmeter audio visualizer alternative",
    "multi-monitor music visualizer",
    "open source audio visualizer",
    "Paraline",
  ],
  authors: [{ name: "SamXop123", url: "https://github.com/SamXop123" }],
  creator: "SamXop123",
  publisher: SITE_NAME,
  category: "multimedia",
  alternates: {
    canonical: "/",
  },
  robots: {
    index: true,
    follow: true,
    "max-image-preview": "large",
    "max-snippet": -1,
    "max-video-preview": -1,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
      "max-video-preview": -1,
    },
  },
  openGraph: {
    type: "website",
    siteName: SITE_NAME,
    locale: "en_US",
    url: SITE_URL,
    title: `${SITE_NAME} — ${SITE_TAGLINE}`,
    description: SITE_DESCRIPTION,
  },
  twitter: {
    card: "summary_large_image",
    title: `${SITE_NAME} — ${SITE_TAGLINE}`,
    description: SITE_DESCRIPTION,
  },
  verification: {
    google: "google2b4b3deddceb3809",
  },
};

const jsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebSite",
      "@id": ID_WEBSITE,
      name: SITE_NAME,
      alternateName: ["Paraline App", "Paraline Audio Visualizer"],
      url: `${SITE_URL}/`,
      description: SITE_DESCRIPTION,
      inLanguage: "en",
      publisher: { "@id": ID_ORGANIZATION },
    },
    {
      "@type": "Organization",
      "@id": ID_ORGANIZATION,
      name: SITE_NAME,
      url: `${SITE_URL}/`,
      logo: {
        "@type": "ImageObject",
        url: `${SITE_URL}/icons/icon-512.png`,
        width: 512,
        height: 512,
      },
      sameAs: [GITHUB_URL],
    },
    {
      "@type": "SoftwareApplication",
      "@id": ID_SOFTWARE,
      name: SITE_NAME,
      alternateName: "Paraline Audio Visualizer",
      description: SOFTWARE_DESCRIPTION,
      url: `${SITE_URL}/`,
      applicationCategory: "MultimediaApplication",
      applicationSubCategory: "Audio Visualizer",
      operatingSystem: "Windows 10, Windows 11",
      softwareVersion: APP_VERSION,
      softwareRequirements: SOFTWARE_REQUIREMENTS,
      memoryRequirements: "4 GB RAM minimum, 8 GB recommended",
      storageRequirements: "About 500 MB free space",
      downloadUrl: RELEASES_URL,
      installUrl: `${SITE_URL}/installation`,
      releaseNotes: `${GITHUB_URL}/releases`,
      license: LICENSE_URL,
      isAccessibleForFree: true,
      inLanguage: "en",
      image: `${SITE_URL}/icons/icon-512.png`,
      screenshot: {
        "@type": "ImageObject",
        url: `${SITE_URL}/opengraph-image`,
        caption: "Paraline edge visualizer themes and Desktop Lyrics on a dark Windows desktop",
        width: OG_IMAGE_SIZE.width,
        height: OG_IMAGE_SIZE.height,
      },
      featureList: SOFTWARE_FEATURES,
      author: { "@type": "Person", name: "SamXop123", url: "https://github.com/SamXop123" },
      publisher: { "@id": ID_ORGANIZATION },
      sameAs: [GITHUB_URL],
      offers: {
        "@type": "Offer",
        price: "0",
        priceCurrency: "USD",
        availability: "https://schema.org/InStock",
        url: RELEASES_URL,
      },
    },
  ],
};
const gaId = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${geistSans.variable} ${jetbrainsMono.variable} h-full antialiased`}
    >
      <body suppressHydrationWarning className="min-h-full flex bg-background text-foreground">
        <JsonLd data={jsonLd} />
        <div className="pointer-events-none fixed inset-0 z-[-2] bg-fixed-radial" />
        <div className="pointer-events-none fixed inset-0 z-[-1] bg-noise" />
        <a href="#main-content" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:p-4 focus:bg-background focus:text-foreground">
          Skip to main content
        </a>
        
        <Sidebar />
        
        <MainWrapper>
          {children}
          <Footer />
        </MainWrapper>

        <BackToTop />

        <GlobalThemeOverlay />

        {gaId && (
          <>
            <Script
              src={`https://www.googletagmanager.com/gtag/js?id=${gaId}`}
              strategy="afterInteractive"
            />
            <Script id="google-analytics" strategy="afterInteractive">
              {`
                window.dataLayer = window.dataLayer || [];
                function gtag(){dataLayer.push(arguments);}
                gtag('js', new Date());
                gtag('config', '${gaId}');
              `}
            </Script>
          </>
        )}
        <Analytics />
      </body>
    </html>
  );
}
