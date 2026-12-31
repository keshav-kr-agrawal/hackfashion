import React from "react";
import { results } from "../lib/media";
import { C, MONO, SANS, mix } from "../theme";
const val = (v: any): string => (Array.isArray(v) ? `[${v.join(", ")}]` : typeof v === "string" ? `"${v}"` : String(v));
export const Line: React.FC<{ k?: string; v: any; o?: number; size?: number }> = ({ k, v, o = 1, size = 24 }) => (
  <div style={{ font: `400 ${size}px/1.62 ${MONO}`, color: C.text, opacity: o, whiteSpace: "pre-wrap" }}>{k ? <span style={{ color: C.mute }}>{`${k}: `}</span> : null}{typeof v === "string" && !k ? v : val(v)}</div>
);
export const cardStyle: React.CSSProperties = { position: "absolute", background: C.white, borderRadius: 14, boxShadow: "0 2px 6px rgba(15,23,42,.08), 0 24px 60px rgba(15,23,42,.12)", boxSizing: "border-box", overflow: "hidden" };
/** Everything printed here is read from capture/results.json. */
export const Call: React.FC<{ t: number; at: number; done: number; out: number; tool: string; pick: (r: any) => [string, any][] }> = ({ t, at, done, out, tool, pick }) => {
  const r = results?.[tool]; if (!r || t < at - 0.05 || t > out) return null;
  const args = Object.entries(r.args), o = mix(t, at, at + 0.4, 0, 1) * mix(t, out - 0.3, out, 1, 0);
  return <div style={{ position: "absolute", inset: 0, padding: "34px 36px", opacity: o, transform: `translateY(${mix(t, at, at + 0.5, 12, 0)}px)` }}>
    <div style={{ font: `500 22px ${SANS}`, color: C.mute }}>Tool call</div>
    <div style={{ marginTop: 10, font: `500 34px ${MONO}`, color: C.accent, letterSpacing: -0.6 }}>{tool}</div>
    <div style={{ marginTop: 14, minHeight: 40 }}>{args.length ? args.map(([k, v]) => <Line key={k} k={k} v={v} />) : <Line v="no arguments" />}</div>
    <div style={{ height: 2, background: C.line, margin: "24px 0", transformOrigin: "0 0", transform: `scaleX(${mix(t, done - 0.4, done, 0, 1)})` }} />
    <div style={{ font: `500 22px ${SANS}`, color: C.mute, opacity: mix(t, done, done + 0.3, 0, 1), marginBottom: 10 }}>Result</div>
    {pick(r.result.structuredContent).map(([k, v], i) => <Line key={i} k={k || undefined} v={v} o={mix(t, done + 0.1 + i * 0.14, done + 0.5 + i * 0.14, 0, 1)} />)}
  </div>;
};
