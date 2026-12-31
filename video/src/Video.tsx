import React from "react";
import { AbsoluteFill, Audio, Sequence, staticFile, useCurrentFrame as useVideoFrame } from "remotion";
import { S01 } from "./scenes/S01"; import { S02 } from "./scenes/S02"; import { S03 } from "./scenes/S03";
import { S04 } from "./scenes/S04"; import { S05 } from "./scenes/S05"; import { S06 } from "./scenes/S06";
import { S07 } from "./scenes/S07"; import { S08 } from "./scenes/S08"; import { S09 } from "./scenes/S09";
import { Clock, useCurrentFrame } from "./lib/clock"; import { has } from "./lib/media"; import { f, toStoryboard, toVideo } from "./lib/script"; import { mix } from "./theme";
// name, scene, start and end on the storyboard, colour to fade in from
const scenes: [string, React.FC, number, number, string?][] = [
  ["Films", S01, 0, 18], ["Late", S02, 18, 35], ["Read run send", S03, 35, 48], ["Title", S04, 48, 58], ["Open", S05, 58, 84],
  ["Tools", S06, 84, 126], ["Approve", S07, 126, 138], ["Numbers", S08, 138, 150, "#fff"], ["Together and end card", S09, 150, 165, "#fff"],
];
const Fade: React.FC<{ c: string; at: number }> = ({ c, at }) => { const t = useCurrentFrame() / 30; return t < at ? null : <AbsoluteFill style={{ background: c, opacity: mix(t, at, at + 0.7, 1, 0) }} />; };
export const Video: React.FC = () => {
  const frame = toStoryboard(useVideoFrame() / 30) * 30;
  return <AbsoluteFill style={{ background: "#000" }}>
    {scenes.map(([name, S, a, b, c]) => { const from = f(toVideo(a));
      return <Sequence key={name} name={name} from={from} durationInFrames={f(toVideo(b)) - from}><Clock.Provider value={{ frame: Math.max(frame, a * 30), start: a * 30 }}>
        <S />{c && <Fade c={c} at={0} />}{a === 150 && <Fade c="#fff" at={10} />}</Clock.Provider></Sequence>; })}
    {has("music/mix.wav") && <Audio src={staticFile("music/mix.wav")} />}
  </AbsoluteFill>;
};
