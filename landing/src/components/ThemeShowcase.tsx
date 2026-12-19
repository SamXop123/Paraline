"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { CheckCircle2, Plus, X } from "lucide-react";
import { usePreviewStore } from "@/store/preview";

import { AmbientWavePreview } from "./visualizers/AmbientWavePreview";
import { FlowBorderPreview } from "./visualizers/FlowBorderPreview";
import { PulseLinesPreview } from "./visualizers/PulseLinesPreview";
import { SideBarsPreview } from "./visualizers/SideBarsPreview";
import { DotParticlesPreview } from "./visualizers/DotParticlesPreview";
import { ReactiveBorderPreview } from "./visualizers/ReactiveBorderPreview";
import { RippleFlowPreview } from "./visualizers/RippleFlowPreview";
import { EdgeCrystalsPreview } from "./visualizers/EdgeCrystalsPreview";
import { SideBraidsPreview } from "./visualizers/SideBraidsPreview";
import { AuroraDriftPreview } from "./visualizers/AuroraDriftPreview";
import { CrimsonDuskPreview } from "./visualizers/CrimsonDuskPreview";
import { SnowParticlesPreview } from "./visualizers/SnowParticlesPreview";
import { SynthwaveHorizonPreview } from "./visualizers/SynthwaveHorizonPreview";
import { PolarisPreview } from "./visualizers/PolarisPreview";
import { FrostbitePreview } from "./visualizers/FrostbitePreview";
import { EventHorizonPreview } from "./visualizers/EventHorizonPreview";
import { LiquidChromePreview } from "./visualizers/LiquidChromePreview";
import { BioluminescencePreview } from "./visualizers/BioluminescencePreview";
import { PatronusMistPreview } from "./visualizers/PatronusMistPreview";
import { BloodlinesPreview } from "./visualizers/BloodlinesPreview";
import { ThemeComparisonModal } from "./ThemeComparisonModal";
import { THEME_CATALOG, type ThemeMeta } from "@/lib/themeCatalog";

export type Theme = ThemeMeta & {
  className: string;
  Preview: React.FC<{ active: boolean; transparent?: boolean; className?: string }>;
};

type ThemePresentation = Pick<Theme, "className" | "Preview">;

/** Canvas preview + grid-span class for each theme id (metadata lives in lib/themeCatalog). */
const THEME_PRESENTATION: Record<string, ThemePresentation> = {
  "ambient-wave": { className: "lg:col-span-2", Preview: AmbientWavePreview },
  "reactive-border": { className: "lg:col-span-1", Preview: ReactiveBorderPreview },
  "flow-border": { className: "lg:col-span-1", Preview: FlowBorderPreview },
  "side-bars": { className: "lg:col-span-1", Preview: SideBarsPreview },
  "dot-particles": { className: "lg:col-span-1", Preview: DotParticlesPreview },
  "pulse-lines": { className: "lg:col-span-1", Preview: PulseLinesPreview },
  "snow-particles": { className: "lg:col-span-1", Preview: SnowParticlesPreview },
  "ripple-flow": { className: "lg:col-span-1", Preview: RippleFlowPreview },
  "side-braids": { className: "lg:col-span-1", Preview: SideBraidsPreview },
  "edge-crystals": { className: "lg:col-span-2 h-[380px]", Preview: EdgeCrystalsPreview },
  "aurora-drift": { className: "lg:col-span-2", Preview: AuroraDriftPreview },
  "crimson-dusk": { className: "lg:col-span-2", Preview: CrimsonDuskPreview },
  "synthwave-horizon": { className: "lg:col-span-2", Preview: SynthwaveHorizonPreview },
  polaris: { className: "lg:col-span-2", Preview: PolarisPreview },
  frostbite: { className: "lg:col-span-1", Preview: FrostbitePreview },
  "event-horizon": { className: "lg:col-span-1", Preview: EventHorizonPreview },
  "liquid-chrome": { className: "lg:col-span-2", Preview: LiquidChromePreview },
  bioluminescence: { className: "lg:col-span-2", Preview: BioluminescencePreview },
  "patronus-mist": { className: "lg:col-span-1", Preview: PatronusMistPreview },
  bloodlines: { className: "lg:col-span-1", Preview: BloodlinesPreview },
};

export const specificThemes: Theme[] = THEME_CATALOG.map((meta) => ({
  ...meta,
  ...THEME_PRESENTATION[meta.id],
}));

export function ThemeShowcase() {
  const setActivePreviewThemeId = usePreviewStore((state) => state.setActivePreviewThemeId);
  const [hoveredTheme, setHoveredTheme] = useState<string | null>(null);
  const [appliedTheme, setAppliedTheme] = useState<string | null>(null);
  const [compareList, setCompareList] = useState<string[]>([]);
  const [isCompareModalOpen, setIsCompareModalOpen] = useState(false);

  const hoverTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const compareButtonRef = useRef<HTMLButtonElement>(null);

  const openCompareModal = useCallback(() => {
    setIsCompareModalOpen(true);
  }, []);

  const closeCompareModal = useCallback(() => {
    setIsCompareModalOpen(false);
  }, []);

  useEffect(() => {
    return () => {
      if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current);
    };
  }, []);

  const handleMouseEnter = (themeId: string) => {
    if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current);
    hoverTimeoutRef.current = setTimeout(() => {
      setHoveredTheme(themeId);
    }, 150); // 150ms hover delay to prevent canvas trigger on fast scrolling
  };

  const handleMouseLeave = () => {
    if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current);
    setHoveredTheme(null);
  };

  const toggleCompare = (e: React.MouseEvent, themeId: string) => {
    e.stopPropagation();
    if (compareList.includes(themeId)) {
      setCompareList(prev => prev.filter(id => id !== themeId));
    } else {
      if (compareList.length < 3) {
        setCompareList(prev => [...prev, themeId]);
      }
    }
  };

  const handleApply = (theme: Theme) => {
    setActivePreviewThemeId(theme.id);
    setAppliedTheme(theme.name);
    setTimeout(() => setAppliedTheme(null), 3000);
  };

  const handleCardKeyDown = (event: React.KeyboardEvent<HTMLDivElement>, theme: Theme) => {
    if (event.target !== event.currentTarget) return;

    if (event.key === "Enter") {
      handleApply(theme);
    } else if (event.key === " ") {
      event.preventDefault();
      handleApply(theme);
    }
  };

  return (
    <section id="themes" className="relative w-full py-24 content-auto">
      <div className="mx-auto w-full max-w-7xl px-6 lg:px-8">
        <div className="mb-20 flex flex-col items-center justify-between gap-6 md:flex-row">
          <div>
            <p className="text-[11px] font-extrabold tracking-[0.25em] text-cyan-400 mb-4 uppercase">Studio-Grade Presets</p>
            <h2 className="text-4xl font-extrabold tracking-tight text-white sm:text-[3.5rem] leading-none mb-2">
              Premium Motion Aesthetics.
            </h2>
            <p className="text-muted/80 text-lg max-w-xl font-light">
              Browse and preview all 20 studio-grade edge visualizer themes directly on the website.
            </p>
          </div>
          <div className="flex items-center gap-3 rounded-full border border-cyan-500/20 bg-cyan-500/[0.05] px-5 py-3 shadow-[0_0_20px_rgba(34,211,238,0.1)]">
            <div className="relative flex h-2.5 w-2.5">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-cyan-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-cyan-500"></span>
            </div>
            <span className="text-xs font-bold uppercase tracking-wider text-cyan-100">Local Preview Only</span>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {specificThemes.filter((theme) => !theme.isNew).map((theme, idx) => (
            <motion.div
              key={theme.id}
              initial={{ opacity: 0, y: 30 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-100px" }}
              whileHover={{ scale: 1.015 }}
              transition={{ duration: 0.5, delay: idx * 0.05, ease: [0.16, 1, 0.3, 1] }}
              onMouseEnter={() => handleMouseEnter(theme.id)}
              onMouseLeave={handleMouseLeave}
              onClick={() => handleApply(theme)}
              onKeyDown={(event) => handleCardKeyDown(event, theme)}
              role="button"
              tabIndex={0}
              aria-label={`Preview and apply ${theme.name} theme`}
              className={`group relative flex flex-col sm:flex-row cursor-pointer overflow-hidden rounded-[28px] border border-white/5 bg-[#0a0d16]/80 backdrop-blur-md p-6 sm:p-8 transition-all duration-500 hover:border-cyan-500/30 hover:shadow-[0_20px_60px_-15px_rgba(34,211,238,0.2)] focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-cyan-400 focus-visible:ring-offset-4 focus-visible:ring-offset-[#060913] ${theme.className}`}
            >
              {/* Premium Glow effect on hover */}
              <div className="absolute -inset-[1px] -z-10 rounded-[28px] bg-gradient-to-r from-cyan-500/0 via-cyan-400/10 to-purple-500/0 opacity-0 transition-opacity duration-700 group-hover:opacity-100 blur-md" />

              {/* Compare Button Toggle */}
              <button
                onClick={(e) => toggleCompare(e, theme.id)}
                aria-pressed={compareList.includes(theme.id)}
                aria-label={`${compareList.includes(theme.id) ? "Remove" : "Add"} ${theme.name} ${compareList.includes(theme.id) ? "from" : "to"} comparison`}
                className={`absolute top-4 right-4 z-20 flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider transition-all duration-300 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-cyan-400 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0a0d16] ${
                  compareList.includes(theme.id) 
                    ? "bg-cyan-500/20 text-cyan-400 border border-cyan-400/30 opacity-100 shadow-[0_0_15px_rgba(34,211,238,0.3)]" 
                    : "bg-white/5 text-white/50 border border-white/10 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 focus-visible:opacity-100 hover:bg-white/10 hover:text-white"
                }`}
              >
                {compareList.includes(theme.id) ? (
                  <>
                    <CheckCircle2 className="h-3 w-3" />
                    Added
                  </>
                ) : (
                  <>
                    <Plus className="h-3 w-3" />
                    Compare
                  </>
                )}
              </button>

              {/* Left Column: Text Content */}
              <div className="flex w-full min-w-0 sm:w-5/12 flex-col justify-center pr-4 mb-6 sm:mb-0 transition-transform duration-500 group-hover:translate-x-2">
                <div className="flex flex-wrap items-center gap-2 mb-3">
                  <p className="text-[10px] font-extrabold tracking-[0.2em] text-cyan-500/80 uppercase transition-colors group-hover:text-cyan-400">{theme.category}</p>
                </div>
                <h3 className="text-3xl font-extrabold tracking-tight text-white mb-3 transition-all duration-300 group-hover:text-transparent group-hover:bg-clip-text group-hover:bg-gradient-to-r group-hover:from-white group-hover:to-cyan-200">{theme.name}</h3>
                <p className="text-[15px] font-light text-muted/80 leading-relaxed pr-2 group-hover:text-white/90 transition-colors duration-300">{theme.description}</p>
              </div>

              {/* Right Column: Visualizer Box */}
              <div className="relative flex-1 w-full min-h-[220px] bg-[#04060d] rounded-2xl border border-white/5 shadow-[inset_0_2px_30px_rgba(0,0,0,0.8)] overflow-hidden transition-all duration-500 group-hover:border-cyan-500/40 group-hover:shadow-[0_0_40px_rgba(34,211,238,0.2),inset_0_0_20px_rgba(34,211,238,0.05)]">
                <div className="absolute inset-0">
                  <theme.Preview active={hoveredTheme === theme.id} />
                </div>
                {/* Subtle glass reflection overlay */}
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-br from-white/[0.04] to-transparent transition-opacity group-hover:opacity-100 opacity-50" />
              </div>
            </motion.div>
          ))}
        </div>

        {/* New Themes in v3.0.0 */}
        <div className="mt-24 mb-12 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between border-t border-white/10 pt-14">
          <div>
            <p className="text-[11px] font-extrabold tracking-[0.25em] text-cyan-400 mb-3 uppercase">The Winter Update</p>
            <h2 className="text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
              New Themes in v3.0.0
            </h2>
            <p className="mt-2 text-base font-light text-muted/80 max-w-2xl">
              Seven brand-new ambient edge themes built for v3.0.0 — click any card to preview live across your screen.
            </p>
          </div>
          <span className="inline-flex w-fit items-center rounded-full border border-cyan-400/30 bg-cyan-500/10 px-4 py-1.5 text-xs font-bold uppercase tracking-wider text-cyan-300">
            7 New Presets
          </span>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {specificThemes.filter((theme) => theme.isNew).map((theme, idx) => (
            <motion.div
              key={theme.id}
              initial={{ opacity: 0, y: 30 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-100px" }}
              whileHover={{ scale: 1.015 }}
              transition={{ duration: 0.5, delay: idx * 0.05, ease: [0.16, 1, 0.3, 1] }}
              onMouseEnter={() => handleMouseEnter(theme.id)}
              onMouseLeave={handleMouseLeave}
              onClick={() => handleApply(theme)}
              onKeyDown={(event) => handleCardKeyDown(event, theme)}
              role="button"
              tabIndex={0}
              aria-label={`Preview and apply ${theme.name} theme`}
              className={`group relative flex flex-col sm:flex-row cursor-pointer overflow-hidden rounded-[28px] border border-cyan-500/15 bg-[#0a0d16]/85 backdrop-blur-md p-6 sm:p-8 transition-all duration-500 hover:border-cyan-400/40 hover:shadow-[0_20px_60px_-15px_rgba(34,211,238,0.22)] focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-cyan-400 focus-visible:ring-offset-4 focus-visible:ring-offset-[#060913] ${theme.className}`}
            >
              {/* Premium Glow effect on hover */}
              <div className="absolute -inset-[1px] -z-10 rounded-[28px] bg-gradient-to-r from-cyan-500/0 via-cyan-400/10 to-purple-500/0 opacity-0 transition-opacity duration-700 group-hover:opacity-100 blur-md" />

              {/* Compare Button Toggle */}
              <button
                onClick={(e) => toggleCompare(e, theme.id)}
                aria-pressed={compareList.includes(theme.id)}
                aria-label={`${compareList.includes(theme.id) ? "Remove" : "Add"} ${theme.name} ${compareList.includes(theme.id) ? "from" : "to"} comparison`}
                className={`absolute top-4 right-4 z-20 flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider transition-all duration-300 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-cyan-400 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0a0d16] ${
                  compareList.includes(theme.id) 
                    ? "bg-cyan-500/20 text-cyan-400 border border-cyan-400/30 opacity-100 shadow-[0_0_15px_rgba(34,211,238,0.3)]" 
                    : "bg-white/5 text-white/50 border border-white/10 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 focus-visible:opacity-100 hover:bg-white/10 hover:text-white"
                }`}
              >
                {compareList.includes(theme.id) ? (
                  <>
                    <CheckCircle2 className="h-3 w-3" />
                    Added
                  </>
                ) : (
                  <>
                    <Plus className="h-3 w-3" />
                    Compare
                  </>
                )}
              </button>

              {/* Left Column: Text Content */}
              <div className="flex w-full min-w-0 sm:w-5/12 flex-col justify-center pr-4 mb-6 sm:mb-0 transition-transform duration-500 group-hover:translate-x-2">
                <div className="flex flex-wrap items-center gap-2 mb-3">
                  <p className="text-[10px] font-extrabold tracking-[0.2em] text-cyan-500/80 uppercase transition-colors group-hover:text-cyan-400">{theme.category}</p>
                  <span className="rounded-full border border-cyan-400/35 bg-cyan-500/15 px-2 py-0.5 text-[9px] font-extrabold tracking-widest text-cyan-300 uppercase">
                    v3.0 New
                  </span>
                </div>
                <h3 className="text-3xl font-extrabold tracking-tight text-white mb-3 transition-all duration-300 group-hover:text-transparent group-hover:bg-clip-text group-hover:bg-gradient-to-r group-hover:from-white group-hover:to-cyan-200">{theme.name}</h3>
                <p className="text-[15px] font-light text-muted/80 leading-relaxed pr-2 group-hover:text-white/90 transition-colors duration-300">{theme.description}</p>
              </div>

              {/* Right Column: Visualizer Box */}
              <div className="relative flex-1 w-full min-h-[220px] bg-[#04060d] rounded-2xl border border-white/5 shadow-[inset_0_2px_30px_rgba(0,0,0,0.8)] overflow-hidden transition-all duration-500 group-hover:border-cyan-500/40 group-hover:shadow-[0_0_40px_rgba(34,211,238,0.2),inset_0_0_20px_rgba(34,211,238,0.05)]">
                <div className="absolute inset-0">
                  <theme.Preview active={hoveredTheme === theme.id} />
                </div>
                {/* Subtle glass reflection overlay */}
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-br from-white/[0.04] to-transparent transition-opacity group-hover:opacity-100 opacity-50" />
              </div>
            </motion.div>
          ))}
        </div>
      </div>

      {/* Elegant Toast Notification */}
      <AnimatePresence>
        {appliedTheme && (
          <motion.div
            initial={{ opacity: 0, y: 50, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.95 }}
            transition={{ type: "spring", stiffness: 400, damping: 25 }}
            className="fixed bottom-10 left-1/2 z-[100] -translate-x-1/2 flex items-center gap-4 rounded-full border border-white/10 bg-[#0a0d16]/90 px-5 py-3.5 shadow-[0_10px_40px_-10px_rgba(34,211,238,0.3)] backdrop-blur-xl"
          >
            {/* Animated border glow for the toast */}
            <div className="absolute -inset-[1px] -z-10 rounded-full bg-gradient-to-r from-cyan-400/50 via-purple-500/50 to-cyan-400/50 blur-[2px] opacity-50" />

            <div className="flex items-center justify-center rounded-full bg-cyan-500/20 p-1">
              <CheckCircle2 className="h-4 w-4 text-cyan-400" strokeWidth={3} />
            </div>
            <p className="text-sm font-semibold text-white tracking-wide">
              Previewing <span className="text-cyan-400">{appliedTheme}</span>
            </p>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Floating Compare Action Bar */}
      <AnimatePresence>
        {compareList.length > 0 && !isCompareModalOpen && (
          <motion.div
            initial={{ opacity: 0, y: 50, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 50, scale: 0.95 }}
            transition={{ type: "spring", stiffness: 400, damping: 25 }}
            className="fixed bottom-10 left-1/2 z-[90] -translate-x-1/2 flex items-center gap-6 rounded-full border border-white/10 bg-[#0a0d16]/95 px-6 py-3.5 shadow-[0_20px_40px_-10px_rgba(0,0,0,0.5)] backdrop-blur-xl"
          >
            <div className="flex items-center gap-3">
              <span className="text-[13px] font-medium text-white/90">
                {compareList.length === 1 
                  ? "Select at least 2 themes to compare" 
                  : `${compareList.length} themes selected`}
              </span>
              <span className="text-[11px] font-light text-white/40">
                (Max 3)
              </span>
            </div>

            <div className="h-6 w-[1px] bg-white/10" />

            <button
              ref={compareButtonRef}
              onClick={openCompareModal}
              disabled={compareList.length < 2}
              className="rounded-full bg-white px-6 py-2 text-[12px] font-bold text-black transition-all hover:bg-white/90 active:scale-95 disabled:opacity-30 disabled:cursor-not-allowed"
            >
              Compare
            </button>
            
            <button
              onClick={() => setCompareList([])}
              className="absolute -right-2 -top-2 flex h-6 w-6 items-center justify-center rounded-full border border-white/10 bg-[#0a0d16] text-white/50 transition-all hover:bg-white/20 hover:text-white shadow-md"
            >
              <X className="h-3 w-3" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      <ThemeComparisonModal
        isOpen={isCompareModalOpen}
        onClose={closeCompareModal}
        compareList={compareList}
        triggerRef={compareButtonRef}
      />
    </section>
  );
}
