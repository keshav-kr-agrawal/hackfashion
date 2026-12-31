// One voice file per spoken row. Drop human recordings in public/vo with the same names
// (s02.wav, s03.wav ...) and they are kept: this only fills in what is missing.
// Usage: bun scripts/vo.ts [--voice bm_george] [--force]
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { rows, voFile } from "../src/lib/script.ts";
const root = join(import.meta.dir, ".."), arg = (n: string) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : undefined; };
const voice = arg("--voice") ?? "bm_george", force = process.argv.includes("--force");
mkdirSync(join(root, "public/vo"), { recursive: true });
const spoken = rows.filter((r) => r.vo);
const jobs = spoken.filter((r) => force || !existsSync(join(root, "public", voFile(r)))).map((r) => ({ text: r.vo, out: join(root, "public", voFile(r)) }));
if (jobs.length) {
  mkdirSync(join(root, ".cache"), { recursive: true });
  writeFileSync(join(root, ".cache/vo.json"), JSON.stringify({ voice, speed: 1.05, jobs }));
  const p = spawnSync(process.env.PYTHON ?? "python3", [join(root, "scripts/tts.py"), join(root, ".cache/vo.json")], { stdio: "inherit" });
  if (p.status) process.exit(p.status);
}
let bad = 0;
for (const [i, r] of spoken.entries()) {
  const d = Number(spawnSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", join(root, "public", voFile(r))]).stdout.toString());
  const limit = Math.min(r.end, spoken[i + 1]?.voAt ?? Infinity) - r.voAt!;
  const over = d > limit; if (over) bad++;
  console.log(`${r.id} ${d.toFixed(2)}s of ${limit.toFixed(2)}s${over ? `  TOO LONG (needs ${(d / limit).toFixed(2)}x; the limit is 1.05x, so shorten the line)` : ""}`);
}
if (bad) process.exitCode = 1;
