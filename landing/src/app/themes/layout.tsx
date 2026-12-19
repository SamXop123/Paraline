import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Theme Gallery",
  description: "Explore all 20 studio-grade edge visualizer themes for Paraline v3.0 — including Polaris, Frostbite, Event Horizon, Liquid Chrome, Bioluminescence, Patronus Mist, and Bloodlines.",
  alternates: {
    canonical: "/themes",
  },
};

export default function ThemesLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
