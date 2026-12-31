import React from "react";
import { AbsoluteFill, Img, staticFile } from "remotion";
import { useCurrentFrame } from "../lib/clock";
import { clip } from "../lib/media";
import { C, SANS, ease, inOut, mix } from "../theme";

/** Captured app frames, addressed by clip name and frame number. */
export const ClipFrame: React.FC<{ name: string; frame: number; style?: React.CSSProperties }> = ({ name, frame, style }) => {
  const c = clip(name);
  if (!c) return <div style={{ width: "100%", height: "100%", background: C.white, color: C.mute, font: `400 30px ${SANS}`, display: "grid", placeItems: "center", ...style }}>{`capture/${name} not recorded yet`}</div>;
  const k = Math.max(0, Math.min(c.frames - 1, Math.floor(frame)));
  return <Img src={staticFile(`${c.dir}/${String(k).padStart(4, "0")}.${c.ext}`)} style={{ width: "100%", height: "100%", display: "block", ...style }} />;
};

export type Zoom = [at: number, scale: number, x: number, y: number];
/** The app window. `zooms` moves a camera inside it: x and y (0 to 1) are the point to centre on. */
export const Window: React.FC<{ x: number; y: number; w: number; t: number; zooms?: Zoom[]; children: React.ReactNode; over?: React.ReactNode }> = ({ x, y, w, t, zooms = [[0, 1, 0.5, 0.5]], children, over }) => {
  const h = (w * 9) / 16; let s = zooms[0][1], cx = zooms[0][2], cy = zooms[0][3];
  for (const [at, zs, zx, zy] of zooms.slice(1)) { const p = mix(t, at, at + 1.3, 0, 1, inOut); s += (zs - s) * p; cx += (zx - cx) * p; cy += (zy - cy) * p; }
  const lim = (c: number) => Math.max(0.5 / s, Math.min(1 - 0.5 / s, c));
  return <div style={{ position: "absolute", left: x, top: y, width: w, height: h, borderRadius: 14, overflow: "hidden", background: "#000", boxShadow: "0 2px 6px rgba(15,23,42,.10), 0 30px 80px rgba(15,23,42,.20)" }}>
    <div style={{ position: "absolute", inset: 0, transformOrigin: "0 0", transform: `translate(${(0.5 - lim(cx) * s) * w}px,${(0.5 - lim(cy) * s) * h}px) scale(${s})` }}>{children}{over}</div>
  </div>;
};
export const Pointer: React.FC<{ x: number; y: number; press?: number; k?: number }> = ({ x, y, press = 0, k = 1 }) => (
  <svg width={44 * k} height={52 * k} viewBox="0 0 22 26" style={{ position: "absolute", left: x - 3 * k, top: y - 3 * k, transform: `scale(${1 - press * 0.16})`, transformOrigin: "3px 3px", filter: "drop-shadow(0 2px 3px rgba(0,0,0,.45))" }}><path d="M2 1.5 V19.5 L6.6 15.4 L9.7 22.6 L12.9 21.2 L9.8 14.2 H16Z" fill="#111" stroke="#fff" strokeWidth="1.5" strokeLinejoin="round" /></svg>
);
export const Heading: React.FC<{ t: number; at: number; out?: number; children: React.ReactNode; x?: number; y?: number; size?: number }> = ({ t, at, out = 1e9, children, x = 104, y = 38, size = 46 }) => (
  <div style={{ position: "absolute", left: x, top: y, font: `600 ${size}px/1.15 ${SANS}`, letterSpacing: -0.8, color: C.text, opacity: mix(t, at, at + 0.4, 0, 1) * mix(t, out - 0.3, out, 1, 0), transform: `translateY(${mix(t, at, at + 0.5, 14, 0)}px)` }}>{children}</div>
);
/** Ordinary laptop. `open` 0..1 lifts the lid; children fill its 16:9 screen (1280 x 720). */
export const Laptop: React.FC<{ open?: number; children: React.ReactNode; dark?: boolean }> = ({ open = 1, children, dark }) => (
  <div style={{ width: 1500, position: "relative", perspective: 2600 }}>
    <div style={{ margin: "0 auto", width: 1332, height: 778, transformOrigin: "50% 100%", transform: `rotateX(${-(1 - open) * 88}deg)`, background: "#23262b", borderRadius: "24px 24px 4px 4px", padding: "28px 26px 30px", boxSizing: "border-box" }}>
      <div style={{ width: 1280, height: 720, overflow: "hidden", background: "#000", position: "relative" }}>{children}<div style={{ position: "absolute", inset: 0, background: "#0a0c0f", opacity: 1 - mix(open, 0.55, 1, 0, 1) }} /></div>
    </div>
    <div style={{ height: 26, background: "linear-gradient(180deg,#c9ced5,#8c939d)", borderRadius: "3px 3px 22px 22px", position: "relative" }}><div style={{ position: "absolute", left: 640, width: 220, height: 11, background: "#7c838d", borderRadius: "0 0 10px 10px" }} /></div>
    <div style={{ height: 34, margin: "0 70px", background: `radial-gradient(ellipse at 50% 0, rgba(${dark ? "30,15,5" : "15,23,42"},.32), transparent 70%)` }} />
  </div>
);
export const Bg: React.FC<{ children?: React.ReactNode }> = ({ children }) => <AbsoluteFill style={{ background: C.bg }}>{children}</AbsoluteFill>;
export const push = (t: number, from: number, to: number, a = 1, b = 1.06) => mix(t, from, to, a, b, (x) => x);
export { ease };
export const useT = (start: number) => start + useCurrentFrame() / 30;
