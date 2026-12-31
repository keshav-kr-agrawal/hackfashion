import React from "react";
import { AbsoluteFill } from "remotion";
import { Footage, Grade } from "../components/Real";
import { Bg, ClipFrame, Heading, Pointer, Window, useT } from "../components/Product";
import { clip, has } from "../lib/media";
import { row } from "../lib/script";
import { inOut, mix } from "../theme";
export const CLICK_APPROVE = 134.0;
export const S07: React.FC = () => {
  const t = useT(126), g = mix(t, 126, 126.8, 0, 1, inOut), W = 864 + 672 * g, x = 952 - 760 * g, y = 281 - 165 * g, H = (W * 9) / 16;
  const btn: number[] = clip("export_findings")?.marks?.button ?? [0.6, 0.6], p = mix(t, 131.0, 132.6, 0, 1, inOut);
  if (has("footage/approve.mp4") && t >= 129.6 && t < 131.6) return <Grade><Footage name="approve" /></Grade>;
  const fr = t < 126.7 ? 0 : t < 132.4 ? 1 : t < CLICK_APPROVE + 0.12 ? 2 : 3;
  return <Bg>
    <Heading t={t} at={127.2} out={138}>{row("s17").text[0]}</Heading>
    <Window x={x} y={y} w={W} t={t} zooms={[[126, 1, 0.5, 0.5], [128, 1.9, 0.5, 0.52], [134.6, 1, 0.5, 0.5]]}
      over={t > 130.6 && t < 135 ? <div style={{ opacity: mix(t, 130.7, 131, 0, 1) * mix(t, 134.6, 135, 1, 0) }}><Pointer x={(0.34 + (btn[0] - 0.34) * p) * W} y={(0.72 + (btn[1] - 0.72) * p) * H} press={Math.max(0, 1 - Math.abs(t - CLICK_APPROVE) / 0.12)} k={0.72} /></div> : null}>
      <ClipFrame name="export_findings" frame={0} />{fr > 0 && <AbsoluteFill style={{ opacity: fr === 1 ? mix(t, 126.7, 127, 0, 1) : 1 }}><ClipFrame name="export_findings" frame={fr} /></AbsoluteFill>}
    </Window>
  </Bg>;
};
