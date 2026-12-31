// Contact sheet for checking frames: node scripts/stills.mjs out.png 5 12.5 60 ...   (seconds)
import { bundle } from "@remotion/bundler"; import { openBrowser, renderStill, selectComposition } from "@remotion/renderer";
import { execFileSync } from "node:child_process"; import { mkdtempSync } from "node:fs"; import { tmpdir } from "node:os"; import { join } from "node:path";
const [out, ...ts] = process.argv.slice(2), dir = mkdtempSync(join(tmpdir(), "st-")), exe = process.env.CHROME ?? "/opt/pw-browsers/chromium";
const serveUrl = await bundle({ entryPoint: "src/index.ts" }), b = await openBrowser("chrome", { browserExecutable: exe });
const composition = await selectComposition({ serveUrl, id: "FastMRI", browserExecutable: exe, puppeteerInstance: b });
let i = 0; const next = async () => { while (i < ts.length) { const k = i++; await renderStill({ serveUrl, composition, frame: Math.round(+ts[k] * 30), output: join(dir, `${String(k).padStart(3, "0")}.jpeg`), imageFormat: "jpeg", jpegQuality: 90, puppeteerInstance: b, browserExecutable: exe }); } };
await Promise.all([next(), next(), next()]); await b.close({ silent: true });
const c = Math.min(3, ts.length); execFileSync("ffmpeg", ["-y", "-v", "error", "-i", join(dir, "%03d.jpeg"), "-vf", `scale=${ts.length < 3 ? 1280 : 800}:-1,tile=${c}x${Math.ceil(ts.length / c)}:padding=6`, "-frames:v", "1", out]);
