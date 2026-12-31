import React from "react";
import { AbsoluteFill, Img, random } from "remotion";
import { useCurrentFrame } from "../lib/clock";
import { Footage, Grade } from "../components/Real";
import { slices } from "../lib/media";
import { mix } from "../theme";

export const SliceMonitor: React.FC<{ pos: number; blur?: number }> = ({ pos, blur = 0 }) => {
  const n = Math.max(1, slices.length), at = (k: number) => slices[((Math.floor(pos) + k) % n + n) % n];
  return <div style={{ position: "absolute", left: 420, top: 90, width: 1180, height: 800, background: "#050607", borderRadius: 12, border: "26px solid #17191c", boxSizing: "content-box", overflow: "hidden", display: "grid", gridTemplateColumns: "1fr 1fr", gridTemplateRows: "1fr 1fr", gap: 4 }}>
    {[0, 9, 18, 27].map((k) => <div key={k} style={{ overflow: "hidden", background: "#000", display: "flex", justifyContent: "center" }}>{slices.length ? <Img src={at(k)} style={{ height: "100%", transform: "scale(1.2)", filter: `brightness(1.35) blur(${blur}px)` }} /> : null}</div>)}
  </div>;
};
const Shoulder: React.FC = () => <svg width="1920" height="1080" style={{ position: "absolute", filter: "blur(16px)" }}>
  <path d="M-60 1140 L-60 760 Q60 640 250 610 Q300 560 292 470 Q230 300 330 200 Q470 110 590 220 Q670 330 602 480 Q590 580 640 620 Q880 690 940 1140Z" fill="#08090b" />
</svg>;
export const S02: React.FC = () => {
  const t = 18 + useCurrentFrame() / 30;
  if (t >= 30.6) return <AbsoluteFill style={{ background: "#000" }} />;
  if (t < 27) {
    // races, then freezes on "late"
    const p = t < 24.6 ? Math.pow((t - 18) / 6.6, 2.1) * 420 : 420;
    return <Grade shake={0.8}><Footage name="scroll">
      <AbsoluteFill style={{ background: "radial-gradient(circle at 53% 45%, #34404a, #0c0f12 70%)" }} />
      <div style={{ position: "absolute", inset: 0, transform: `scale(${1 + (t - 18) * 0.007})` }}><SliceMonitor pos={p} blur={t > 21.5 && t < 24.6 ? 1.6 : 0} /></div><Shoulder />
    </Footage><AbsoluteFill style={{ background: "#000", opacity: Math.max(mix(t, 18, 18.4, 1, 0), mix(t, 26.7, 27, 0, 1)) }} /></Grade>;
  }
  const u = t - 27;
  return <Grade shake={2.4}><Footage name="bus">
    <AbsoluteFill style={{ background: "linear-gradient(180deg,#2c3740 0,#4d5b64 46%,#181c20 60%)" }} />
    <svg width="1920" height="1080" style={{ position: "absolute", filter: "blur(22px)" }}>
      {Array.from({ length: 16 }, (_, i) => { const x = ((random(`b${i}`) * 2600 - u * (420 + random(`v${i}`) * 260)) % 2600 + 2600) % 2600 - 300;
        return <circle key={i} cx={x} cy={90 + random(`y${i}`) * 390} r={26 + random(`r${i}`) * 46} fill={i % 3 ? "#e8c98f" : "#dfe8ee"} opacity={0.32 + random(`o${i}`) * 0.4} />; })}
      <rect x="640" y="0" width="70" height="560" fill="#14181b" /><rect x="0" y="540" width="1920" height="60" fill="#0f1215" />
    </svg>
    <svg width="1920" height="1080" style={{ position: "absolute", filter: "blur(1.2px)" }}>
      <g transform={`translate(0 ${Math.sin(t * 9) * 3}) rotate(-4 960 800)`}>
        <path d="M560 560 h300 l40 44 h470 q16 0 16 16 v520 h-842 v-564 q0 -16 16 -16z" fill="#a98f63" /><path d="M544 640 h842 v500 h-842z" fill="#c2a878" /><rect x="600" y="700" width="300" height="120" rx="4" fill="#efe7d6" /><rect x="624" y="728" width="190" height="14" fill="#8f8877" /><rect x="624" y="758" width="240" height="10" fill="#b9b09b" /><rect x="624" y="782" width="150" height="10" fill="#b9b09b" />
      </g>
    </svg>
    <AbsoluteFill style={{ background: "radial-gradient(ellipse at 50% 70%, transparent 30%, rgba(0,0,0,.65))" }} />
  </Footage><AbsoluteFill style={{ background: "#000", opacity: Math.max(mix(t, 27, 27.4, 1, 0), mix(t, 29.2, 30.6, 0, 0.55)) }} /></Grade>;
};
