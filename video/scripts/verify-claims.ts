// Measures every claim the video makes and writes claims.json with the evidence.
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { APP, URL_, call, callExport, launch, loadSample, open } from "./app.ts";
const b = await launch(), ctx = await b.newContext({ viewport: { width: 1920, height: 1080 }, acceptDownloads: true }), p = await ctx.newPage();
type Q = { url: string; method: string; body: number; phase: string };
const reqs: Q[] = []; let phase = "load", downloads = 0;
// context-level events include workers and service workers; blob: and data: never touch the network
ctx.on("request", (r) => { if (/^https?:/.test(r.url())) reqs.push({ url: r.url(), method: r.method(), body: r.postDataBuffer()?.length ?? 0, phase }); });
p.on("websocket", (w) => reqs.push({ url: w.url(), method: "WEBSOCKET", body: 0, phase }));
p.on("download", () => downloads++);
await open(p); await loadSample(p); await p.waitForLoadState("networkidle"); await p.waitForTimeout(1500);

const sizes: { tool: string; bytes: number }[] = [], raw: string[] = [], failed: string[] = [];
const keep = (tool: string, s: string) => { sizes.push({ tool, bytes: new TextEncoder().encode(s).length }); raw.push(s); if (/^ERROR|"isError":\s*true/.test(s)) failed.push(`${tool}: ${s.slice(0, 200)}`); };
const views = ["axial", "coronal", "sagittal", "render", "multiplanar"];
const round = async (i: number) => {
  const d = await call(p, "describe_study"); keep("describe_study", d);
  const w = JSON.parse(d).structuredContent?.suggested_window ?? { min: 1145, max: 2189 };
  const fr = await call(p, "find_regions", { min_intensity: w.min, max_intensity: w.max }); keep("find_regions", fr);
  const regs = JSON.parse(fr).structuredContent?.regions ?? [{ id: 1 }];
  keep("focus_region", await call(p, "focus_region", { region_id: regs[i % regs.length]?.id ?? 1 }));
  keep("set_view", await call(p, "set_view", { view: views[i % 5] }));
  keep("export_findings", await callExport(p, { note: `Check ${i + 1}` }));
};
phase = "calls"; const t0 = Date.now();
for (let i = 0; i < 11; i++) await round(i);
await p.waitForTimeout(2000); const onlineCalls = sizes.length, onlineMs = Date.now() - t0;

// export gate: nothing comes back and nothing is saved while the dialog waits; declining returns no data
phase = "gate"; const d0 = downloads; let settled = false;
const pend = call(p, "export_findings", { note: "Gate check" }).then((r) => { settled = true; return r; }, (e) => { settled = true; return `ERROR ${e.message}`; });
await p.getByRole("button", { name: "Approve export" }).waitFor(); await p.waitForTimeout(2500);
const heldWhilePending = !settled && downloads === d0;
await p.getByRole("button", { name: "Decline" }).click(); const declined = await pend;
const gate = { heldWhilePending, declinedResult: declined.slice(0, 300), declinedHasRegions: /centroid|volume_ml/i.test(declined), downloadsAfterDecline: downloads - d0 };

// a scan opened from disk
phase = "localfile"; const res = await fetch(APP + "samples/UPENN-GBM-00001_11_T1GD.nii.gz"); const f = join(tmpdir(), "local-scan.nii.gz"); writeFileSync(f, Buffer.from(await res.arrayBuffer()));
await p.locator('input[type=file]').first().setInputFiles(f); await p.getByText("local-scan").first().waitFor({ timeout: 15000 }); await p.waitForTimeout(1500);

// offline repeat
phase = "offline"; await ctx.setOffline(true); const f0 = failed.length, n0 = sizes.length; let offlineOk = true;
try { await round(0); await round(3); } catch (e) { offlineOk = false; failed.push(String(e)); } offlineOk &&= failed.length === f0;
await b.close();

const n = (ph: string) => reqs.filter((r) => r.phase === ph), online = sizes.slice(0, onlineCalls);
const med = (a: number[]) => a.sort((x, y) => x - y)[Math.floor(a.length / 2)];
const images = raw.filter((s) => /"type":\s*"image"|data:image|"blob"|[A-Za-z0-9+/]{400,}/.test(s)).length;
const host = new globalThis.URL(APP).host, uploads = reqs.filter((r) => r.method !== "GET" || r.body > 0), foreign = reqs.filter((r) => new globalThis.URL(r.url).host !== host);
const ok = failed.filter((x) => !/^Error/.test(x)).length === 0;
const claims = {
  _note: "Written by scripts/verify-claims.ts. A claim is true only if measured. Do not edit by hand.",
  scanNotUploaded: uploads.length === 0 && foreign.length === 0 && n("localfile").length === 0,
  zeroRequests55: onlineCalls === 55 && n("calls").length === 0 && ok,
  staysInTab: n("calls").length + n("localfile").length + n("gate").length === 0 && uploads.length === 0,
  offline: offlineOk && sizes.length - n0 === 10,
  noImagesInResults: images === 0,
  exportNeedsApproval: gate.heldWhilePending && !gate.declinedHasRegions && gate.downloadsAfterDecline === 0,
  evidence: {
    measuredAt: new Date().toISOString(), app: URL_, sample: "UPENN-GBM-00001_11_T1GD.nii.gz",
    method: "Measured in Chrome with the bundled sample scan.",
    toolCalls: onlineCalls, requestsDuringCalls: n("calls").length, seconds: +(onlineMs / 1000).toFixed(1),
    requestsWhileOpeningLocalFile: n("localfile").length, requestsOnLoad: n("load").map((r) => `${r.method} ${r.url}`), uploadRequests: uploads, otherHosts: foreign,
    responseBytes: { median: med(online.map((x) => x.bytes)), byTool: Object.fromEntries(["describe_study", "find_regions", "focus_region", "set_view", "export_findings"].map((t) => [t, med(online.filter((x) => x.tool === t).map((x) => x.bytes))])) },
    exportGate: gate, downloads, offlineCalls: sizes.length - n0, failed,
  },
};
writeFileSync(join(import.meta.dir, "../claims.json"), JSON.stringify(claims, null, 2) + "\n");
console.log(JSON.stringify(claims, null, 1));
