import React from "react";
import { AbsoluteFill, Audio, Sequence, staticFile, useCurrentFrame } from "remotion";
import { S01 } from "./scenes/S01"; import { S02 } from "./scenes/S02"; import { S03 } from "./scenes/S03";
import { S04 } from "./scenes/S04"; import { S05 } from "./scenes/S05"; import { S06 } from "./scenes/S06";
import { S07 } from "./scenes/S07"; import { S08 } from "./scenes/S08"; import { S09 } from "./scenes/S09";
import { has } from "./lib/media"; import { f } from "./lib/script"; import { mix } from "./theme";
const scenes: [string, React.FC, number, number, string?][] = [
  ["Films", S01, 0, 18], ["Late", S02, 18, 35], ["Read run send", S03, 35, 48], ["Faradex", S04, 48, 58], ["Open", S05, 58, 84],
  ["Tools", S06, 84, 126], ["Approve", S07, 126, 138], ["Numbers", S08, 138, 150, "#fff"], ["Together", S09, 150, 160, "#fff"], ["End card", () => <Tail />, 160, 165, "#fff"],
];
// S09 owns both the closing shot and the end card; the tail continues its clock
const Tail: React.FC = () => <Sequence from={-f(10)} layout="none"><S09 /></Sequence>;
const Fade: React.FC<{ c: string }> = ({ c }) => { const t = useCurrentFrame() / 30; return <AbsoluteFill style={{ background: c, opacity: mix(t, 0, 0.4, 1, 0) }} />; };
export const Faradex: React.FC = () => (
  <AbsoluteFill style={{ background: "#000" }}>
    {scenes.map(([name, S, a, b, c]) => <Sequence key={name} name={name} from={f(a)} durationInFrames={f(b - a)}><S />{c && <Fade c={c} />}</Sequence>)}
    {has("music/mix.wav") && <Audio src={staticFile("music/mix.wav")} />}
  </AbsoluteFill>
);
