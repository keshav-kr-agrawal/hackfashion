import sharp from "sharp";
import { UserError } from "./errors";

export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;

export function sniffType(b: Uint8Array): "image/jpeg" | "image/png" | "image/webp" | null {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "image/png";
  const s = (from: number, to: number) => String.fromCharCode(...b.slice(from, to));
  if (s(0, 4) === "RIFF" && s(8, 12) === "WEBP") return "image/webp";
  return null;
}

/**
 * The browser already resizes and re-encodes, but a server can't trust that it did. Doing it
 * again here is what makes "location data is removed" true. sharp drops all metadata by default.
 */
export async function cleanPhoto(input: Uint8Array) {
  if (input.byteLength > MAX_UPLOAD_BYTES) throw new UserError("That image is larger than 4 MB.");
  if (!sniffType(input)) throw new UserError("Use a JPEG or PNG image.");
  let out;
  try {
    out = await sharp(input, { limitInputPixels: 50_000_000 })
      .rotate()
      .resize({ width: 1600, height: 1600, fit: "inside", withoutEnlargement: true })
      .flatten({ background: "#ffffff" })
      .jpeg({ quality: 88 })
      .toBuffer({ resolveWithObject: true });
  } catch {
    throw new UserError("That image couldn't be read. Try another one.");
  }
  if (Math.min(out.info.width, out.info.height) < 256) {
    throw new UserError("That image is too small. Use one at least 256 pixels wide.");
  }
  return { bytes: new Uint8Array(out.data), width: out.info.width, height: out.info.height };
}
