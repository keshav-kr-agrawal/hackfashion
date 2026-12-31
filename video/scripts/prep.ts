// Lists which media files exist so the video can fall back to labelled stand-ins.
import { existsSync, readdirSync, statSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
const pub = join(import.meta.dir, "../public");
const files: string[] = [];
const walk = (d: string, rel = "") => {
  for (const n of readdirSync(d).sort()) {
    const p = join(d, n), r = rel ? `${rel}/${n}` : n;
    statSync(p).isDirectory() ? walk(p, r) : files.push(r);
  }
};
walk(pub);
const read = (p: string) => (existsSync(join(pub, p)) ? JSON.parse(require("fs").readFileSync(join(pub, p), "utf8")) : null);
const clips = Object.fromEntries(files.filter((f) => /^capture\/[^/]+\/clip\.json$/.test(f)).map((f) => [f.split("/")[1], read(f)]));
mkdirSync(join(import.meta.dir, "../src/generated"), { recursive: true });
writeFileSync(join(import.meta.dir, "../src/generated/manifest.json"),
  JSON.stringify({ files, results: read("capture/results.json"), clips }, null, 1));
const foot = files.filter((f) => f.startsWith("footage/"));
console.log(`manifest: ${files.length} files, ${foot.length} footage`);
