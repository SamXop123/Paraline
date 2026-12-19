"use client";

import { useEffect, useRef } from "react";
import { runDesktopTheme, type DesktopThemeConfig } from "@/lib/desktopThemes/runner";

export interface PreviewProps {
  active: boolean;
  transparent?: boolean;
  className?: string;
}

/**
 * Canvas host shared by the previews that run a real desktop theme. `config`
 * must be a module-level constant: the theme is created once per mount, and
 * hovering a card only changes pacing and the synthetic audio, it never
 * rebuilds the theme.
 */
export function DesktopThemeCanvas<Api>({
  config,
  active,
  transparent,
  className
}: PreviewProps & { config: DesktopThemeConfig<Api> }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const activeRef = useRef(active);

  useEffect(() => {
    activeRef.current = active;
  }, [active]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    return runDesktopTheme({
      canvas,
      config,
      transparent: Boolean(transparent),
      isActive: () => activeRef.current
    });
  }, [config, transparent]);

  return (
    <canvas
      ref={canvasRef}
      className={className || "absolute inset-0 h-full w-full object-cover transition-opacity duration-700 bg-transparent rounded-2xl"}
      style={{ opacity: active ? 1 : 0.85 }}
    />
  );
}
