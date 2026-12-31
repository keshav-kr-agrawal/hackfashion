import React from "react";
import { AbsoluteFill, random } from "remotion";
import { useCurrentFrame } from "../lib/clock";
import { Film, Footage, Grade } from "../components/Real";
import { has } from "../lib/media";
import { counter } from "../lib/script";
import { fadeIn, inOut, mix, SANS } from "../theme";

const PlasticChair: React.FC = () => (
  // seat of a moulded chair seen from above, out of focus
  <AbsoluteFill style={{ background: "radial-gradient(ellipse at 50% 38%, #6f7f8b 0%, #46525c 46%, #1b2025 100%)" }}>
    <svg width="1920" height="1080" style={{ filter: "blur(7px)" }}>
      {Array.from({ length: 9 }, (_, i) => <rect key={i} x={340 + i * 142} y={-60} width={62} height={880} rx={31} fill="#20262c" opacity=".55" />)}
      <path d="M150 1080 Q190 880 960 880 T1770 1080Z" fill="#8595a1" opacity=".5" />
    </svg>
  </AbsoluteFill>
);
export const S01: React.FC = () => {
  const t = useCurrentFrame() / 30;
  if (t < counter[0]) return <AbsoluteFill style={{ background: "#000" }} />;
  if (t >= 14) {
    const p = mix(t, 14.3, 17.6, 0, 1, inOut);
    return <Grade shake={0.5}><Footage name="film_window">
      <AbsoluteFill style={{ background: "linear-gradient(180deg,#dfe8ee,#b9c7d1)" }} />
      <svg width="1920" height="1080" style={{ position: "absolute", filter: "blur(9px)" }}>
        <rect x="0" y="0" width="230" height="1080" fill="#23282d" /><rect x="1690" y="0" width="230" height="1080" fill="#23282d" />
        <rect x="935" y="0" width="50" height="1080" fill="#39424a" /><rect x="230" y="500" width="1460" height="34" fill="#39424a" /><rect x="0" y="985" width="1920" height="95" fill="#1a1e22" />
      </svg>
      <div style={{ position: "absolute", left: 500, top: 0, transform: `translateY(${1120 - p * 985}px) rotate(${-2.6 + p * 1.9}deg)`, opacity: 0.93 }}><Film seed={3} w={920} lit={0.25 + p * 0.75} cols={5} rows={4} /></div>
    </Footage></Grade>;
  }
  const n = counter.filter((c) => c <= t).length, since = t - counter[n - 1];
  const r = (k: string, a: number, b: number) => a + random(`${k}${n}`) * (b - a);
  const flash = Math.max(0, 1 - since / 0.13), real = has("footage/film_chair.mp4");
  return (
    <Grade>
      <Footage name="film_chair" from={n * 14}>
        <PlasticChair />
        {[2, 1, 0].map((k) => { const m = n - k; if (m < 1) return null; const q = (s: string, a: number, b: number) => a + random(`${s}${m}`) * (b - a);
          const drop = k === 0 ? Math.max(0, 1 - since / 0.1) : 0;
          return <div key={m} style={{ position: "absolute", left: q("x", 640, 860), top: q("y", 20, 200), transform: `rotate(${q("r", -13, 13)}deg) scale(${q("s", 0.94, 1.16) + drop * 0.12}) translateY(${-drop * 90}px)`, filter: drop > 0.3 ? "blur(5px)" : undefined }}><Film seed={m} w={940} lit={q("l", 0.15, 0.6)} cols={m % 3 === 0 ? 4 : 5} rows={m % 3 === 0 ? 3 : 4} /></div>; })}
      </Footage>
      <AbsoluteFill style={{ background: "#fff", opacity: flash * (real ? 0.35 : 0.22) }} />
      <AbsoluteFill style={{ background: "linear-gradient(90deg, rgba(0,0,0,.72), rgba(0,0,0,0) 46%)" }} />
      <div style={{ position: "absolute", left: 110, bottom: 170, font: `600 ${300}px/0.8 ${SANS}`, letterSpacing: -14, color: "#fff", fontVariantNumeric: "tabular-nums", transform: `scale(${1 + 0.05 * Math.max(0, 1 - since / 0.12)})`, transformOrigin: "0 100%" }}>{n}</div>
      <div style={{ position: "absolute", right: 56, top: 38, font: `400 26px ${SANS}`, color: "rgba(255,255,255,.85)", opacity: fadeIn(t, 4.4) }}>Dramatised</div>
    </Grade>
  );
};
