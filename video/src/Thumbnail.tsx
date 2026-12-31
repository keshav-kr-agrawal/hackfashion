import React from "react";
import { AbsoluteFill } from "remotion";
import { ClipFrame } from "./components/Product";
import { C, SANS } from "./theme";
export const Thumbnail: React.FC = () => <AbsoluteFill style={{ background: "#000" }}>
  <div style={{ position: "absolute", left: 170, top: -290, width: 2500, height: 1406, clipPath: "inset(13% 0 7% 14%)" }}><ClipFrame name="spin" frame={95} /></div>
  <div style={{ position: "absolute", left: 100, top: 372, color: C.white, fontFamily: SANS }}><div style={{ fontSize: 210, fontWeight: 700, letterSpacing: -8, lineHeight: 1 }}>Faradex</div><div style={{ marginTop: 34, fontSize: 62, lineHeight: 1.18, fontWeight: 500, color: "#C9D3DF" }}>Brain scans,<br />open in your browser</div></div>
</AbsoluteFill>;
