import React from "react";
import { AbsoluteFill } from "remotion";
import { row } from "../lib/script";
import { C, MONO, SANS, mix } from "../theme";
import { ClipFrame, Heading, Window, useT } from "../components/Product";
import claims from "../../claims.json";

export const S08: React.FC = () => {
  const t = useT(138), r = row("s18");
  // no verified number: stay with the app and say only what passed
  if (r.usedFallback || r.omitted) return <AbsoluteFill style={{ background: C.white }}><Heading t={t} at={138.4}>{r.text[0] ?? ""}</Heading><Window x={192} y={116} w={1536} t={t} zooms={[[138, 1, 0.5, 0.5], [139, 1.06, 0.5, 0.5]]}><ClipFrame name="crosshair" frame={(t - 138) * 30} /></Window></AbsoluteFill>;
  const ev = (claims as any).evidence, cards = [{ n: String(ev.requestsDuringCalls), l: "network requests", s: "after the scan has loaded", at: 139.0 }, { n: String(ev.toolCalls), l: "AI tool calls", s: "all five tools, exports approved", at: 142.6 }];
  return <AbsoluteFill style={{ background: C.white }}>
    <div style={{ position: "absolute", left: 200, top: 250, display: "flex", gap: 150 }}>{cards.map((c) => (
      <div key={c.l} style={{ width: 680, opacity: mix(t, c.at, c.at + 0.4, 0, 1), transform: `translateY(${mix(t, c.at, c.at + 0.6, 24, 0)}px)` }}>
        <div style={{ font: `600 330px/0.86 ${SANS}`, letterSpacing: -16, color: c.n === "0" ? C.accent : C.text, fontVariantNumeric: "tabular-nums" }}>{c.n}</div>
        <div style={{ marginTop: 44, font: `600 54px ${SANS}`, color: C.text, letterSpacing: -0.8 }}>{c.l}</div><div style={{ marginTop: 10, font: `400 32px ${SANS}`, color: C.mute }}>{c.s}</div>
      </div>))}</div>
    <div style={{ position: "absolute", left: 206, top: 850, font: `400 24px ${MONO}`, color: C.mute, opacity: mix(t, 144.4, 144.8, 0, 1) }}>{ev.method}</div>
  </AbsoluteFill>;
};
