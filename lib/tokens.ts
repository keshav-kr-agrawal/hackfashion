import { createHash, createHmac, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { env } from "./env";

export const sha256 = (data: string | Uint8Array) => createHash("sha256").update(data).digest("hex");
export const randomToken = () => randomBytes(32).toString("base64url");

/**
 * Link tokens are derived from the row id and APP_SECRET. The database holds only the hash,
 * yet the organizer can copy the same link again after a refresh.
 */
export function linkToken(kind: "invite" | "board" | "sheet", id: string): string {
  return createHmac("sha256", env.appSecret).update(`${kind}:${id}`).digest("base64url");
}

export function hashPassword(password: string): string {
  const salt = randomBytes(16);
  return `${salt.toString("hex")}:${scryptSync(password.normalize("NFKC"), salt, 64).toString("hex")}`;
}

export function checkPassword(password: string, stored: string): boolean {
  const [salt = "", hash = ""] = stored.split(":");
  const want = Buffer.from(hash, "hex");
  const got = scryptSync(password.normalize("NFKC"), Buffer.from(salt, "hex"), 64);
  return want.length === got.length && timingSafeEqual(want, got);
}

export function sameSecret(a: string, b: string): boolean {
  return timingSafeEqual(createHash("sha256").update(a).digest(), createHash("sha256").update(b).digest());
}
