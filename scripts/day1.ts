import "./load-env";
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { Clothsy, ClothsyError } from "clothsy-ai";
import { cleanPhoto } from "../lib/images";

/**
 * Day 1 of the brief: find out which garments the real API renders well, before trusting any UI.
 *
 *   npm run day1 -- --person me.jpg --consent --designs rani-mirror-dress,cream-wool-coat
 *
 * Spends one credit per design. Running it again with the same photo and design is the same try-on to
 * Clothsy, so it costs nothing more; add --fresh to pay for a new one. Without --designs it only checks the key and the balance.
 */
const args = process.argv.slice(2);
const value = (flag: string) => (args.includes(flag) ? args[args.indexOf(flag) + 1] : undefined);
const list = JSON.parse(await readFile("catalogue/catalogue.json", "utf8")) as { slug: string; name: string; title_for_api: string }[];

const clothsy = new Clothsy();
const before = await clothsy.account.credits();
console.log(`Key works. ${before} credits on the account.`);

const wanted = value("--designs")?.split(",");
if (!wanted) {
  console.log(`\nNothing spent. To test garments, add --person, --consent and --designs. Designs:\n${list.map((d) => `  ${d.slug}`).join("\n")}`);
  process.exit(0);
}
const person = value("--person");
const designs = wanted.map((s) => list.find((d) => d.slug === s) ?? fail(`No design called ${s}.`));
if (!person) fail("Add --person with a full-length photo of one adult.");
if (!args.includes("--consent")) fail("Add --consent to confirm that this adult agreed to their photo being used for this.");
if (designs.length > before) fail(`That needs ${designs.length} credits and the account has ${before}.`);

const out = path.join("downloads", `day1-${new Date().toISOString().slice(0, 16).replace(":", "")}`);
await mkdir(out, { recursive: true });
const cleaned = (await cleanPhoto(new Uint8Array(await readFile(person!)))).bytes;
const photo = await clothsy.images.upload(cleaned);
const run = args.includes("--fresh") ? String(Date.now()) : "";

const rows: string[] = [];
for (const d of designs) {
  const t0 = Date.now();
  let line: string;
  try {
    const garment = await clothsy.images.upload(new Uint8Array(await readFile(`catalogue/${d.slug}.jpg`)));
    const r = await clothsy.tryons.run({ person: { imageId: photo.id }, garment: { imageId: garment.id }, title: d.title_for_api, consent: true,
      idempotencyKey: `day1-${createHash("sha256").update(cleaned).update(d.slug + run).digest("hex").slice(0, 48)}` });
    // Written down first: the credit is spent, and this link brings the picture back for 24 hours.
    await writeFile(path.join(out, `${d.slug}.url.txt`), `${r.resultUrl}\n`);
    const res = await fetch(r.resultUrl!);
    if (!res.ok) throw new Error(`result download: HTTP ${res.status}`);
    await writeFile(path.join(out, `${d.slug}.result.jpg`), new Uint8Array(await res.arrayBuffer()));
    line = `| ${d.slug} | success | ${((Date.now() - t0) / 1000).toFixed(1)} s | |`;
  } catch (e) {
    line = `| ${d.slug} | ${e instanceof ClothsyError ? e.code : "ERROR"} | ${((Date.now() - t0) / 1000).toFixed(1)} s | ${(e as Error).message} |`;
  }
  console.log(line);
  rows.push(line);
}
const after = await clothsy.account.credits();
await writeFile(path.join(out, "report.md"), [
  "# Day 1 results", "", `Credits: ${before} before, ${after} after.`, "",
  "Look at each image and write down whether it still looks like the person and whether the garment sits right.", "",
  "| Design | Result | Time | Notes |", "| --- | --- | --- | --- |", ...rows, "",
].join("\n"));
console.log(`\n${after} credits left. Images and report in ${out} (not committed: downloads/ is ignored).`);

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}
