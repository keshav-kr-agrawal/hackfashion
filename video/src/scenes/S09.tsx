import React from "react";
import { AbsoluteFill } from "remotion";
import { Footage, Grade } from "../components/Real";
import { ClipFrame, Laptop, useT } from "../components/Product";
import { endCard as E } from "../lib/script";
import { C, SANS, inOut, mix } from "../theme";

export const S09: React.FC = () => {
  const t = useT(150);
  if (t < 160) { const turn = mix(t, 151.5, 156.5, -34, 10, inOut);
    return <Grade warm shake={0.5}><Footage name="together" tag="dark">
      <AbsoluteFill style={{ background: "radial-gradient(ellipse at 68% 24%, #fff0d4 0, #eccfa2 34%, #b98a5c 76%, #8d623f 100%)" }} />
      <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 330, background: "linear-gradient(180deg,#8a5d3b,#6b4429)" }} />
      <div style={{ position: "absolute", left: 210, top: 90, perspective: 2400 }}><div style={{ transform: `rotateY(${turn}deg) scale(${0.9 + (t - 150) * 0.004})`, transformOrigin: "50% 80%" }}><Laptop dark><ClipFrame name="crosshair" frame={(t - 150) * 24} /></Laptop></div></div>
      <AbsoluteFill style={{ background: "radial-gradient(ellipse at 60% 40%, transparent 45%, rgba(70,35,10,.45))" }} />
    </Footage></Grade>; }
  const o = mix(t, 160, 160.35, 0, 1), o2 = mix(t, 160.25, 160.6, 0, 1);
  return <AbsoluteFill style={{ background: C.white, color: C.text, fontFamily: SANS }}>
    <div style={{ position: "absolute", left: 200, top: 210, opacity: o }}><div style={{ fontSize: 190, fontWeight: 700, letterSpacing: -7, lineHeight: 1 }}>{E.name}</div>
      {E.url && <div style={{ marginTop: 26, fontSize: 50, fontWeight: 500, color: C.accent }}>{E.url}</div>}<div style={{ marginTop: E.url ? 10 : 30, fontSize: E.url ? 38 : 50, fontWeight: E.url ? 400 : 500, color: E.url ? C.mute : C.accent }}>{E.free}</div></div>
    <div style={{ position: "absolute", left: 200, right: 200, top: 636, opacity: o2, borderTop: `2px solid ${C.line}`, paddingTop: 34 }}>
      <div style={{ fontSize: 40, fontWeight: 600 }}>{E.disclaimer}</div><div style={{ marginTop: 20, fontSize: 30, color: "#475569" }}>{E.credit}</div><div style={{ marginTop: 10, fontSize: 30, color: "#475569" }}>{E.team}</div></div>
  </AbsoluteFill>;
};
