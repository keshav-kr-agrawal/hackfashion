import sharp from "sharp";

/**
 * Does the preview wear the garment's own colours? The API gives no confidence score and a bad
 * render comes back as a success, so this is the one thing we can measure for ourselves: what share
 * of the cut-out person is close to one of the garment's main colours. It says nothing about shape.
 */
/**
 * Under this, the board says to look again. Tried on catalogue garments pasted onto two figures in
 * three kinds of light: the right garment never scored under 0.16 (48 tries), and a wrong one scored
 * under 0.05 in 31 of 112. It misses most mistakes on purpose, because a false alarm costs trust.
 */
export const LOOKS_OFF = 0.05;

export type Lab = [number, number, number];

export async function mainColours(cut: Uint8Array): Promise<Lab[]> {
  const bins = new Map<string, { n: number; sum: Lab }>();
  const px = await pixels(cut);
  for (const [L, a, b] of px) {
    const key = `${Math.round(L / 14)},${Math.round(a / 10)},${Math.round(b / 10)}`;
    const bin = bins.get(key) ?? { n: 0, sum: [0, 0, 0] };
    bin.n++;
    bin.sum[0] += L; bin.sum[1] += a; bin.sum[2] += b;
    bins.set(key, bin);
  }
  return [...bins.values()].filter((b) => b.n >= px.length * 0.05).map((b) => b.sum.map((v) => v / b.n) as Lab);
}

export async function colourMatch(person: Uint8Array, colours: Lab[]): Promise<number | null> {
  const px = await pixels(person);
  if (!colours.length || px.length < 500) return null;
  const near = px.filter((p) => colours.some((c) => distance(p, c) < 13)).length;
  return near / px.length;
}

/** Lightness counts for less, because the same cloth is darker in a dim room. */
const distance = (p: Lab, c: Lab) => Math.hypot((p[0] - c[0]) * 0.45, p[1] - c[1], p[2] - c[2]);

async function pixels(cut: Uint8Array): Promise<Lab[]> {
  const { data, info } = await sharp(cut).resize({ width: 160, height: 240, fit: "inside" }).ensureAlpha().toColourspace("srgb").raw().toBuffer({ resolveWithObject: true });
  const out: Lab[] = [];
  for (let i = 0; i < data.length; i += info.channels) if (data[i + 3]! > 200) out.push(lab(data[i]!, data[i + 1]!, data[i + 2]!));
  return out;
}

function lab(r8: number, g8: number, b8: number): Lab {
  const lin = (v: number) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  const r = lin(r8), g = lin(g8), b = lin(b8);
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const x = f((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.9505), y = f(0.2126 * r + 0.7152 * g + 0.0722 * b), z = f((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.089);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}
