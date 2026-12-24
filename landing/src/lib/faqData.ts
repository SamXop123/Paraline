/**
 * Single source of truth for the /faq page. The visible accordion and the
 * FAQPage JSON-LD (rendered in app/faq/layout.tsx) are both generated from
 * this array, so structured data can never drift from the visible Q&A.
 */
export interface FaqItem {
  question: string;
  answer: string;
}

export const FAQS: FaqItem[] = [
  {
    question: "What is Paraline?",
    answer:
      "Paraline is a free, open-source audio visualizer for Windows that draws audio-reactive light along the edges of your screen. It reacts in real time to whatever your PC is playing, ships with 20 themes, and since v3.0.0 can also show synced Desktop Lyrics behind your open apps.",
  },
  {
    question: "Who is Paraline for?",
    answer:
      "Paraline is for Windows users who want an ambient, music-reactive desktop without a full-screen animated wallpaper or a visualizer stuck inside a player window. It suits focus sessions, coding, gaming and listening at night. It runs as a transparent overlay on the screen edges, so your windows stay fully usable.",
  },
  {
    question: "Does it work on Windows 10 and 11?",
    answer:
      "Yes. Paraline supports 64-bit Windows 10 and Windows 11. It is Windows-only, and there are no macOS or Linux builds.",
  },
  {
    question: "Is Paraline free and open source?",
    answer:
      "Yes. Paraline is free to download and use, and its source code is available on GitHub under the GNU General Public License v3.0 (GPL-3.0).",
  },
  {
    question: "Does Paraline slow down games or my PC?",
    answer:
      "Paraline is built to run quietly in the background, but it is an Electron app that animates a transparent canvas, so it does use some CPU and GPU. We have not published benchmarks. The cost depends on the theme and frame rate: Ambient Wave, Side Bars and Snow Particles are rated Very Low impact, Dot Particles, Side Braids and Aurora Drift are rated Medium, and the rest are rated Low. Settings include performance modes and a frame-rate limit: Default (coordinated throttling at roughly 36 to 60 FPS), Battery Saver (locked at 30 FPS) or Unlocked (your monitor's native refresh rate). The overlay is click-through, so your mouse input still reaches the game or app underneath. If you are GPU-bound in a demanding game, pause it from the tray or with Ctrl+Alt+P.",
  },
  {
    question: "How is Paraline different from Wallpaper Engine, Rainmeter or TranslucentTB?",
    answer:
      "They solve different problems. Wallpaper Engine replaces your wallpaper with animated or interactive scenes, so it is the better choice if you want a full-screen animated background. Rainmeter is a skin-based framework where audio visualizers are community skins you install and configure yourself. TranslucentTB changes how the Windows taskbar looks and has no audio visualizer. Paraline is a single dedicated app: it keeps your own wallpaper, draws only along the screen edges, ships 20 ready-made audio-reactive themes, and adds synced Desktop Lyrics that sit behind your open windows.",
  },
  {
    question: "How do I change themes?",
    answer:
      "Once Paraline is running, you can find its icon in the Windows system tray (bottom-right). Right-click the icon to see a list of available themes and switch between them instantly. Ctrl+Alt+T cycles themes by default.",
  },
  {
    question: "Can I customize the visualizer settings?",
    answer:
      "Absolutely. Through the system tray menu, you can access the Settings panel to adjust sensitivity, line thickness, opacity, and other theme-specific parameters. Each theme remembers its own settings.",
  },
  {
    question: "Does Paraline record my audio?",
    answer:
      "No. Paraline reads the output level of your system audio through WASAPI loopback only to animate the visuals. No audio is recorded, stored, or transmitted anywhere. When Desktop Lyrics is on, Paraline sends the track title, artist, album and duration (never audio) to the public LRCLIB lyrics database to look up synced lyrics.",
  },
  {
    question: "How does Desktop Lyrics work?",
    answer:
      "Introduced in v3.0.0, Desktop Lyrics detects music from Spotify or the active Windows media session and displays time-synced lyrics directly on your desktop behind open app windows, while your screen-edge visualizer stays on top. Toggle it anytime with Ctrl+Alt+L, or customize its five styles, sync offset (plus or minus 3000 ms), and pause auto-hide delay in the Lyrics settings.",
  },
  {
    question: "How do Desktop Lyrics stay behind windows?",
    answer:
      "The lyrics render in their own transparent, click-through window that is not set to always-on-top, and Paraline's native Windows helper keeps that window at the bottom of the window stack. Your wallpaper and desktop show the lyrics, and any app, browser or game window you open covers them. The edge visualizer is a separate overlay that stays on top by default.",
  },
  {
    question: "Does Paraline work across multiple monitors?",
    answer:
      "Yes. Multi-Monitor Mode can draw on all displays, span one panoramic visualizer across adjacent monitors with seam suppression (Panoramic Span), mirror the layout for matching setups (Desk Symmetry), split different themes per display, or target only the displays you pick. Desktop Lyrics can show on your primary display or on all connected displays.",
  },
  {
    question: "What is Dual Theme Layering?",
    answer:
      "Dual Theme Layering lets you run a second visualizer theme on top of your primary theme at the same time. The secondary layer has its own opacity (10% to 100%) and its own audio processing, so you can blend two themes into a custom look.",
  },
  {
    question: "Does Paraline need an internet connection?",
    answer:
      "Only to download the installer and, if you use Desktop Lyrics, to look up lyrics for the current track. The edge visualizer itself works fully offline and does not need the internet after installation.",
  },
  {
    question: "How do I update to the latest version?",
    answer:
      "You can download the latest installer from this website. Running the new installer will automatically update your existing Paraline installation while keeping your settings intact.",
  },
];
