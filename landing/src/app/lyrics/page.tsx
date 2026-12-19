"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";

import {
  ChevronLeft,
  Music2,
  Layers,
  Sliders,
  Keyboard,
  Monitor,
  Clock,
  Sparkles,
  Play,
  Pause,
} from "lucide-react";
import { DownloadButton } from "@/components/DownloadButton";

type LyricsStyleId =
  | "kineticPop"
  | "posterPunch"
  | "depth3d"
  | "frostedEditorial"
  | "beatGlow";

type LyricsPosition = "center" | "bottom" | "top" | "topLeft" | "bottomLeft";

type AccentPresetId = "cyan" | "warmGold" | "white" | "purple";

interface DemoLine {
  text: string;
  durationMs: number;
  highlightWord?: number;
}

const STYLE_OPTIONS: Array<{
  id: LyricsStyleId;
  name: string;
  tag: string;
  description: string;
}> = [
  {
    id: "kineticPop",
    name: "Kinetic Reels Pop",
    tag: "Word-by-Word",
    description: "Dynamic word-by-word lift with bright halo highlights and context framing.",
  },
  {
    id: "posterPunch",
    name: "Poster Emphasis",
    tag: "Instagram Reels",
    description: "Oversized typographic poster stacking with punchy focal words that scale to every hit.",
  },
  {
    id: "depth3d",
    name: "3D Depth Stack",
    tag: "Perspective",
    description: "Five-line Z-space perspective drum that tilts previous and upcoming lines away into depth.",
  },
  {
    id: "frostedEditorial",
    name: "Frosted Editorial",
    tag: "Card + Progress",
    description: "Clean editorial card with smooth word transitions and a real-time line sweep bar.",
  },
  {
    id: "beatGlow",
    name: "Beat Glow Line",
    tag: "Minimal Bloom",
    description: "Architectural typography paired with chromatic edge bloom driven directly by kick transients.",
  },
];

const ACCENTS: Record<
  AccentPresetId,
  { label: string; hex: string; rgb: string }
> = {
  cyan: { label: "Electric Cyan", hex: "#22d3ee", rgb: "34, 211, 238" },
  warmGold: { label: "Warm Gold", hex: "#fbbf24", rgb: "251, 191, 36" },
  white: { label: "Pure White", hex: "#ffffff", rgb: "255, 255, 255" },
  purple: { label: "Theme Match", hex: "#a78bfa", rgb: "167, 139, 250" },
};

const POSITIONS: Array<{ id: LyricsPosition; label: string }> = [
  { id: "center", label: "Center" },
  { id: "bottom", label: "Bottom" },
  { id: "top", label: "Top" },
  { id: "topLeft", label: "Top Left" },
  { id: "bottomLeft", label: "Bottom Left" },
];

const DEMO_LINES: DemoLine[] = [
  { text: "Neon lights softly trace the edge", durationMs: 3200, highlightWord: 1 },
  { text: "But nothing ever slows the beat", durationMs: 3200, highlightWord: 4 },
  { text: "Drifting slowly behind the glass", durationMs: 3200, highlightWord: 2 },
  { text: "Every bass drop wakes the room", durationMs: 3200, highlightWord: 2 },
];

const FEATURE_CARDS = [
  {
    icon: Layers,
    title: "Lives Behind Open Apps",
    description:
      "Desktop Lyrics anchors directly above your wallpaper, below active windows, browsers, and games. While your screen-edge visualizer remains crisp on top.",
    accent: "text-cyan-400 border-cyan-500/20 bg-cyan-500/10",
  },
  {
    icon: Music2,
    title: "Zero-Setup Media Sync",
    description:
      "Reads live track metadata and playback position from Spotify and active Windows media sessions, automatically fetching and syncing LRC timestamps.",
    accent: "text-purple-400 border-purple-500/20 bg-purple-500/10",
  },
  {
    icon: Sparkles,
    title: "Audio-Reactive Typographic Aura",
    description:
      "Pre-feathered ambient aura and subtle GPU transform scaling pulse cleanly with bass hits, without any heavy blur readback passes.",
    accent: "text-blue-400 border-blue-500/20 bg-blue-500/10",
  },
  {
    icon: Sliders,
    title: "Precision Offset & Look",
    description:
      "Dial in scale (65%–180%), opacity, accent color, track info badge visibility, and ±3000ms live sync offset inside the dedicated Lyrics settings tab.",
    accent: "text-emerald-400 border-emerald-500/20 bg-emerald-500/10",
  },
  {
    icon: Clock,
    title: "Auto-Hide When Paused",
    description:
      "Automatically fades lyrics out cleanly after 5s, 12s, 30s, or 60s when playback pauses so your wallpaper stays clean.",
    accent: "text-amber-400 border-amber-500/20 bg-amber-500/10",
  },
  {
    icon: Keyboard,
    title: "Global Hotkey & Multi-Display",
    description:
      "Toggle Desktop Lyrics instantaneously anywhere with Ctrl+Alt+L (customizable) and mirror across primary or all connected monitors.",
    accent: "text-pink-400 border-pink-500/20 bg-pink-500/10",
  },
];

export default function LyricsPage() {
  const [selectedStyle, setSelectedStyle] = useState<LyricsStyleId>("posterPunch");
  const [selectedPosition, setSelectedPosition] = useState<LyricsPosition>("center");
  const [accentId, setAccentId] = useState<AccentPresetId>("cyan");
  const [showTrackPill, setShowTrackPill] = useState(true);
  const [isPlaying, setIsPlaying] = useState(true);
  const [lineIdx, setLineIdx] = useState(0);
  const [progress, setProgress] = useState(0);

  const accent = ACCENTS[accentId];

  useEffect(() => {
    if (!isPlaying) return;
    let rafId = 0;
    let lastTime = performance.now();
    let elapsed = 0;

    const tick = (now: number) => {
      const dt = Math.min(100, now - lastTime);
      lastTime = now;
      elapsed += dt;
      const duration = DEMO_LINES[lineIdx].durationMs;
      if (elapsed >= duration) {
        elapsed = 0;
        setLineIdx((prev) => (prev + 1) % DEMO_LINES.length);
        setProgress(0);
      } else {
        setProgress(elapsed / duration);
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, lineIdx]);

  const currentLine = DEMO_LINES[lineIdx];
  const prevLine = DEMO_LINES[(lineIdx - 1 + DEMO_LINES.length) % DEMO_LINES.length];
  const prev2Line = DEMO_LINES[(lineIdx - 2 + DEMO_LINES.length) % DEMO_LINES.length];
  const nextLine = DEMO_LINES[(lineIdx + 1) % DEMO_LINES.length];
  const next2Line = DEMO_LINES[(lineIdx + 2) % DEMO_LINES.length];

  const words = useMemo(() => currentLine.text.split(" "), [currentLine.text]);
  const activeWordIdx = Math.min(
    words.length - 1,
    Math.floor(progress * words.length)
  );

  const positionClass = useMemo(() => {
    switch (selectedPosition) {
      case "top":
        return "items-start justify-center pt-10 text-center";
      case "bottom":
        return "items-end justify-center pb-12 text-center";
      case "topLeft":
        return "items-start justify-start pt-10 pl-8 text-left";
      case "bottomLeft":
        return "items-end justify-start pb-12 pl-8 text-left";
      default:
        return "items-center justify-center text-center";
    }
  }, [selectedPosition]);

  const isLeftAligned = selectedPosition === "topLeft" || selectedPosition === "bottomLeft";
  const flexAlign = isLeftAligned ? "items-start" : "items-center";
  const flexJustify = isLeftAligned ? "justify-start" : "justify-center";
  const beatPulse = isPlaying ? 1 + 0.035 * Math.pow(Math.max(0, Math.sin(progress * Math.PI * 4)), 4) : 1;

  return (
    <main className="min-h-screen pt-32 pb-24 px-6 lg:px-12 bg-[#060913] relative overflow-hidden z-0">
      {/* Ambient glows */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-cyan-900/20 via-[#060913] to-[#060913] -z-10" />
      <div className="absolute top-[-10%] right-[-5%] w-[820px] h-[600px] bg-purple-600/12 blur-[130px] rounded-full pointer-events-none mix-blend-screen -z-10" />
      <div className="absolute bottom-[-10%] left-[-10%] w-[650px] h-[650px] bg-cyan-600/12 blur-[130px] rounded-full pointer-events-none mix-blend-screen -z-10" />

      <div className="relative z-10 w-full max-w-6xl mx-auto">
        <Link
          href="/"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white/[0.03] border border-white/10 text-xs font-bold tracking-[0.2em] text-muted hover:text-white hover:bg-white/[0.06] hover:border-white/20 uppercase transition-all duration-300 mb-14 shadow-[inset_0_1px_1px_rgba(255,255,255,0.05)]"
        >
          <ChevronLeft className="w-4 h-4" />
          Back to Home
        </Link>

        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: 24, filter: "blur(8px)" }}
          animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
          transition={{ duration: 0.8, ease: "easeOut" }}
          className="mb-14"
        >
          <div className="inline-flex items-center gap-2.5 px-3.5 py-1.5 rounded-full bg-cyan-500/10 border border-cyan-400/25 mb-6">
            <span className="w-2 h-2 rounded-full bg-cyan-400 animate-pulse" />
            <span className="text-[10px] font-extrabold uppercase tracking-[0.22em] text-cyan-300">
              New in v3.0.0 — The Winter Update
            </span>
          </div>
          <h1 className="text-4xl sm:text-6xl font-black text-transparent bg-clip-text bg-gradient-to-b from-white via-white to-white/60 tracking-tighter mb-5">
            Desktop Lyrics
          </h1>
          <p className="text-lg sm:text-xl font-light text-white/65 max-w-3xl leading-relaxed">
            Live Spotify and media-player lyrics rendered directly onto your Windows desktop, sitting cleanly{" "}
            <span className="text-white font-normal">behind open apps</span> while Paraline&apos;s edge visualizer continues floating above everything.
          </p>
        </motion.div>

        {/* Interactive Desktop Stage Showcase */}
        <motion.section
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, delay: 0.1 }}
          className="mb-20 rounded-[32px] border border-white/10 bg-[#0a0d16]/85 backdrop-blur-2xl p-6 sm:p-8 shadow-[0_30px_80px_-20px_rgba(0,0,0,0.85)]"
        >
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-6">
            <div>
              <p className="text-[10px] font-extrabold uppercase tracking-[0.22em] text-cyan-400 mb-1">
                Interactive Overlay Simulation
              </p>
              <h2 className="text-2xl font-bold text-white tracking-tight">
                Try the 5 Built-In Typography Styles
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => setShowTrackPill((prev) => !prev)}
                aria-pressed={showTrackPill}
                className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold transition-all border ${
                  showTrackPill
                    ? "bg-cyan-500/15 border-cyan-400/35 text-cyan-200"
                    : "bg-white/[0.04] border-white/10 text-white/60 hover:text-white"
                }`}
              >
                <Music2 className="w-3.5 h-3.5" />
                Track Pill
              </button>

              <button
                type="button"
                onClick={() => setIsPlaying((prev) => !prev)}
                aria-label={isPlaying ? "Pause lyrics demo" : "Play lyrics demo"}
                className="inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold bg-white/[0.06] border border-white/15 text-white hover:bg-white/10 transition-all"
              >
                {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                {isPlaying ? "Pause" : "Play"}
              </button>
            </div>
          </div>

          {/* Simulated Desktop Wallpaper + Edge Visualizer + Lyrics Layer + App Window */}
          <div className="relative h-[380px] sm:h-[430px] w-full rounded-[24px] overflow-hidden border border-white/10 bg-[#040711] shadow-[inset_0_2px_40px_rgba(0,0,0,0.85)]">
            {/* Ambient wallpaper background */}
            <div
              className="absolute inset-0 transition-opacity duration-500"
              style={{
                background:
                  "radial-gradient(circle at 22% 28%, rgba(30, 58, 138, 0.35), transparent 55%), radial-gradient(circle at 78% 72%, rgba(88, 28, 135, 0.25), transparent 55%), linear-gradient(145deg, #060a16 0%, #03050c 100%)",
              }}
            />

            {/* Subtle Aura glow behind active lyrics */}
            <div
              className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[380px] h-[160px] rounded-full transition-all duration-300"
              style={{
                background: `radial-gradient(ellipse at center, rgba(${accent.rgb}, 0.26) 0%, rgba(${accent.rgb}, 0.08) 45%, transparent 75%)`,
                transform: `translate(-50%, -50%) scale(${beatPulse.toFixed(3)})`,
              }}
            />

            {/* Desktop Lyrics Layer (sits at z-10, BELOW mock app window) */}
            <div className={`relative z-10 flex h-full w-full p-6 sm:p-10 transition-all duration-300 ${positionClass}`}>
              <div
                className={`flex flex-col gap-3 max-w-2xl transition-transform duration-150 ${flexAlign}`}
                style={{
                  transform: `scale(${beatPulse.toFixed(3)})`,
                }}
              >
                {showTrackPill && (
                  <div
                    className="inline-flex items-center gap-2 rounded-full px-3.5 py-1 text-[11px] font-medium bg-[#0a0e18]/75 border text-white/90 shadow-lg"
                    style={{ borderColor: `rgba(${accent.rgb}, 0.32)` }}
                  >
                    <span className="inline-flex items-end gap-0.5 h-2.5">
                      <span
                        className="w-0.5 rounded-full animate-pulse"
                        style={{ height: "100%", backgroundColor: accent.hex }}
                      />
                      <span
                        className="w-0.5 rounded-full animate-pulse"
                        style={{ height: "65%", backgroundColor: accent.hex, animationDelay: "150ms" }}
                      />
                      <span
                        className="w-0.5 rounded-full animate-pulse"
                        style={{ height: "85%", backgroundColor: accent.hex, animationDelay: "300ms" }}
                      />
                    </span>
                    <span className="font-semibold text-white">Midnight Horizon</span>
                    <span className="text-white/40">•</span>
                    <span className="text-white/70">Spotify Sync</span>
                  </div>
                )}

                {/* Style-specific Typography Stage */}
                {selectedStyle === "kineticPop" && (
                  <div className={`flex flex-col gap-2 ${flexAlign}`}>
                    <p className="text-sm sm:text-base font-semibold text-white/35">{prevLine.text}</p>
                    <div
                      className={`text-2xl sm:text-4xl font-extrabold tracking-tight flex flex-wrap gap-x-2.5 gap-y-1 ${flexJustify}`}
                      style={{
                        textShadow: `0 4px 18px rgba(0,0,0,0.6), 0 0 22px rgba(${accent.rgb}, 0.45)`,
                      }}
                    >
                      {words.map((word, idx) => {
                        const state =
                          idx < activeWordIdx
                            ? "is-past"
                            : idx === activeWordIdx
                            ? "is-current"
                            : "is-future";
                        return (
                          <span
                            key={`${lineIdx}-${idx}`}
                            className="inline-block transition-all duration-200"
                            style={{
                              color: state === "is-future" ? "rgba(241,245,249,0.45)" : "#ffffff",
                              transform:
                                state === "is-current"
                                  ? "translateY(-4px) scale(1.08)"
                                  : state === "is-future"
                                  ? "translateY(2px) scale(0.96)"
                                  : "translateY(0) scale(1)",
                              textShadow:
                                state === "is-current"
                                  ? `0 5px 18px rgba(0,0,0,0.55), 0 0 24px rgba(${accent.rgb}, 0.8)`
                                  : undefined,
                            }}
                          >
                            {word}
                          </span>
                        );
                      })}
                    </div>
                    <p className="text-sm sm:text-base font-semibold text-white/30">{nextLine.text}</p>
                  </div>
                )}

                {selectedStyle === "posterPunch" && (
                  <div className={`flex flex-col ${flexAlign} uppercase tracking-tighter leading-[0.92]`}>
                    {words.slice(0, currentLine.highlightWord ?? 1).length > 0 && (
                      <div className="text-lg sm:text-2xl font-extrabold text-white/90 flex gap-2">
                        {words.slice(0, currentLine.highlightWord ?? 1).map((w, idx) => (
                          <span
                            key={idx}
                            className="transition-all duration-200"
                            style={{
                              opacity: idx <= activeWordIdx ? 1 : 0.25,
                              transform: idx <= activeWordIdx ? "translateY(0)" : "translateY(6px)",
                            }}
                          >
                            {w}
                          </span>
                        ))}
                      </div>
                    )}
                    <div
                      className="text-4xl sm:text-6xl font-black text-white my-1 transition-all duration-200"
                      style={{
                        textShadow: `0 6px 20px rgba(0,0,0,0.65), 0 0 26px rgba(${accent.rgb}, 0.45)`,
                        color: activeWordIdx >= (currentLine.highlightWord ?? 1) ? "#ffffff" : accent.hex,
                      }}
                    >
                      {words[currentLine.highlightWord ?? 1] ?? words[0]}
                    </div>
                    <div className="text-xl sm:text-3xl font-extrabold text-white/90 flex gap-2">
                      {words.slice((currentLine.highlightWord ?? 1) + 1).map((w, idx) => {
                        const globalIdx = (currentLine.highlightWord ?? 1) + 1 + idx;
                        return (
                          <span
                            key={idx}
                            className="transition-all duration-200"
                            style={{
                              opacity: globalIdx <= activeWordIdx ? 1 : 0.22,
                              transform: globalIdx <= activeWordIdx ? "translateY(0)" : "translateY(6px)",
                            }}
                          >
                            {w}
                          </span>
                        );
                      })}
                    </div>
                  </div>
                )}

                {selectedStyle === "depth3d" && (
                  <div className={`flex flex-col gap-1.5 ${flexAlign}`} style={{ perspective: "900px" }}>
                    <p
                      className="text-xs sm:text-sm font-medium text-white/20"
                      style={{ transform: "rotateX(24deg) scale(0.84)" }}
                    >
                      {prev2Line.text}
                    </p>
                    <p
                      className="text-base sm:text-lg font-semibold text-white/45"
                      style={{ transform: "rotateX(12deg) scale(0.92)" }}
                    >
                      {prevLine.text}
                    </p>
                    <p
                      className="text-2xl sm:text-4xl font-bold text-white"
                      style={{
                        textShadow: `0 8px 24px rgba(0,0,0,0.6), 0 0 22px rgba(${accent.rgb}, 0.55)`,
                      }}
                    >
                      {currentLine.text}
                    </p>
                    <p
                      className="text-base sm:text-lg font-semibold text-white/40"
                      style={{ transform: "rotateX(-12deg) scale(0.92)" }}
                    >
                      {nextLine.text}
                    </p>
                    <p
                      className="text-xs sm:text-sm font-medium text-white/15"
                      style={{ transform: "rotateX(-24deg) scale(0.84)" }}
                    >
                      {next2Line.text}
                    </p>
                  </div>
                )}

                {selectedStyle === "frostedEditorial" && (
                  <div
                    className={`flex flex-col gap-2 px-6 py-5 rounded-2xl border shadow-2xl ${flexAlign}`}
                    style={{
                      background: "linear-gradient(145deg, rgba(13,18,30,0.82), rgba(18,24,38,0.68))",
                      borderColor: `rgba(${accent.rgb}, 0.34)`,
                    }}
                  >
                    <p className="text-xs sm:text-sm text-slate-300/50">{prevLine.text}</p>
                    <div className={`text-xl sm:text-3xl font-bold text-white flex flex-wrap gap-x-2 ${flexJustify}`}>
                      {words.map((word, idx) => (
                        <span
                          key={idx}
                          className="transition-colors duration-200"
                          style={{
                            color: idx <= activeWordIdx ? "#ffffff" : "rgba(255,255,255,0.42)",
                            textShadow:
                              idx === activeWordIdx ? `0 0 16px rgba(${accent.rgb}, 0.72)` : undefined,
                          }}
                        >
                          {word}
                        </span>
                      ))}
                    </div>
                    <p className="text-xs sm:text-sm text-slate-300/45">{nextLine.text}</p>
                    <div className="w-full h-1 rounded-full bg-white/15 overflow-hidden mt-1">
                      <div
                        className="h-full rounded-full origin-left transition-transform duration-75"
                        style={{
                          background: `linear-gradient(90deg, ${accent.hex}, #ffffff)`,
                          transform: `scaleX(${progress.toFixed(3)})`,
                        }}
                      />
                    </div>
                  </div>
                )}

                {selectedStyle === "beatGlow" && (
                  <div className={`flex flex-col gap-2.5 ${flexAlign}`}>
                    <p
                      className="text-2xl sm:text-4xl font-bold text-white tracking-tight"
                      style={{
                        textShadow: `0 4px 18px rgba(0,0,0,0.6), -2px 0 14px rgba(${accent.rgb}, 0.5), 0 0 26px rgba(${accent.rgb}, 0.55)`,
                      }}
                    >
                      {currentLine.text}
                    </p>
                    <p className="text-sm sm:text-base font-medium text-white/35">{nextLine.text}</p>
                  </div>
                )}
              </div>
            </div>

            {/* Always-on-top Screen-Edge Visualizer Rim (z-30, ABOVE windows) */}
            <div
              className="pointer-events-none absolute inset-x-0 bottom-0 h-1.5 z-30 opacity-90 transition-all duration-150"
              style={{
                background: `linear-gradient(90deg, transparent, ${accent.hex}, #a855f7, ${accent.hex}, transparent)`,
                boxShadow: `0 0 18px rgba(${accent.rgb}, 0.75)`,
                opacity: isPlaying ? 0.85 : 0.45,
              }}
            />
            <div className="pointer-events-none absolute inset-x-0 bottom-0 z-30 h-7 border-t border-white/10 bg-[#050812]/80 backdrop-blur-md px-4 flex items-center justify-between text-[10px] text-white/60">
              <span className="font-semibold tracking-wider uppercase text-cyan-300">
                Windows Desktop Simulation • Edge Visualizer On Top
              </span>
            </div>
          </div>

          {/* Interactive Controls Bar */}
          <div className="mt-6 grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Animation Styles */}
            <div className="lg:col-span-2">
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/50 mb-2.5">
                Animation Style
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {STYLE_OPTIONS.map((style) => {
                  const active = selectedStyle === style.id;
                  return (
                    <button
                      key={style.id}
                      type="button"
                      onClick={() => setSelectedStyle(style.id)}
                      aria-pressed={active}
                      className={`text-left rounded-2xl p-3.5 border transition-all ${
                        active
                          ? "bg-cyan-500/15 border-cyan-400/45 shadow-[0_0_24px_rgba(34,211,238,0.14)]"
                          : "bg-white/[0.02] border-white/10 hover:bg-white/[0.05] hover:border-white/20"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className={`text-sm font-bold ${active ? "text-white" : "text-white/85"}`}>
                          {style.name}
                        </span>
                        <span className="text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-white/10 text-cyan-300">
                          {style.tag}
                        </span>
                      </div>
                      <p className="text-xs font-light text-white/55 leading-relaxed">
                        {style.description}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Placement + Accent Color */}
            <div className="flex flex-col justify-between gap-4 rounded-2xl border border-white/10 bg-white/[0.02] p-4">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/50 mb-2">
                  Desktop Placement
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {POSITIONS.map((pos) => (
                    <button
                      key={pos.id}
                      type="button"
                      onClick={() => setSelectedPosition(pos.id)}
                      aria-pressed={selectedPosition === pos.id}
                      className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition-all ${
                        selectedPosition === pos.id
                          ? "bg-cyan-500/20 border-cyan-400/45 text-cyan-200"
                          : "bg-white/[0.03] border-white/10 text-white/60 hover:text-white"
                      }`}
                    >
                      {pos.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/50 mb-2">
                  Accent &amp; Glow Color
                </p>
                <div className="flex flex-wrap gap-2">
                  {(Object.keys(ACCENTS) as AccentPresetId[]).map((key) => {
                    const item = ACCENTS[key];
                    const active = accentId === key;
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setAccentId(key)}
                        aria-pressed={active}
                        className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-medium border transition-all ${
                          active
                            ? "bg-white/10 border-white/30 text-white"
                            : "bg-white/[0.02] border-white/10 text-white/65 hover:text-white"
                        }`}
                      >
                        <span
                          className="w-2.5 h-2.5 rounded-full"
                          style={{ backgroundColor: item.hex, boxShadow: `0 0 8px ${item.hex}` }}
                        />
                        {item.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </motion.section>

        {/* Feature Architecture Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mb-20">
          {FEATURE_CARDS.map((card, idx) => (
            <motion.div
              key={card.title}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-60px" }}
              transition={{ duration: 0.5, delay: idx * 0.06 }}
              className="rounded-3xl border border-white/10 bg-[#0a0d16]/75 p-7 backdrop-blur-xl hover:border-cyan-500/30 transition-all"
            >
              <div className={`inline-flex h-11 w-11 items-center justify-center rounded-2xl border mb-5 ${card.accent}`}>
                <card.icon className="w-5 h-5" />
              </div>
              <h3 className="text-lg font-bold text-white mb-2.5">{card.title}</h3>
              <p className="text-sm font-light text-white/60 leading-relaxed">{card.description}</p>
            </motion.div>
          ))}
        </div>
        {/* Bottom CTA */}
        <div className="flex flex-col md:flex-row items-center justify-between gap-6 rounded-[32px] border border-cyan-500/20 bg-gradient-to-r from-cyan-500/[0.06] via-[#0a0d16] to-purple-500/[0.06] p-8 sm:p-12">
          <div>
            <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.2em] text-cyan-400 mb-2">
              <Monitor className="w-4 h-4" />
              Included in Paraline v3.0.0
            </div>
            <h2 className="text-2xl sm:text-3xl font-bold text-white mb-2">
              Ready to add live lyrics to your desktop?
            </h2>
            <p className="text-sm sm:text-base font-light text-white/60 max-w-xl">
              Download Paraline for Windows 10/11, open Settings → Lyrics, or press Ctrl+Alt+L anytime.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <DownloadButton
              location="lyrics-cta"
              className="px-8 py-4 rounded-full bg-white text-black hover:bg-white/90 font-bold text-xs uppercase tracking-widest transition-all"
              variant="primary"
            >
              Download v3.0.0
            </DownloadButton>
            <Link
              href="/settings"
              className="px-7 py-4 rounded-full border border-white/15 bg-white/5 text-xs font-bold uppercase tracking-widest text-white hover:bg-white/10 transition-all"
            >
              All Settings
            </Link>
          </div>
        </div>
      </div>
    </main>
  );
}
