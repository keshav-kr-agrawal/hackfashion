// Records the real app as numbered frames (2880x1620), one folder per action, plus each tool's real JSON.
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Page } from "playwright-core";
import { brain, call, launch, loadSample, open } from "./app.ts";
const pub = join(import.meta.dir, "../public"), W = 1440, H = 810;
const results: Record<string, any> = {};
// usage: bun scripts/capture.ts [load|crosshair|spin|tools|view ...]   (no names = all)
const only = process.argv.slice(2);
const rec = (p: Page, name: string) => {
  const dir = join(pub, "capture", name); rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true });
  const cursor: [number, number, number][] = [], marks: Record<string, any> = {}; let n = 0;
  return {
    marks, async shot(x?: number, y?: number) { await p.screenshot({ path: join(dir, `${String(n).padStart(4, "0")}.jpg`), type: "jpeg", quality: 90 }); if (x !== undefined) cursor.push([n, x / W, y! / H]); n++; },
    done() { writeFileSync(join(dir, "clip.json"), JSON.stringify({ frames: n, fps: 30, dir: `capture/${name}`, ext: "jpg", w: W, h: H, cursor, marks })); console.log(name, n); },
  };
};
const smooth = (u: number) => u * u * (3 - 2 * u);
const box = async (p: Page, name: string | RegExp) => { const b = (await p.getByRole("button", { name }).first().boundingBox())!; return [(b.x + b.width / 2) / W, (b.y + b.height / 2) / H]; };
// the 3D view is ray-cast in software here, so its clips use a lower pixel ratio (they are never zoomed)
const run = async (fn: (p: Page) => Promise<void>, dpr = 2) => {
  const b = await launch(), p = await (await b.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: dpr })).newPage();
  try { await open(p, true); await fn(p); } finally { await b.close(); }
};
const drag = async (p: Page, c: ReturnType<typeof rec>, pts: [number, number][], frames: number) => {
  const at = (u: number): [number, number] => { const s = smooth(u) * (pts.length - 1), i = Math.min(pts.length - 2, Math.floor(s)), k = s - i;
    const P = (j: number) => pts[Math.max(0, Math.min(pts.length - 1, j))];
    return [0, 1].map((a) => { const [p0, p1, p2, p3] = [P(i - 1), P(i), P(i + 1), P(i + 2)].map((q) => q[a]); return 0.5 * (2 * p1 + (p2 - p0) * k + (2 * p0 - 5 * p1 + 4 * p2 - p3) * k * k + (3 * p1 - p0 - 3 * p2 + p3) * k ** 3); }) as [number, number]; };
  await p.mouse.move(...pts[0]); await p.mouse.down();
  for (let f = 0; f < frames; f++) { const [x, y] = at(f / (frames - 1)); await p.mouse.move(x, y); await c.shot(x, y); }
  await p.mouse.up();
};

const load = () => run(async (p) => {
  const c = rec(p, "load"); await c.shot(); c.marks.button = await box(p, "Load sample study");
  await p.getByRole("button", { name: "Load sample study" }).hover(); await p.waitForTimeout(250); await c.shot();
  await loadSample(p); await p.mouse.move(W / 2, H - 4); await p.waitForTimeout(200); await c.shot();
  c.marks.wl = await box(p, "Window / Level"); await p.getByRole("button", { name: "Window / Level" }).click(); await p.waitForTimeout(250); await c.shot();
  for (let i = 1; i <= 24; i++) { await p.locator("input[type=range]").nth(1).fill(String(Math.round(2189 - 1089 * smooth(i / 24)))); await p.waitForTimeout(30); await c.shot(); }
  const r = (await p.locator("input[type=range]").nth(1).boundingBox())!, kx = (v: number) => (r.x + 8 + (r.width - 16) * (v / 2189)) / W; c.marks.max = [kx(2189), (r.y + r.height / 2) / H]; c.marks.set = [kx(1100), (r.y + r.height / 2) / H];
  c.marks.close = await box(p, "✕"); await p.getByRole("button", { name: "✕" }).click(); await p.mouse.move(W / 2, H - 4); await p.waitForTimeout(250); await c.shot(); c.done();
});
const crosshair = () => run(async (p) => {
  await loadSample(p); await brain(p); const c = rec(p, "crosshair");
  await drag(p, c, [[240, 437], [200, 400], [175, 450], [215, 520], [285, 505], [300, 420], [262, 372], [240, 420]], 170);
  await drag(p, c, [[1200, 437], [1230, 395], [1262, 362], [1235, 420], [1180, 470], [1200, 437]], 110); c.done();
});
const spin = () => run(async (p) => {
  await loadSample(p); await brain(p); await p.getByRole("button", { name: "3D" }).click(); await p.mouse.move(700, 470); await p.waitForTimeout(700);
  const c = rec(p, "spin"); c.marks.button = await box(p, "3D"); await drag(p, c, [[620, 480], [760, 470], [900, 500], [1010, 520]], 160); c.done();
}, 1.35);
const TURN: [number, number][] = [[480, 430], [560, 425], [660, 440], [730, 450]];
const view = () => run(async (p) => {
  await loadSample(p); await brain(p); const w = JSON.parse(await call(p, "describe_study")).structuredContent.suggested_window;
  await call(p, "find_regions", { min_intensity: w.min, max_intensity: w.max }); await call(p, "focus_region", { region_id: 1 }); await call(p, "set_view", { view: "render" }); await p.waitForTimeout(700);
  const s = rec(p, "set_view"); await drag(p, s, TURN, 160); s.done();
}, 1);
const tools = () => run(async (p) => {
  await loadSample(p); await brain(p);
  const save = async (n: string, args: object) => { const r = JSON.parse(await call(p, n, args)); results[n] = { args, result: r }; await p.waitForTimeout(600); const c = rec(p, n); await c.shot(); c.done(); return r; };
  const before = rec(p, "before"); await before.shot(); before.done();
  const d = await save("describe_study", {}), w = d.structuredContent.suggested_window;
  await save("find_regions", { min_intensity: w.min, max_intensity: w.max });
  await save("focus_region", { region_id: 1 });
  results.set_view = { args: { view: "render" }, result: JSON.parse(await call(p, "set_view", { view: "render" })) }; await p.waitForTimeout(700);
  await p.mouse.move(...TURN[0]); await p.mouse.down(); await p.mouse.move(...TURN[3], { steps: 4 }); await p.mouse.up();
  await p.mouse.move(W / 2, H - 4); const c = rec(p, "export_findings"); await c.shot();
  const args = { note: "For clinic review" }, e = call(p, "export_findings", args); const ok = p.getByRole("button", { name: "Approve export" });
  await ok.waitFor(); await p.waitForTimeout(400); c.marks.button = await box(p, "Approve export"); await c.shot(); await ok.hover(); await p.waitForTimeout(250); await c.shot(); await ok.click();
  results.export_findings = { args, result: JSON.parse(await e) }; await p.mouse.move(W / 2, H - 4); await p.waitForTimeout(500); await c.shot(); c.done();
});
const jobs: Record<string, () => Promise<void>> = { load, crosshair, spin, tools, view };
await Promise.all(Object.entries(jobs).filter(([n]) => !only.length || only.includes(n)).map(([, f]) => f()));
if (Object.keys(results).length) writeFileSync(join(pub, "capture/results.json"), JSON.stringify(results, null, 2));
