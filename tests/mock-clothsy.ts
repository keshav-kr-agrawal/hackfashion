import { randomUUID } from "node:crypto";
import { createServer, type IncomingMessage } from "node:http";
import type { AddressInfo } from "node:net";
import sharp from "sharp";

/**
 * A stand-in for the Clothsy API, for tests and offline UI work. It follows the documented
 * contract: ids, status codes, idempotency, one credit per finished try-on, refunds. It does not
 * do try-on. Results are flat cards stamped MOCK, so nobody can mistake one for a real render.
 */
export interface MockOptions {
  renderMs?: number; credits?: number; enforceLimits?: boolean;
  /** Returns the picture to answer with, in place of the stamped card. */
  picture?: (t: { title: string; person: string }) => Promise<Uint8Array>;
}

interface TryOn { id: string; key: string; title: string; person: string; readyAt: number; fail: boolean; charged: boolean }

export async function startMock(port = 0, opts: MockOptions = {}) {
  const state = {
    credits: opts.credits ?? 20,
    /** Answer the next POST /tryons with these, in order. "accept-then-drop" starts it and cuts the line. */
    nextCreates: [] as (number | { status: number; code: string } | "accept-then-drop")[],
    /** A title containing one of these gets that code. */
    rejectTitles: new Map<string, string>(),
    rejectImages: new Set<string>(),
    failTitles: new Set<string>(),
    brokenResults: false,
    renderMs: opts.renderMs ?? 50,
    creates: [] as { key: string; title: string; at: number; replayed: boolean }[],
    uploads: 0,
    polls: 0,
    tryons: new Map<string, TryOn>(),
  };
  const byKey = new Map<string, TryOn>();
  const images = new Set<string>();
  const startTimes: number[] = [];

  const body = async (req: IncomingMessage) => {
    const parts: Buffer[] = [];
    for await (const c of req) parts.push(c as Buffer);
    return Buffer.concat(parts);
  };

  const server = createServer(async (req, res) => {
    const send = (status: number, data: unknown, headers: Record<string, string> = {}) => {
      res.writeHead(status, { "Content-Type": "application/json", ...headers }).end(JSON.stringify(data));
    };
    const err = (status: number, code: string) => send(status, { error: code, code });
    const url = req.url ?? "";
    if (url.startsWith("/i/")) {
      if (state.brokenResults) return err(500, "INTERNAL_ERROR");
      const t = state.tryons.get(url.slice(3));
      if (opts.picture && t) return void res.writeHead(200, { "Content-Type": "image/jpeg" }).end(await opts.picture(t));
      const hue = [...(t?.title ?? "")].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 360, 7);
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="800"><rect width="600" height="800" fill="hsl(${hue} 30% 82%)"/>
        <circle cx="300" cy="190" r="70" fill="hsl(${hue} 20% 60%)"/><path d="M190 300h220l70 420H120z" fill="hsl(${hue} 45% 45%)"/>
        <text x="300" y="560" font-family="sans-serif" font-size="64" font-weight="700" fill="#fff" text-anchor="middle">MOCK</text></svg>`;
      const jpg = await sharp(Buffer.from(svg)).jpeg().toBuffer();
      return void res.writeHead(200, { "Content-Type": "image/jpeg" }).end(jpg);
    }
    if (!/^Bearer clothsy_live_/.test(req.headers.authorization ?? "")) return err(401, "INVALID_API_KEY");
    if (req.method === "GET" && url === "/api/v1/account") return send(200, { credits: state.credits, scope: "account" });
    if (req.method === "POST" && url === "/api/v1/images") {
      await body(req);
      state.uploads++;
      const id = `img_${randomUUID()}`;
      images.add(id);
      return send(201, { id, expiresAt: new Date(Date.now() + 24 * 3600_000).toISOString() });
    }
    if (req.method === "POST" && url === "/api/v1/tryons") {
      const b = JSON.parse((await body(req)).toString());
      const key = String(req.headers["idempotency-key"] ?? "");
      if (!/^[A-Za-z0-9_-]{8,128}$/.test(key)) return err(400, "MISSING_IDEMPOTENCY_KEY");
      if (b.consent !== true) return err(403, "CONSENT_REQUIRED");
      const seen = byKey.get(key);
      state.creates.push({ key, title: b.title, at: Date.now(), replayed: !!seen });
      if (opts.enforceLimits) {
        while (startTimes[0] && startTimes[0] < Date.now() - 60_000) startTimes.shift();
        if (startTimes.length >= 12) return send(429, { error: "slow down", code: "RATE_LIMITED" }, { "Retry-After": "5" });
        startTimes.push(Date.now());
      }
      const forced = state.nextCreates.shift();
      if (typeof forced === "number") return err(forced, forced === 502 ? "START_FAILED" : "INTERNAL_ERROR");
      if (typeof forced === "object") return err(forced.status, forced.code);
      if (seen) return send(202, { id: seen.id, status: "pending", pollUrl: `/api/v1/tryons/${seen.id}` });
      if (!images.has(b.personImageId) || !images.has(b.garmentImageId)) return err(400, "INVALID_IMAGE_ID");
      for (const [word, code] of state.rejectTitles) if (b.title.includes(word)) return err(422, code);
      if (state.credits < 1) return err(402, "INSUFFICIENT_CREDITS");
      state.credits--;
      const t: TryOn = { id: randomUUID(), key, title: b.title, person: b.personImageId, readyAt: Date.now() + state.renderMs, charged: true,
        fail: [...state.failTitles].some((w) => b.title.includes(w)) };
      state.tryons.set(t.id, t);
      byKey.set(key, t);
      if (forced === "accept-then-drop") return void req.socket.destroy();
      return send(202, { id: t.id, status: "pending", pollUrl: `/api/v1/tryons/${t.id}` });
    }
    const m = /^\/api\/v1\/tryons\/([\w-]+)$/.exec(url);
    if (req.method === "GET" && m) {
      state.polls++;
      const t = state.tryons.get(m[1]!);
      if (!t) return err(404, "NOT_FOUND");
      if (Date.now() < t.readyAt) return send(200, { id: t.id, status: "pending", resultUrl: null });
      if (t.fail) {
        if (t.charged) { t.charged = false; state.credits++; }
        return send(200, { id: t.id, status: "failed", resultUrl: null, message: "That try-on did not finish. Your credit has been returned." });
      }
      const { port: p } = server.address() as AddressInfo;
      return send(200, { id: t.id, status: "success", resultUrl: `http://127.0.0.1:${p}/i/${t.id}` });
    }
    err(404, "NOT_FOUND");
  });
  await new Promise<void>((r) => server.listen(port, "127.0.0.1", r));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/v1`;
  return { url, state, close: () => new Promise((r) => { server.closeAllConnections(); server.close(r); }) };
}
export type Mock = Awaited<ReturnType<typeof startMock>>;
