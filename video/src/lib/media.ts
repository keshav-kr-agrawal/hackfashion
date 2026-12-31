import manifest from "../generated/manifest.json";
import { staticFile } from "remotion";
const M = manifest as unknown as { files: string[]; results: Record<string, any> | null; clips: Record<string, Clip> | null };
export type Clip = { frames: number; fps: number; dir: string; ext: string; w: number; h: number; marks?: Record<string, any>; cursor?: [number, number, number][] };
export const has = (p: string) => M.files.includes(p);
export const slices = M.files.filter((f) => f.startsWith("capture/slices/")).map((f) => staticFile(f));
export const results = M.results;
export const clip = (n: string): Clip | null => M.clips?.[n] ?? null;
