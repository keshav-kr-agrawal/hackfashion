import script from "../../script.json";
import claims from "../../claims.json";

export type Row = {
  id: string; start: number; end: number; scene: string;
  vo: string | null; voAt: number | null; text: string[];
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

export const rows: Row[] = (script.rows as Row[]).map(resolveRow);
export const row = (id: string): Row => rows.find((r) => r.id === id)!;
export const FPS = script.fps;
export const f = (sec: number) => Math.round(sec * FPS);
export const DURATION = f(script.duration);
export const counter: number[] = script.counter;
export const endCard = script.endCard;
export const voFile = (r: Row) => `vo/${r.id}${r.usedFallback ? "-fallback" : ""}.wav`;
