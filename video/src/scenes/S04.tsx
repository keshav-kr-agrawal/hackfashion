import React from "react";
import { AbsoluteFill } from "remotion";
import { Footage } from "../components/Real";
import { ClipFrame, Laptop, useT } from "../components/Product";
import { has } from "../lib/media";
import { C, SANS, inOut, mix } from "../theme";

export const S04: React.FC = () => {
  const t = useT(48), real = has("footage/laptop.mp4");
  const word = mix(t, 48.15, 48.55, 0, 1) * mix(t, 51.9, 52.3, 1, 0);
  // the drawn laptop's screen lands exactly on the app window of the next scene (192, 116, 1536 wide)
  const p = mix(t, 55.4, 57.9, 0, 1, inOut), s = 0.8 + p * 0.4, cx = 960, cy = 520 + p * 28;
  return <AbsoluteFill style={{ background: C.white }}>
    <AbsoluteFill style={{ background: C.bg, opacity: p }} />
    {t > 52 && (real
      ? <AbsoluteFill style={{ opacity: mix(t, 52, 52.4, 0, 1) }}><Footage name="laptop" /></AbsoluteFill>
      : <div style={{ position: "absolute", left: 0, top: 0, transformOrigin: "0 0", transform: `translate(${cx - 750 * s}px,${cy - 388 * s}px) scale(${s})`, opacity: mix(t, 52, 52.4, 0, 1) }}><Laptop open={mix(t, 52.1, 53.6, 0, 1)}><ClipFrame name="load" frame={0} /></Laptop></div>)}
    <div style={{ position: "absolute", left: 0, right: 0, top: 410, textAlign: "center", font: `700 230px/1 ${SANS}`, letterSpacing: -9, color: C.text, opacity: word, transform: `scale(${mix(t, 48, 52.4, 1, 1.05, (x) => x)})` }}>FastMRI</div>
  </AbsoluteFill>;
};
