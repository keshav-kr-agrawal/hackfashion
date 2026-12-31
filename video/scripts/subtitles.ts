// faradex.srt and faradex.vtt from script.json, timed to the measured voice files.
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { rows, voFile } from "../src/lib/script.ts";
const root = join(import.meta.dir, "..");
const dur = (p: string) => Number(spawnSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", p]).stdout.toString());
const MAX = 42;
const wrap = (t: string) => {
  const lines: string[] = []; let cur = "";
  for (const w of t.split(" ")) { if ((cur + " " + w).trim().length > MAX) { lines.push(cur); cur = w; } else cur = (cur + " " + w).trim(); }
  lines.push(cur);
  if (lines.length !== 2) return lines;
  // balance two-line captions so no word is left alone
  const w = t.split(" "), cuts = w.slice(1).map((_, i) => [w.slice(0, i + 1).join(" "), w.slice(i + 1).join(" ")]);
  return cuts.filter((c) => c.every((l) => l.length <= MAX)).sort((a, b) => Math.abs(a[0].length - a[1].length) - Math.abs(b[0].length - b[1].length))[0];
};
const stamp = (s: number, sep: string) => {
  const ms = Math.round(s * 1000), p = (n: number, l = 2) => String(n).padStart(l, "0");
  return `${p(Math.floor(ms / 3600000))}:${p(Math.floor(ms / 60000) % 60)}:${p(Math.floor(ms / 1000) % 60)}${sep}${p(ms % 1000, 3)}`;
};
const cues: { s: number; e: number; t: string[] }[] = [];
for (const r of rows) {
  if (!r.vo) continue;
  const wav = join(root, "public", voFile(r)), start = r.voAt ?? r.start;
  const len = existsSync(wav) ? dur(wav) : r.vo.split(" ").length / 2.4;
  const sentences = r.vo.match(/[^.]+\./g)!.map((s) => s.trim());
  const total = sentences.join("").length; let t = start;
  sentences.forEach((s, i) => {
    const d = (s.length / total) * len, last = i === sentences.length - 1;
    const lines = wrap(s); if (lines.length > 2) throw new Error(`${r.id}: caption needs ${lines.length} lines`);
    cues.push({ s: t, e: last ? Math.min(t + d + 0.5, r.end) : t + d, t: lines }); t += d;
  });
}
mkdirSync(join(root, "out"), { recursive: true });
writeFileSync(join(root, "out/faradex.srt"), cues.map((c, i) => `${i + 1}\n${stamp(c.s, ",")} --> ${stamp(c.e, ",")}\n${c.t.join("\n")}\n`).join("\n"));
writeFileSync(join(root, "out/faradex.vtt"), "WEBVTT\n\n" + cues.map((c) => `${stamp(c.s, ".")} --> ${stamp(c.e, ".")}\n${c.t.join("\n")}\n`).join("\n"));
console.log(`${cues.length} cues`);
