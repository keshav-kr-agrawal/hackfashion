import { Clothsy, ClothsyError, RateLimitError } from "clothsy-ai";
import { db, lock, LOCK, tx } from "./db";
import { env } from "./env";

/**
 * Every call to Clothsy goes through `callClothsy`. It waits for room under the rate limit,
 * checks the hard switch, and leaves an api_call row whatever happens.
 *
 * The SDK builds and parses the requests. Its own retries are switched off, because each
 * attempt has to pass the switch, count against the limit and be logged. The engine retries.
 */
export type Endpoint = "POST /tryons" | "GET /tryons/{id}" | "POST /images" | "GET /account";

/** The hard switch is on, or this is demo mode. Nothing was sent. */
export class EnginePaused extends Error {}

const limits: Record<Endpoint, () => number> = {
  "POST /tryons": () => env.maxStartsPerMinute,
  "GET /tryons/{id}": () => env.maxPollsPerMinute,
  "POST /images": () => env.maxUploadsPerMinute,
  "GET /account": () => 20,
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Takes one slot in the last-minute window by inserting the api_call row. The count and the
 * insert share a lock, so the limit holds across processes. Returns ms to wait when full.
 */
async function takeSlot(endpoint: Endpoint, renderId: string | null): Promise<{ id: string } | { wait: number }> {
  return tx(async (t) => {
    await lock(t, LOCK.slots);
    if (endpoint === "POST /tryons" || endpoint === "POST /images") {
      const [s] = await t<{ paused: boolean }[]>`select paused from engine_state`;
      if (s!.paused) throw new EnginePaused("Spending is switched off.");
    }
    const [w] = await t<{ n: number; wait: number }[]>`
      select count(*)::int as n,
             coalesce(ceil(extract(epoch from min(created_at) + interval '61 seconds' - now()) * 1000), 0)::int as wait
      from api_call where endpoint = ${endpoint} and created_at > now() - interval '61 seconds'`;
    if (w!.n >= limits[endpoint]()) return { wait: Math.max(100, w!.wait) };
    const [row] = await t<{ id: string }[]>`
      insert into api_call (endpoint, render_id)
      values (${endpoint}, (select id from render where id = ${renderId})) returning id`;
    return { id: row!.id };
  });
}

export async function callClothsy<T>(
  endpoint: Endpoint,
  renderId: string | null,
  fn: (client: Clothsy) => Promise<T>,
): Promise<T> {
  if (env.demoMode) throw new EnginePaused("Demo mode makes no API calls.");
  if (!env.clothsyKey) throw new ClothsyError("CLOTHSY_API_KEY is not set.", { code: "MISSING_API_KEY" });

  let slot = await takeSlot(endpoint, renderId);
  while ("wait" in slot) {
    await sleep(Math.min(slot.wait, 2000));
    slot = await takeSlot(endpoint, renderId);
  }

  let status = 0;
  const client = new Clothsy({
    apiKey: env.clothsyKey,
    baseUrl: env.clothsyBaseUrl,
    maxRetries: 0,
    timeoutMs: 70_000,
    fetch: async (input, init) => {
      const res = await fetch(input, init);
      status = res.status;
      return res;
    },
  });
  const t0 = Date.now();
  let code: string | null = null;
  try {
    return await fn(client);
  } catch (e) {
    code = e instanceof ClothsyError ? e.code : "UNKNOWN";
    throw e;
  } finally {
    await db()`update api_call set http_status = ${status}, code = ${code}, latency_ms = ${Date.now() - t0}
               where id = ${slot.id}`;
  }
}

export function retryAfterMs(e: unknown): number | null {
  return e instanceof RateLimitError && e.retryAfter !== undefined ? e.retryAfter * 1000 : null;
}

const cache = globalThis as unknown as { __ejCredits?: { at: number; value: number | null } };

/** Credits left on the Clothsy account, at most a minute old. Null when it can't be read. */
export async function accountCredits(maxAgeMs = 60_000): Promise<number | null> {
  if (env.demoMode || !env.clothsyKey) return null;
  const c = cache.__ejCredits;
  if (c && Date.now() - c.at < maxAgeMs) return c.value;
  const value = await callClothsy("GET /account", null, (x) => x.account.credits()).catch(() => null);
  cache.__ejCredits = { at: Date.now(), value };
  return value;
}
export function forgetAccountCredits() {
  cache.__ejCredits = undefined;
}

export async function setPaused(paused: boolean, reason: string | null) {
  await db()`update engine_state set paused = ${paused}, reason = ${paused ? reason : null}, changed_at = now()`;
}
