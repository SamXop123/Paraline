import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Desktop Lyrics",
  description:
    "Paraline v3.0 Desktop Lyrics automatically syncs live song lyrics from Spotify and Windows media players behind your app windows with five typography styles and audio-reactive glow.",
  alternates: {
    canonical: "/lyrics",
  },
};

export default function LyricsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
