import "server-only";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { db } from "./db";
import { createDemo } from "./demo";
import { env } from "./env";
import { UserError } from "./errors";
import { createOrganizer } from "./organizers";
import { checkPassword, hashPassword, randomToken, sameSecret, sha256 } from "./tokens";

const COOKIE = "ej_session";
const DAYS = 30;

export interface Organizer { id: string; email: string; name: string; is_admin: boolean; is_demo: boolean }

export const currentOrganizer = cache(async (): Promise<Organizer | null> => {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const [o] = await db()<Organizer[]>`
    select o.id, o.email, o.name, o.is_admin, o.is_demo from session s join organizer o on o.id = s.organizer_id
    where s.token_hash = ${sha256(token)} and s.expires_at > now()`;
  return o ?? null;
});

export async function requireOrganizer(): Promise<Organizer> {
  return (await currentOrganizer()) ?? redirect("/login");
}

async function openSession(organizerId: string) {
  const token = randomToken();
  await db()`insert into session (token_hash, organizer_id, expires_at)
             values (${sha256(token)}, ${organizerId}, now() + ${DAYS} * interval '1 day')`;
  (await cookies()).set(COOKIE, token, {
    httpOnly: true, sameSite: "lax", secure: env.baseUrl.startsWith("https:"), path: "/", maxAge: DAYS * 86400,
  });
}

/** In memory, per process. Enough to make guessing passwords slow on a single instance. */
const attempts = new Map<string, number[]>();
export function throttle(key: string, max: number, windowMs: number) {
  const now = Date.now();
  const recent = (attempts.get(key) ?? []).filter((t) => t > now - windowMs);
  if (recent.length >= max) throw new UserError("Too many tries. Wait a few minutes.");
  recent.push(now);
  attempts.set(key, recent);
  if (attempts.size > 5000) for (const [k, v] of attempts) if (v.at(-1)! < now - windowMs) attempts.delete(k);
}

export async function clientIp(): Promise<string | null> {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip");
}

const DUMMY = hashPassword(randomToken());

export async function signIn(email: string, password: string) {
  const key = email.trim().toLowerCase();
  throttle(`in:${key}`, 10, 15 * 60_000);
  throttle(`in-ip:${await clientIp()}`, 40, 15 * 60_000);
  const [o] = await db()<{ id: string; password_hash: string }[]>`select id, password_hash from organizer where email = ${key}`;
  // Always do the slow check, so the answer takes as long for an unknown email.
  if (!checkPassword(password, o?.password_hash ?? DUMMY) || !o) throw new UserError("That email and password don't match.");
  await openSession(o.id);
}

/** Every render spends the app's own credits, so a hosted copy only takes sign-ups with the code. */
export const signupMode = (): "open" | "code" | "closed" =>
  env.signupCode ? "code" : process.env.NODE_ENV === "production" ? "closed" : "open";

export async function signUp(input: { email: string; name: string; password: string; code: string }) {
  throttle(`up:${await clientIp()}`, 10, 60 * 60_000);
  const mode = signupMode();
  if (mode === "closed") throw new UserError("New accounts are closed on this copy.");
  if (mode === "code" && !sameSecret(input.code.trim(), env.signupCode!)) throw new UserError("That access code isn't right.");
  const id = await createOrganizer(input.email, input.name, input.password, false);
  await openSession(id);
}

/** Signs a visitor in to a copy of the demo that only they can see. */
export async function openDemo(): Promise<string> {
  throttle(`demo:${await clientIp()}`, 30, 60 * 60_000);
  const { organizerId, groupId } = await createDemo();
  await openSession(organizerId);
  return groupId;
}

export async function signOut() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await db()`delete from session where token_hash = ${sha256(token)}`;
  jar.delete(COOKIE);
}
