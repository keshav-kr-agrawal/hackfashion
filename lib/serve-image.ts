import sharp from "sharp";
import { sniffType } from "./images";
import { storage } from "./storage";

/**
 * Sends a stored image. The original goes out byte for byte. `?w=` asks for a smaller copy for
 * the board, which keeps the metadata so the "made with AI" label survives the resize.
 */
export async function serveImage(key: string, req: Request, cache: "private" | "public" = "private") {
  const stored = await storage.get(key);
  if (!stored) return new Response("Not found", { status: 404 });
  let bytes = stored;
  let type: string = sniffType(stored) ?? "application/octet-stream";
  const w = Number(new URL(req.url).searchParams.get("w"));
  if (w === 480 || w === 960) {
    bytes = new Uint8Array(await sharp(stored).keepMetadata().resize({ width: w, withoutEnlargement: true }).jpeg({ quality: 82 }).toBuffer());
    type = "image/jpeg";
  }
  return new Response(bytes as BodyInit, {
    headers: { "Content-Type": type, "Cache-Control": `${cache}, max-age=${cache === "public" ? 86400 : 600}` },
  });
}
export const notFound = () => new Response("Not found", { status: 404 });
