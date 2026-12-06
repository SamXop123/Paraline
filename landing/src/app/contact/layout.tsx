import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Contact & Support",
  description: "Get in touch with the Paraline team for support, bug reports, feature suggestions, or general inquiries.",
  alternates: {
    canonical: "/contact",
  },
};

export default function ContactLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
