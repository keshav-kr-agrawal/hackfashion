import React from "react";
import { Bg, ClipFrame, Heading, Window, Zoom, useT } from "../components/Product";
import { Call, Line, cardStyle } from "../components/ToolCard";
import { results } from "../lib/media";
import { row } from "../lib/script";
import { C, MONO, SANS, inOut, mix } from "../theme";

const T = { desc: 84.7, descR: 86.2, find: 94.3, findR: 96.0, focus: 106.3, focusR: 107.6, view: 111.6, viewR: 112.6, split: 118 };
export const S06: React.FC = () => {
  const t = useT(84), g = mix(t, 84, 85, 0, 1, inOut), sp = mix(t, T.split, T.split + 0.9, 0, 1, inOut);
  const w = 1536 + (1168 - 1536) * g - 304 * sp, x = 192 + (648 - 192) * g + 304 * sp, y = 116 + (196 - 116) * g + 85 * sp;
  const cw = 520 + 304 * sp, show = (at: number) => mix(t, at, at + 0.25, 0, 1);
  const layer = (at: number, n: string, fr: number) => t >= at ? <div style={{ position: "absolute", inset: 0, opacity: show(at) }}><ClipFrame name={n} frame={fr} /></div> : null;
  const zooms: Zoom[] = [[84, 1, 0.5, 0.5], [88.2, 1.75, 0.2, 0.0], [92.4, 1, 0.5, 0.5], [99.4, 1.75, 1, 0.12], [104.2, 1, 0.5, 0.5], [108.6, 1.35, 0.4, 0.3], [111.0, 1, 0.5, 0.5]];
  const regs: any[] = results?.find_regions?.result.structuredContent.regions ?? [];
  const h = (id: string, at: number, out: number, i = 0) => <Heading key={id + i} t={t} at={at} out={out} x={104} y={72} size={52}>{row(id).text[i]}</Heading>;
  return <Bg>
    {h("s13", 84.6, 94)}{h("s14", 94.3, 106)}{h("s15", 106.3, 111.4, 0)}{h("s15", 111.6, 118, 1)}{h("s16", 118.4, 126)}
    <Window x={x} y={y} w={w} t={t} zooms={zooms}>
      <ClipFrame name="spin" frame={999} />{layer(84.5, "before", 0)}{layer(T.findR, "find_regions", 0)}{layer(T.focusR, "focus_region", 0)}{layer(T.viewR, "set_view", (t - T.viewR) * 34)}
    </Window>
    <div style={{ ...cardStyle, left: 104, top: 196, width: cw, height: 657, opacity: mix(t, 84.5, 84.9, 0, 1) }}>
      <Call t={t} at={T.desc} done={T.descR} out={T.find} tool="describe_study" pick={(r) => [["dims", r.dims], ["spacing_mm", r.spacing_mm], ["intensity_min", r.intensity_min], ["intensity_max", r.intensity_max], ["view", r.view]]} />
      <Call t={t} at={T.find} done={T.findR} out={T.focus} tool="find_regions" pick={(r) => r.regions.map((q: any) => ["", `#${q.id}  ${q.volume_ml} mL  ${q.max_extent_mm} mm`])} />
      <Call t={t} at={T.focus} done={T.focusR} out={T.view} tool="focus_region" pick={(r) => [["id", r.id], ["volume_ml", r.volume_ml], ["centroid_mm", r.centroid_mm]]} />
      <Call t={t} at={T.view} done={T.viewR} out={T.split + 0.2} tool="set_view" pick={(r) => [["view", r.view]]} />
      {t >= T.split && <div style={{ position: "absolute", inset: 0, padding: "34px 36px", opacity: mix(t, T.split + 0.5, T.split + 0.9, 0, 1) }}>
        <div style={{ font: `500 22px ${SANS}`, color: C.mute }}>What the AI receives from <span style={{ font: `500 22px ${MONO}`, color: C.accent }}>find_regions</span></div>
        <div style={{ marginTop: 18 }}>{regs.map((q, i) => <div key={i} style={{ padding: "13px 0", borderTop: i ? `2px solid ${C.line}` : undefined, opacity: mix(t, 118.9 + i * 0.25, 119.3 + i * 0.25, 0, 1) }}>
          <Line size={23} v={`id: ${q.id}   volume_ml: ${q.volume_ml}   voxel_count: ${q.voxel_count}`} /><Line size={23} v={`max_extent_mm: ${q.max_extent_mm}   mean_intensity: ${q.mean_intensity}`} /><Line size={23} v={`centroid_mm: [${q.centroid_mm.join(", ")}]`} /></div>)}</div>
      </div>}
    </div>
  </Bg>;
};
