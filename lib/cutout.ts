import { existsSync } from "node:fs";
import path from "node:path";
import type { InferenceSession } from "onnxruntime-node";
import sharp from "sharp";

/**
 * Cuts the person out of a preview, so everyone can stand on one floor against one background.
 * Runs here on the server with a small matting model (ORMBG, fetched by scripts/fetch-model.ts): the previews
 * are sent nowhere else to do it.
 */
const SIDE = 1024; // the only size the model takes
const MODEL = path.join(process.cwd(), "models/ormbg.onnx");
const IDLE_MS = 60_000;
/**
 * How much of the shape may be neither in nor out. Measured on 8 portrait photos and 9 paintings:
 * good cut-outs came to 0.02 to 0.11, see-through or broken ones to 0.42 and up. A ghost in the
 * group picture is worse than a gap, so anything in between is refused.
 */
const MAX_UNSURE = 0.2;

/** Off when the model was not fetched or CUTOUTS=off. The board then shows plain previews side by side. */
export const cutoutsOn = () => process.env.CUTOUTS !== "off" && existsSync(MODEL);

let session: Promise<InferenceSession> | undefined;
let idle: NodeJS.Timeout | undefined;
async function load() {
  const ort = await import("onnxruntime-node");
  session ??= ort.InferenceSession.create(MODEL, {
    intraOpNumThreads: 2, enableCpuMemArena: false, // a small server has more need of the memory
  }).catch((e) => {
    session = undefined;
    throw e;
  });
  // The model holds a few hundred MB. Give it back when the board is done.
  clearTimeout(idle);
  idle = setTimeout(() => {
    const old = session;
    session = undefined;
    void line.then(() => old).then((s) => s?.release()).catch(() => {});
  }, IDLE_MS);
  idle.unref();
  return { ort, session: await session };
}

export interface Cutout { bytes: Uint8Array; /** The picture stops before their feet do. */ cropped: boolean }

/** One at a time. A board of eighteen would otherwise load eighteen into memory together. */
let line: Promise<unknown> = Promise.resolve();
export function cutOut(image: Uint8Array): Promise<Cutout | null> {
  const next = line.then(() => run(image));
  line = next.catch(() => {});
  return next;
}

/** A WebP trimmed to the person, or null when no one person can be told from the background. */
async function run(image: Uint8Array): Promise<Cutout | null> {
  const { ort, session } = await load();
  const meta = await sharp(image).metadata();
  const w = SIDE, h = SIDE;

  const rgb = await sharp(image).flatten({ background: "#fff" }).resize(w, h, { fit: "fill" }).toColourspace("srgb").removeAlpha().raw().toBuffer();
  const input = new Float32Array(3 * w * h);
  for (let i = 0; i < w * h; i++) for (let c = 0; c < 3; c++) input[c * w * h + i] = rgb[i * 3 + c]! / 255;
  const out = await session.run({ [session.inputNames[0]!]: new ort.Tensor("float32", input, [1, 3, h, w]) });
  const matte = out[session.outputNames[0]!]!.data as Float32Array;

  const alpha = keepLargest(matte, w, h);
  if (!alpha) return null;

  const bw = Math.min(meta.width, 900);
  const bh = Math.round((bw / meta.width) * meta.height);
  const mask = await sharp(alpha.mask, { raw: { width: w, height: h, channels: 1 } }).resize(bw, bh, { fit: "fill", kernel: "cubic" }).toColourspace("b-w").raw().toBuffer();
  const colour = await sharp(image).flatten({ background: "#fff" }).resize(bw, bh).toColourspace("srgb").removeAlpha().raw().toBuffer();
  clearEdge(colour, mask, bw, bh);
  const rgba = Buffer.alloc(bw * bh * 4);
  for (let i = 0; i < bw * bh; i++) {
    rgba[i * 4] = colour[i * 3]!;
    rgba[i * 4 + 1] = colour[i * 3 + 1]!;
    rgba[i * 4 + 2] = colour[i * 3 + 2]!;
    rgba[i * 4 + 3] = mask[i]!;
  }
  const fx = bw / w, fy = bh / h;
  const left = Math.floor(alpha.x0 * fx), top = Math.floor(alpha.y0 * fy);
  const bytes = new Uint8Array(
    await sharp(rgba, { raw: { width: bw, height: bh, channels: 4 } })
      .extract({ left, top, width: Math.min(bw - left, Math.ceil((alpha.x1 - alpha.x0 + 1) * fx)), height: Math.min(bh - top, Math.ceil((alpha.y1 - alpha.y0 + 1) * fy)) })
      // The same label Clothsy puts in its files, because this is still an AI-made image.
      .withXmp(AI_LABEL)
      .webp({ quality: 86 })
      .toBuffer(),
  );
  // Reaching the bottom edge is not enough: many full-length pictures end right at the shoes.
  const tall = ((alpha.y1 - alpha.y0) * fy) / ((alpha.x1 - alpha.x0) * fx);
  return { bytes, cropped: alpha.y1 >= h * 0.985 && tall < 2.1 };
}

/**
 * The outermost pixels are part person, part wall, which shows as a pale line round hands and sleeves
 * once the wall is gone. Each is compared with the nearest pixel that is surely person and the nearest
 * that is surely wall, to work out how much of it is wall, and that much is taken away.
 */
function clearEdge(colour: Buffer, mask: Buffer, w: number, h: number) {
  const BAND = 3, REACH = 9;
  const solid = (x: number, y: number) => x < 0 || y < 0 || x >= w || y >= h || mask[y * w + x]! > 245; // the picture's own edge is not an outline
  const person = new Uint8Array(w * h), wall = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let all = solid(x, y);
    for (let d = 1; all && d <= BAND; d++) all = solid(x - d, y) && solid(x + d, y) && solid(x, y - d) && solid(x, y + d);
    person[y * w + x] = Number(all);
    wall[y * w + x] = Number(mask[y * w + x]! < 8);
  }
  const span = 2 * REACH + 1;
  const near = Array.from({ length: span * span }, (_, i) => [(i % span) - REACH, ((i / span) | 0) - REACH] as const)
    .sort((a, b) => Math.hypot(...a) - Math.hypot(...b));
  const nearest = (set: Uint8Array, x: number, y: number) => {
    for (const [dx, dy] of near) if (x + dx >= 0 && x + dx < w && y + dy >= 0 && y + dy < h && set[(y + dy) * w + x + dx]) return (y + dy) * w + x + dx;
    return -1;
  };
  const was = Buffer.from(colour);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    if (person[i] || !mask[i]) continue;
    const p = nearest(person, x, y), q = nearest(wall, x, y);
    if (p < 0 || q < 0) continue; // a strand of hair, too thin to have an inside
    let along = 0, apart = 0;
    for (let c = 0; c < 3; c++) {
      const d = was[p * 3 + c]! - was[q * 3 + c]!;
      along += (was[i * 3 + c]! - was[q * 3 + c]!) * d;
      apart += d * d;
    }
    if (apart < 1600) continue; // skin or cloth the colour of the wall: nothing to measure
    const share = Math.min(1, Math.max(0, along / apart));
    mask[i] = Math.min(mask[i]!, Math.round(Math.min(1, Math.max(0, (share - 0.15) / 0.65)) * 255));
    for (let c = 0; c < 3; c++) {
      const own = (was[i * 3 + c]! - (1 - share) * was[q * 3 + c]!) / Math.max(share, 0.35);
      colour[i * 3 + c] = Math.min(255, Math.max(0, Math.round(share > 0.35 ? own : was[p * 3 + c]!)));
    }
  }
}

/** Drops specks and stray objects the model half-believed in: only the biggest solid shape stays. */
function keepLargest(matte: Float32Array, w: number, h: number) {
  const label = new Int32Array(w * h);
  const sizes = [0];
  const stack: number[] = [];
  for (let s = 0; s < w * h; s++) {
    if (label[s] || matte[s]! < 0.5) continue;
    const id = sizes.length;
    let n = 0;
    label[s] = id;
    stack.push(s);
    while (stack.length) {
      const p = stack.pop()!;
      n++;
      const x = p % w;
      for (const q of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w]) {
        if (q >= 0 && q < w * h && !label[q] && matte[q]! >= 0.5) { label[q] = id; stack.push(q); }
      }
    }
    sizes.push(n);
  }
  const best = sizes.reduce((a, n, i) => (n > sizes[a]! ? i : a), 0);
  const share = sizes[best]! / (w * h);
  if (share < 0.04 || share > 0.92) return null;
  let unsure = 0;
  for (const v of matte) if (v > 0.15 && v < 0.85) unsure++;
  if (unsure / sizes[best]! > MAX_UNSURE) return null;

  const mask = Buffer.alloc(w * h);
  let x0 = w, y0 = h, x1 = 0, y1 = 0;
  for (let i = 0; i < w * h; i++) {
    if (matte[i]! < 0.04) continue;
    const x = i % w, y = (i / w) | 0;
    // Soft edge pixels belong to the shape if it is within three pixels.
    let near = label[i] === best;
    for (let d = 1; !near && d <= 3; d++) {
      near = (x >= d && label[i - d] === best) || (x + d < w && label[i + d] === best) ||
        (y >= d && label[i - d * w] === best) || (y + d < h && label[i + d * w] === best);
    }
    if (!near) continue;
    // Steeper than the model's own edge, so a solid body stays solid and only the outline is soft.
    mask[i] = Math.round(Math.min(1, Math.max(0, (matte[i]! - 0.08) / 0.7)) * 255);
    if (matte[i]! > 0.3) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  }
  return { mask, x0, y0, x1, y1 };
}

const AI_LABEL = `<?xpacket begin="" id="W5M0MpCehiHzreSzNTczkc9d"?><x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description rdf:about="" xmlns:Iptc4xmpExt="http://iptc.org/std/Iptc4xmpExt/2008-02-29/" xmlns:dc="http://purl.org/dc/elements/1.1/"><Iptc4xmpExt:DigitalSourceType>http://cv.iptc.org/newscodes/digitalsourcetype/compositeWithTrainedAlgorithmicMedia</Iptc4xmpExt:DigitalSourceType><dc:description><rdf:Alt><rdf:li xml:lang="x-default">AI-generated virtual try-on preview, background removed. Fit, colour and drape may differ from the real garment.</rdf:li></rdf:Alt></dc:description></rdf:Description></rdf:RDF></x:xmpmeta><?xpacket end="w"?>`;
