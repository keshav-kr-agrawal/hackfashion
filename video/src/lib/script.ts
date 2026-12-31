import script from "../../script.json";
import claims from "../../claims.json";

export type Row = {
  id: string; start: number; end: number; scene: string;
  vo: string | null; voAt: number | null; voAfter?: number; text: string[];
  media: string | null; claim: string | null;
  fallback: { vo: string; text: string[]; claim: string | null } | null;
  usedFallback?: boolean; omitted?: boolean;
};

export const isTrue = (name: string | null) =>
  name === null || (claims as Record<string, unknown>)[name] === true;

/** Applies the claim gate: main line, else its fallback, else nothing is said or shown. */
export const resolveRow = (r: Row): Row => {
  if (isTrue(r.claim)) return r;
  if (r.fallback && isTrue(r.fallback.claim))
    return { ...r, vo: r.fallback.vo, text: r.fallback.text, usedFallback: true };
  return { ...r, vo: null, text: [], omitted: true };
};

// Scenes are written on the storyboard clock. "pace" says when each storyboard moment happens in the finished video.
const pace = script.pace as [number, number][];
const map = (t: number, a: 0 | 1, b: 0 | 1) => {
  let i = 1; while (i < pace.length - 1 && t > pace[i][a]) i++;
  const p = pace[i - 1], q = pace[i]; return p[b] + ((t - p[a]) / (q[a] - p[a])) * (q[b] - p[b]);
};
export const toVideo = (storyboard: number) => map(storyboard, 0, 1);
export const toStoryboard = (video: number) => map(video, 1, 0);
export const LENGTH = pace[pace.length - 1][1];

/** Claim-checked rows, in finished-video seconds. */
export const rows: Row[] = (script.rows as Row[]).map(resolveRow).map((r) => ({ ...r, start: toVideo(r.start), end: toVideo(r.end), voAt: r.vo ? toVideo(r.start) + (r.voAfter ?? 0.3) : null }));
export const row = (id: string): Row => rows.find((r) => r.id === id)!;
export const FPS = script.fps;
export const f = (sec: number) => Math.round(sec * FPS);
export const DURATION = f(LENGTH);
export const counter: number[] = script.counter;
export const endCard = script.endCard;
export const voFile = (r: Row) => `vo/${r.id}${r.usedFallback ? "-fallback" : ""}.wav`;
