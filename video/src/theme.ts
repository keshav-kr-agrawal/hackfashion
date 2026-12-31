import { continueRender, delayRender, Easing, interpolate, staticFile } from "remotion";
export const C = { white: "#FFFFFF", bg: "#EEF1F5", text: "#0F172A", accent: "#0284C7", mute: "#64748B", line: "#DCE2EA", warm: "#F6EBDD" };
export const SANS = "'IBM Plex Sans', sans-serif";
export const MONO = "'IBM Plex Mono', monospace";
const faces: [string, number, string][] = [
  ...[300, 400, 500, 600, 700].map((w) => ["IBM Plex Sans", w, `fonts/ibm-plex-sans-latin-${w}-normal.woff2`] as [string, number, string]),
  ...[400, 500].map((w) => ["IBM Plex Mono", w, `fonts/ibm-plex-mono-latin-${w}-normal.woff2`] as [string, number, string]),
];
if (typeof document !== "undefined") {
  const h = delayRender("fonts");
  Promise.all(faces.map(([n, w, p]) => new FontFace(n, `url(${staticFile(p)})`, { weight: String(w) }).load().then((x) => document.fonts.add(x)))).then(() => continueRender(h));
}
export const ease = Easing.bezier(0.16, 1, 0.3, 1);
export const inOut = Easing.bezier(0.65, 0, 0.35, 1);
/** Clamped, eased interpolation in seconds. */
export const mix = (t: number, from: number, to: number, a: number, b: number, e = ease) =>
  interpolate(t, [from, to], [a, b], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: e });
export const fadeIn = (t: number, at: number, d = 0.4) => mix(t, at, at + d, 0, 1);
