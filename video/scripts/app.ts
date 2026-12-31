// Shared browser helpers for verify-claims.ts and capture.ts.
import { chromium, type Page } from "playwright-core";
export const APP = process.env.APP_URL ?? "https://faradex-tawny.vercel.app/";
// WebGL2: the app's own switch. Software WebGPU cannot decode the sample on a machine without a GPU.
export const URL_ = APP + "?backend=webgl2";
export const launch = () => chromium.launch({
  executablePath: process.env.CHROME ?? "/opt/pw-browsers/chromium",
  args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--enable-features=WebMCPTesting,WebMCP"],
});
/** Product name shown in the video. The recording swaps the name in the app's own text; nothing is painted over. */
export const NAME = "FastMRI";
const rename = (name: string) => {
  const fix = (n: Node) => { if (n.nodeType === 3) { const v = n.nodeValue ?? ""; if (/farada?ex/i.test(v)) n.nodeValue = v.replace(/farada?ex/gi, name); } else n.childNodes.forEach(fix); };
  new MutationObserver((ms) => ms.forEach((m) => { fix(m.target); m.addedNodes.forEach(fix); })).observe(document, { childList: true, subtree: true, characterData: true });
};
export const open = async (p: Page, named = false) => { if (named) await p.addInitScript(rename, NAME);  await p.goto(URL_, { waitUntil: "networkidle" }); await p.waitForTimeout(800); };
export const loadSample = async (p: Page) => { await p.getByRole("button", { name: "Load sample study" }).click(); await p.getByRole("button", { name: "MPR" }).waitFor({ timeout: 20000 }); await p.waitForTimeout(700); };
/** Runs a WebMCP tool exactly as a browser agent would. */
export const call = (p: Page, name: string, args: object = {}): Promise<string> =>
  p.evaluate(async ([n, a]) => {
    const mc = (document as any).modelContext, tool = (await mc.getTools()).find((t: any) => t.name === n);
    if (!tool) throw new Error(`no tool ${n}`);
    const r = await mc.executeTool(tool, JSON.parse(a)); return typeof r === "string" ? r : JSON.stringify(r);
  }, [name, JSON.stringify(args)] as const);
export const callExport = async (p: Page, args: object, approve = true) => {
  const r = call(p, "export_findings", args).catch((e) => `ERROR ${e.message}`);
  await p.getByRole("button", { name: approve ? "Approve export" : "Decline" }).click({ timeout: 8000 });
  return r;
};
/** The app's own Window / Level control, so tissue is bright enough to read on video. */
export const brain = async (p: Page) => {
  await p.getByRole("button", { name: "Window / Level" }).click(); await p.locator("input[type=range]").nth(1).fill("1100"); await p.waitForTimeout(150);
  await p.getByRole("button", { name: "✕" }).click(); await p.mouse.move(720, 806); await p.waitForTimeout(300);
};
