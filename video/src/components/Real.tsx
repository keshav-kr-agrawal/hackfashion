import React from "react";
import { AbsoluteFill, OffthreadVideo, Img, random, staticFile } from "remotion";
import { useCurrentFrame } from "../lib/clock";
import { has, slices } from "../lib/media";
import { MONO } from "../theme";

/** Real-world grade: 35% saturation, a little handheld drift, grain. `warm` is the ending grade. */
export const Grade: React.FC<{ children: React.ReactNode; warm?: boolean; shake?: number }> = ({ children, warm, shake = 1 }) => {
  const fr = useCurrentFrame(), t = fr / 30;
  const x = (Math.sin(t * 1.7) * 4 + Math.sin(t * 3.9 + 1) * 1.8) * shake, y = (Math.sin(t * 1.3 + 2) * 3.4 + Math.sin(t * 4.3) * 1.4) * shake;
  return (
    <AbsoluteFill style={{ background: "#0b0c0e", overflow: "hidden" }}>
      <AbsoluteFill style={{ transform: `translate(${x}px,${y}px) scale(1.025) rotate(${Math.sin(t * 0.9) * 0.12 * shake}deg)`, filter: warm ? "saturate(.9)" : "saturate(.35) contrast(1.06)" }}>{children}</AbsoluteFill>
      <Grain o={warm ? 0.05 : 0.1} />
    </AbsoluteFill>
  );
};
const Grain: React.FC<{ o: number }> = ({ o }) => {
  const fr = useCurrentFrame(), k = Math.floor(fr / 2);
  return <AbsoluteFill style={{ opacity: o, mixBlendMode: "overlay" }}>
    <svg width="1920" height="1080"><filter id="g"><feTurbulence type="fractalNoise" baseFrequency=".85" numOctaves="2" seed={k % 24} /><feColorMatrix type="saturate" values="0" /></filter><rect width="1920" height="1080" filter="url(#g)" /></svg>
  </AbsoluteFill>;
};

export const SHOTS: Record<string, string> = {
  film_chair: "Shot 1: hand flipping film sheets on a plastic chair", film_window: "Shot 2: one sheet held to window light",
  scroll: "Shot 3: over the shoulder, scrolling slices", bus: "Shot 4: hands holding a report folder", old_pc: "Shot 5: install bar on an old desktop",
  upload: "Shot 6: upload bar", laptop: "Shot 7: ordinary laptop opening", approve: "Shot 8: finger on a trackpad", together: "Shot 9: laptop turned toward a second person",
};
/** Plays footage/<name>.mp4 when it exists. Otherwise shows the drawn stand-in with its label. */
export const Footage: React.FC<{ name: keyof typeof SHOTS & string; children?: React.ReactNode; from?: number; tag?: "light" | "dark" }> = ({ name, children, from = 0, tag = "light" }) => {
  if (has(`footage/${name}.mp4`)) return <OffthreadVideo muted src={staticFile(`footage/${name}.mp4`)} trimBefore={from} style={{ width: "100%", height: "100%", objectFit: "cover" }} />;
  return <AbsoluteFill style={{ background: "#2b2d31" }}>{children}
    <div style={{ position: "absolute", left: 48, top: 40, font: `400 20px ${MONO}`, padding: "7px 13px", borderRadius: 6, background: tag === "light" ? "rgba(12,14,17,.62)" : "rgba(60,32,14,.5)", color: "rgba(255,255,255,.82)" }}>{`stand-in for ${name}.mp4 / ${SHOTS[name]}`}</div>
  </AbsoluteFill>;
};

/** A sheet of film: real slices of the bundled sample scan, printed on blue-black acetate. */
export const Film: React.FC<{ seed?: number; cols?: number; rows?: number; w?: number; lit?: number }> = ({ seed = 0, cols = 5, rows = 4, w = 900, lit = 0.5 }) => {
  const cell = (w - 40) / cols, n = cols * rows;
  return (
    <div style={{ width: w, padding: 20, background: `linear-gradient(160deg, rgba(${20 + 60 * lit},${32 + 82 * lit},${50 + 104 * lit},1), rgba(9,15,25,1))`, borderRadius: 10, boxShadow: "0 40px 90px rgba(0,0,0,.55)" }}>
      <div style={{ display: "grid", gridTemplateColumns: `repeat(${cols}, ${cell}px)` }}>
        {Array.from({ length: n }, (_, i) => {
          const src = slices.length ? slices[Math.min(slices.length - 1, Math.floor(((i + 0.5 + random(seed) * 0.8) / n) * slices.length))] : null;
          return <div key={i} style={{ width: cell, height: cell, padding: 3, boxSizing: "border-box", overflow: "hidden" }}>
            {src ? <Img src={src} style={{ width: "100%", height: "100%", objectFit: "cover", transform: "scale(1.22)", filter: `brightness(${1.1 + lit * 0.5})`, mixBlendMode: "screen" }} />
              : <div style={{ width: "100%", height: "100%", background: "radial-gradient(ellipse at 50% 50%, rgba(190,205,220,.55) 0 32%, rgba(230,240,250,.75) 36%, transparent 41%)" }} />}
          </div>;
        })}
      </div>
    </div>
  );
};
