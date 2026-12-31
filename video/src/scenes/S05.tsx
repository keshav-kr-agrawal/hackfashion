import React from "react";
import { Bg, ClipFrame, Heading, Pointer, Window, Zoom, useT } from "../components/Product";
import { clip } from "../lib/media";
import { row } from "../lib/script";
import { inOut, mix } from "../theme";

export const CLICK_LOAD = 60.6, CLICK_3D = 78.7, X0 = 70.4, SPEED = 36;
const W = 1536, H = 864;
export const S05: React.FC = () => {
  const t = useT(58), a = row("s11"), b = row("s12");
  const btn: number[] = clip("load")?.marks?.button ?? [0.52, 0.57], btn3: number[] = clip("spin")?.marks?.button ?? [0.186, 0.074];
  const xf = (t - X0) * SPEED, cur = clip("crosshair")?.cursor ?? [], last = cur[cur.length - 1] ?? [0, 0.5, 0.5], first = cur[0] ?? last;
  let el: React.ReactNode, ptr: [number, number, number] = [btn[0], btn[1], 0];
  const go = (from: number[], to: number[], s: number, e: number): [number, number] => { const p = mix(t, s, e, 0, 1, inOut); return [from[0] + (to[0] - from[0]) * p, from[1] + (to[1] - from[1]) * p]; };
  const press = (at: number) => Math.max(0, 1 - Math.abs(t - at) / 0.12);
  if (t < CLICK_LOAD + 0.35) { el = <ClipFrame name="load" frame={t > 60.1 ? 1 : 0} />; ptr = [...go([0.72, 0.86], btn, 58.7, 60.1), press(CLICK_LOAD)] as any; }
  else if (t < X0) { // open Window / Level, pull Max down, close
    const m = clip("load")?.marks ?? {}, n = (clip("load")?.frames ?? 29) - 1, wl = m.wl ?? btn, mx = m.max ?? btn, st = m.set ?? btn, cl = m.close ?? btn, d = Math.max(0, Math.min(1, (t - 66.0) / 0.9));
    el = <ClipFrame name="load" frame={t < 64.8 ? 2 : t < 66 ? 3 : t < 68.4 ? 3 + d * 24 : n} />;
    const q = t < 64.9 ? go(btn, wl, 63.4, 64.7) : t < 66 ? go(wl, mx, 65.0, 65.8) : t < 67.1 ? [mx[0] + (st[0] - mx[0]) * d * d * (3 - 2 * d), mx[1]] : t < 68.5 ? go(st, cl, 67.4, 68.2) : go(cl, [first[1], first[2]], 68.8, 70.2);
    ptr = [q[0], q[1], Math.max(press(64.8), press(68.4))]; }
  else if (t < CLICK_3D + 0.15) { const i = Math.max(0, Math.min(cur.length - 1, Math.floor(xf))), c = cur[i] ?? last;
    el = <ClipFrame name="crosshair" frame={xf} />; ptr = xf < cur.length ? [c[1], c[2], 0] : [...go([last[1], last[2]], btn3, X0 + cur.length / SPEED, CLICK_3D - 0.05), press(CLICK_3D)] as any; }
  else { const k = clip("spin"), sf = (t - 79.0) * 32, c = k?.cursor?.[Math.max(0, Math.min((k?.cursor?.length ?? 1) - 1, Math.floor(sf)))]; el = <ClipFrame name="spin" frame={sf} />; ptr = t < 79 || !c ? [...go(btn3, [c?.[1] ?? 0.43, c?.[2] ?? 0.59], CLICK_3D + 0.1, 79), 0] as any : [c[1], c[2], 0]; }
  const zooms: Zoom[] = [[58, 1, 0.5, 0.5], [58.6, 1.5, 0.5, 0.52], [61.0, 1, 0.5, 0.5], [64.9, 1.5, 0.22, 0.2], [68.6, 1, 0.5, 0.5]];
  return <Bg>
    <Heading t={t} at={59.3} out={70}>{a.text[0]}{a.text[1] ? <span style={{ opacity: mix(t, 61.6, 62, 0, 1) }}>{`, ${a.text[1].toLowerCase()}`}</span> : null}</Heading>
    <Heading t={t} at={70.6} out={84}>{b.text[0]}</Heading>
    <Window x={192} y={116} w={W} t={t} zooms={zooms} over={<Pointer x={ptr[0] * W} y={ptr[1] * H} press={ptr[2]} k={0.85} />}>{el}</Window>
  </Bg>;
};
