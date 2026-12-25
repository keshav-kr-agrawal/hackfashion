import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";

// The model that cuts people out for the group picture: ORMBG, Apache 2.0, 44 MB. Pinned to one
// revision and checked, so a changed file upstream can't end up in a build.
const URL_ = "https://huggingface.co/onnx-community/ormbg-ONNX/resolve/034e2d884afbab897e10e78fc5bb566b29533fd6/onnx/model_quantized.onnx";
const SHA = "ffbcae62a7b675d616e64cb392ee028786c4cf74f83596590fba13733ef00171";
const FILE = "models/ormbg.onnx";
const ok = (b: Uint8Array) => createHash("sha256").update(b).digest("hex") === SHA;

async function main() {
  if (process.env.CUTOUTS === "off") return;
  if (existsSync(FILE) && ok(await readFile(FILE))) return;
  const res = await fetch(URL_, { signal: AbortSignal.timeout(180_000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const bytes = new Uint8Array(await res.arrayBuffer());
  if (!ok(bytes)) throw new Error("the file is not the one this app was tested with");
  await mkdir("models", { recursive: true });
  await writeFile(`${FILE}.part`, bytes);
  await rename(`${FILE}.part`, FILE);
  console.log("Fetched the cut-out model.");
}
// The app works without it, showing previews side by side, so a failed download doesn't stop a build.
main().catch((e) => console.warn(`WARNING: no group picture in this build. The cut-out model didn't download: ${e.message}`));
