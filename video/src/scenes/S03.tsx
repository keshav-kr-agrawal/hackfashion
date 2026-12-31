import React from "react";
import { AbsoluteFill } from "remotion";
import { useCurrentFrame } from "../lib/clock";
import { Footage, Grade } from "../components/Real";
import { SliceMonitor } from "./S02";
import { SANS } from "../theme";

const Word: React.FC<{ w: string }> = ({ w }) => <>
  <AbsoluteFill style={{ background: "linear-gradient(20deg, rgba(0,0,0,.94) 12%, rgba(0,0,0,.72) 36%, rgba(0,0,0,.12) 62%)" }} />
  <div style={{ position: "absolute", left: 104, top: 700, font: `700 250px/0.8 ${SANS}`, letterSpacing: -8, color: "#fff" }}>{w}</div></>;
const OldWindow: React.FC<{ title: string; line: string; p: number; right: string; blocks?: boolean }> = ({ title, line, p, right, blocks }) => (
  <div style={{ position: "absolute", left: 480, top: 190, width: 1060, background: "#d6d2c6", boxShadow: "inset 3px 3px #f7f5ee, inset -3px -3px #77736a, 0 30px 70px rgba(0,0,0,.5)", padding: 10 }}>
    <div style={{ background: "linear-gradient(90deg,#1c3b78,#6f95c9)", color: "#fff", font: `600 30px ${SANS}`, padding: "12px 18px" }}>{title}</div>
    <div style={{ padding: "50px 46px 60px", font: `400 32px ${SANS}`, color: "#1c1c1c" }}>{line}
      <div style={{ marginTop: 34, height: 52, background: "#fff", boxShadow: "inset 3px 3px #77736a, inset -3px -3px #f7f5ee", padding: 7, display: "flex", gap: 5, boxSizing: "border-box" }}>
        {blocks ? Array.from({ length: Math.floor(p * 40) }, (_, i) => <div key={i} style={{ width: 18, background: "#1c3b78" }} />) : <div style={{ width: `${p * 100}%`, background: "#3f7fb5" }} />}
      </div><div style={{ marginTop: 20, textAlign: "right", fontSize: 28 }}>{right}</div></div>
  </div>
);
const Desk: React.FC = () => <AbsoluteFill style={{ background: "radial-gradient(circle at 52% 40%, #4e8286, #1d3436 78%)" }} />;
export const S03: React.FC = () => {
  const t = 35 + useCurrentFrame() / 30;
  if (t < 39) return <Grade><Footage name="scroll" from={60}><AbsoluteFill style={{ background: "#101316" }} /><div style={{ position: "absolute", inset: 0, transform: "translate(230px,-40px) scale(1.42)" }}><SliceMonitor pos={(t - 35) * 15.4} /></div></Footage><Word w="READ" /></Grade>;
  if (t < 43) { const p = 0.11 + Math.floor((t - 39) * 1.4) * 0.025; return <Grade><Footage name="old_pc"><Desk /><OldWindow title="Setup" line="Installing. Please do not turn off the computer." p={p} right={`${Math.round(p * 100)}%`} blocks /></Footage><Word w="RUN" /></Grade>; }
  const p = 0.03 + (t - 43) * 0.0065;
  return <Grade><Footage name="upload"><Desk /><OldWindow title="Upload" line="Sending files" p={p} right={`${(p * 100).toFixed(0)}% sent`} /></Footage><Word w="SEND" /></Grade>;
};
