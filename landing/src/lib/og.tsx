import { ImageResponse } from "next/og";
import { OG_IMAGE_SIZE } from "@/lib/seo";

/**
 * Shared renderer for Paraline's 1200x630 Open Graph / Twitter share cards.
 * Mirrors the site identity: #060913 midnight background, cyan to purple glow,
 * a reactive edge-bar rim and a glass card. Satori requires explicit flex on
 * every container that holds more than one child.
 */
export const OG_CONTENT_TYPE = "image/png";
export const OG_SIZE = { ...OG_IMAGE_SIZE };

const CYAN = [34, 211, 238];
const PURPLE = [168, 85, 247];

function mix(t: number): string {
  const channel = (i: number) => Math.round(CYAN[i] + (PURPLE[i] - CYAN[i]) * t);
  return `rgb(${channel(0)}, ${channel(1)}, ${channel(2)})`;
}

function EdgeBars() {
  const count = 60;
  const bars = Array.from({ length: count }, (_, i) => {
    const wave = Math.abs(Math.sin(i * 0.52)) * (0.55 + 0.45 * Math.cos(i * 0.17));
    return { height: 10 + Math.round(wave * 54), color: mix(i / (count - 1)) };
  });
  return (
    <div
      style={{
        position: "absolute",
        left: 0,
        right: 0,
        bottom: 0,
        height: 70,
        display: "flex",
        alignItems: "flex-end",
        justifyContent: "space-between",
        padding: "0 3px",
      }}
    >
      {bars.map((bar, i) => (
        <div
          key={i}
          style={{
            width: 14,
            height: bar.height,
            borderRadius: "7px 7px 0 0",
            background: bar.color,
            opacity: 0.85,
          }}
        />
      ))}
    </div>
  );
}

export interface OgPanelLine {
  text: string;
  tone: "dim" | "active";
}

export function LyricsPanel({ lines, footer }: { lines: OgPanelLine[]; footer: string }) {
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        width: 430,
        height: 330,
        padding: "30px 34px",
        borderRadius: 32,
        border: "1px solid rgba(255,255,255,0.14)",
        background: "linear-gradient(145deg, rgba(15,23,42,0.85), rgba(10,13,22,0.9))",
        boxShadow: "0 30px 80px rgba(0,0,0,0.6), 0 0 60px rgba(34,211,238,0.12)",
      }}
    >
      <div
        style={{
          display: "flex",
          fontSize: 20,
          letterSpacing: 4,
          color: "#22d3ee",
          marginBottom: 22,
        }}
      >
        {footer}
      </div>
      {lines.map((line, i) => (
        <div
          key={i}
          style={{
            display: "flex",
            fontSize: line.tone === "active" ? 38 : 24,
            fontWeight: line.tone === "active" ? 800 : 500,
            color: line.tone === "active" ? "#ffffff" : "rgba(241,245,249,0.38)",
            marginBottom: 14,
            textShadow: line.tone === "active" ? "0 0 28px rgba(34,211,238,0.8)" : "none",
          }}
        >
          {line.text}
        </div>
      ))}
    </div>
  );
}

export function ChipGridPanel({ heading, chips }: { heading: string; chips: { label: string; accent?: boolean }[] }) {
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        width: 430,
        padding: "28px 30px",
        borderRadius: 32,
        border: "1px solid rgba(255,255,255,0.14)",
        background: "linear-gradient(145deg, rgba(15,23,42,0.85), rgba(10,13,22,0.9))",
        boxShadow: "0 30px 80px rgba(0,0,0,0.6), 0 0 60px rgba(168,85,247,0.12)",
      }}
    >
      <div style={{ display: "flex", fontSize: 20, letterSpacing: 4, color: "#22d3ee", marginBottom: 18 }}>
        {heading}
      </div>
      <div style={{ display: "flex", flexWrap: "wrap" }}>
        {chips.map((chip) => (
          <div
            key={chip.label}
            style={{
              display: "flex",
              fontSize: 22,
              fontWeight: 600,
              color: chip.accent ? "#a5f3fc" : "rgba(241,245,249,0.8)",
              padding: "8px 16px",
              marginRight: 10,
              marginBottom: 10,
              borderRadius: 999,
              border: chip.accent ? "1px solid rgba(34,211,238,0.5)" : "1px solid rgba(255,255,255,0.14)",
              background: chip.accent ? "rgba(34,211,238,0.12)" : "rgba(255,255,255,0.04)",
            }}
          >
            {chip.label}
          </div>
        ))}
      </div>
    </div>
  );
}

export function renderOgImage(input: {
  eyebrow: string;
  title: string;
  subtitle: string;
  badges: string[];
  panel: React.ReactNode;
}) {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          position: "relative",
          background: "#060913",
          color: "#f1f5f9",
          fontFamily: "sans-serif",
          overflow: "hidden",
        }}
      >
        {/* Ambient glows */}
        <div
          style={{
            position: "absolute",
            top: -220,
            left: -160,
            width: 760,
            height: 760,
            borderRadius: 760,
            background: "radial-gradient(circle, rgba(34,211,238,0.28), rgba(34,211,238,0) 70%)",
          }}
        />
        <div
          style={{
            position: "absolute",
            bottom: -260,
            right: -140,
            width: 820,
            height: 820,
            borderRadius: 820,
            background: "radial-gradient(circle, rgba(168,85,247,0.28), rgba(168,85,247,0) 70%)",
          }}
        />

        {/* Screen-edge rim */}
        <div
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            height: 5,
            background: "linear-gradient(90deg, rgba(34,211,238,0), #22d3ee, #a855f7, rgba(168,85,247,0))",
          }}
        />
        <div
          style={{
            position: "absolute",
            top: 0,
            bottom: 0,
            left: 0,
            width: 5,
            background: "linear-gradient(180deg, #22d3ee, rgba(34,211,238,0))",
          }}
        />
        <div
          style={{
            position: "absolute",
            top: 0,
            bottom: 0,
            right: 0,
            width: 5,
            background: "linear-gradient(180deg, #a855f7, rgba(168,85,247,0))",
          }}
        />
        <EdgeBars />

        {/* Content */}
        <div
          style={{
            display: "flex",
            flex: 1,
            alignItems: "center",
            justifyContent: "space-between",
            padding: "56px 72px 100px",
          }}
        >
          <div style={{ display: "flex", flexDirection: "column", width: 600 }}>
            <div
              style={{
                display: "flex",
                alignSelf: "flex-start",
                fontSize: 20,
                letterSpacing: 4,
                color: "#67e8f9",
                padding: "8px 18px",
                borderRadius: 999,
                border: "1px solid rgba(34,211,238,0.4)",
                background: "rgba(34,211,238,0.1)",
              }}
            >
              {input.eyebrow}
            </div>
            <div
              style={{
                display: "flex",
                fontSize: 30,
                fontWeight: 700,
                letterSpacing: 6,
                color: "rgba(241,245,249,0.7)",
                marginTop: 30,
              }}
            >
              PARALINE
            </div>
            <div
              style={{
                display: "flex",
                fontSize: 66,
                fontWeight: 800,
                lineHeight: 1.04,
                letterSpacing: -2,
                color: "#ffffff",
                marginTop: 10,
              }}
            >
              {input.title}
            </div>
            <div
              style={{
                display: "flex",
                fontSize: 27,
                lineHeight: 1.35,
                color: "rgba(226,232,240,0.7)",
                marginTop: 22,
              }}
            >
              {input.subtitle}
            </div>
            <div style={{ display: "flex", marginTop: 30 }}>
              {input.badges.map((badge) => (
                <div
                  key={badge}
                  style={{
                    display: "flex",
                    fontSize: 20,
                    fontWeight: 600,
                    color: "rgba(241,245,249,0.85)",
                    padding: "8px 16px",
                    marginRight: 12,
                    borderRadius: 14,
                    border: "1px solid rgba(255,255,255,0.16)",
                    background: "rgba(255,255,255,0.05)",
                  }}
                >
                  {badge}
                </div>
              ))}
            </div>
          </div>
          <div style={{ display: "flex" }}>{input.panel}</div>
        </div>
      </div>
    ),
    { ...OG_SIZE }
  );
}
