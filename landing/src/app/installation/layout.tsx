import { JsonLd } from "@/components/JsonLd";
import { absoluteUrl, buildPageGraph, buildPageMetadata } from "@/lib/seo";

const PATH = "/installation";
const TITLE = "Install Paraline on Windows 10 & 11";
const DESCRIPTION =
  "Install Paraline in four steps: download the installer, run setup, launch the app and pick a theme from the tray. Free for 64-bit Windows 10 and 11.";

export const metadata = buildPageMetadata({
  path: PATH,
  title: TITLE,
  description: DESCRIPTION,
  keywords: [
    "install Paraline",
    "Paraline download Windows",
    "Windows audio visualizer installer",
    "how to install desktop audio visualizer",
  ],
});

// Keep in sync with the four visible steps in installation/page.tsx.
const INSTALL_STEPS = [
  {
    title: "Download Installer",
    description: "Get the latest Paraline release for Windows 10 and 11.",
  },
  {
    title: "Run Setup",
    description: "Launch the downloaded .exe file and follow the standard Windows installation wizard.",
  },
  {
    title: "Start Paraline",
    description: "Open Paraline from your Start Menu or Desktop shortcut.",
  },
  {
    title: "Configure & Personalize",
    description:
      "Find the Paraline icon in your system tray (bottom-right). Right-click to change themes and adjust settings.",
  },
];

const howTo = {
  "@type": "HowTo",
  "@id": `${absoluteUrl(PATH)}#howto`,
  name: "How to install Paraline on Windows 10 or 11",
  description:
    "Download the Paraline installer, run setup, start the app and choose a theme from the Windows system tray.",
  step: INSTALL_STEPS.map((step, index) => ({
    "@type": "HowToStep",
    position: index + 1,
    name: step.title,
    text: step.description,
  })),
};

export default function InstallationLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <JsonLd
        data={buildPageGraph({
          path: PATH,
          name: "Install Paraline",
          description: DESCRIPTION,
          breadcrumbName: "Installation",
          mainEntityId: howTo["@id"],
          extra: [howTo],
        })}
      />
      {children}
    </>
  );
}
