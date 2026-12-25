import { randomUUID } from "node:crypto";
import { ClothsyError, ConnectionError, TryOnFailedError, type TryOn } from "clothsy-ai";
import { callClothsy, EnginePaused, forgetAccountCredits, retryAfterMs, setPaused } from "../clothsy";
import { RETENTION_DAYS } from "../consent";
import { colourMatch, type Lab, mainColours } from "../colour";
import { type Cutout, cutOut, cutoutsOn } from "../cutout";
import { db, lock, LOCK, type Tx, tx } from "../db";
import { env } from "../env";
import { sniffType } from "../images";
import { settle } from "../ledger";
import { purgeExpired } from "../retention";
import { storage } from "../storage";
import { cancelWhere, refreshMember } from "./queue";

const STALE = "30 seconds";
const HEARTBEAT_MS = 5000;
const MAX_IN_FLIGHT = 24;
const CREATE_ATTEMPTS = 5;
const GIVE_UP_MS = 15 * 60_000;
const MAX_RESULT_BYTES = 20 * 1024 * 1024;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

interface Job {
  id: string; group_id: string; member_id: string; design_id: string; photo_id: string | null;
  source: "api" | "replay"; replay_of: string | null; idempotency_key: string; clothsy_tryon_id: string | null;
  started_at: Date | null; title_for_api: string; garment_storage_key: string; photo_key: string | null;
}

/** Another worker took this render, or it was deleted. Stop quietly: the new owner carries on. */
class LostClaim extends Error {}

/** A finished answer about a render: it failed, and this is what happens to its credit. */
class RenderFailure extends Error {
  constructor(readonly code: string, message: string, readonly credit: "refund" | "spend" | "hold") {
    super(message);
  }
}

/**
 * Drains the render table. All state is in Postgres, so a crash or a redeploy loses nothing: the
 * claim goes stale and the next worker picks the render up where it was, with the same key.
 */
export class Worker {
  readonly id = `w-${randomUUID()}`;
  private running = new Map<string, Promise<void>>();
  /** Claimed renders that have not started at Clothsy yet. They still need a start slot. */
  private unstarted = new Set<string>();
  private uploads = new Map<string, Promise<string>>();
  private loop: Promise<void> | null = null;
  private stopping = false;
  private lastBeat = 0;
  private lastPurge = 0;
  private cutting: Promise<void> | null = null;

  start() {
    this.loop ??= this.run();
    return this;
  }

  /** Hands every claim back at once, so the next process does not wait for them to go stale. */
  async stop() {
    this.stopping = true;
    await this.loop;
    await db()`update queue_claim set heartbeat_at = 'epoch' where worker_id = ${this.id}`;
  }

  private async run() {
    while (!this.stopping) {
      try {
        await this.tick();
      } catch (e) {
        console.error("[worker] tick failed", e);
        await sleep(2000);
      }
      await sleep(250);
    }
  }

  async tick() {
    const now = Date.now();
    if (now - this.lastBeat > HEARTBEAT_MS) {
      this.lastBeat = now;
      // Only what is still being worked on. A render whose task died must be allowed to go stale.
      await db()`update queue_claim set heartbeat_at = now()
                 where worker_id = ${this.id} and render_id = any(${[...this.running.keys()]}::uuid[])`;
      await this.recoverStale();
    }
    if (now - this.lastPurge > 60 * 60_000) {
      this.lastPurge = now;
      await purgeExpired();
    }
    if (!this.cutting && cutoutsOn()) {
      this.cutting = this.cutNext()
        .catch((e) => console.error("[worker] cutout failed", e))
        .finally(() => { this.cutting = null; });
    }
    while (!this.stopping && this.running.size < MAX_IN_FLIGHT) {
      const id = await this.claimNext();
      if (!id) break;
      this.launch(id);
    }
  }

  /** Cuts out one finished preview. Runs beside the queue, and never holds up or fails a render. */
  private async cutNext() {
    const [r] = await db()<{ id: string; group_id: string; result_storage_key: string; garment: string }[]>`
      select r.id, r.group_id, r.result_storage_key, d.garment_storage_key as garment from render r join design d on d.id = r.design_id
      where r.status = 'success' and r.source = 'api' and r.cutout_state is null order by r.finished_at limit 1`;
    if (!r) return;
    let cut: Cutout | null = null;
    let match: number | null = null;
    try {
      const bytes = await storage.get(r.result_storage_key);
      cut = bytes && (await cutOut(bytes));
      if (cut) match = await colourMatch(cut.bytes, await this.garmentColours(r.garment));
    } catch (e) {
      console.error(`[worker] could not cut out ${r.id}`, e);
    }
    const key = cut && `results/${r.group_id}/${r.id}.cut.webp`;
    if (cut && key) await storage.put(key, cut.bytes, "image/webp");
    const saved = await db()`
      update render set cutout_state = ${cut ? (cut.cropped ? "cropped" : "ready") : "none"}, cutout_key = ${key}, colour_match = ${match}
      where id = ${r.id} and status = 'success' returning 1`;
    if (!saved.length && key) await storage.delete(key); // removed while we were cutting
  }

  private colours = new Map<string, Lab[]>();
  private async garmentColours(key: string): Promise<Lab[]> {
    let c = this.colours.get(key);
    if (!c) {
      const bytes = await storage.get(key);
      const cut = bytes && (await cutOut(bytes));
      // A garment that can't be told from its background gives no colours, so nothing is flagged.
      this.colours.set(key, (c = cut ? await mainColours(cut.bytes) : []));
    }
    return c;
  }

  private async recoverStale() {
    const rows = await db()<{ render_id: string }[]>`
      update queue_claim set worker_id = ${this.id}, claimed_at = now(), heartbeat_at = now()
      where heartbeat_at < now() - ${STALE}::interval returning render_id`;
    for (const r of rows) this.launch(r.render_id);
  }

  private async claimNext(): Promise<string | null> {
    return tx(async (t) => {
      await lock(t, LOCK.slots);
      // Claim only what can start now, so "queued" on the board means queued.
      const [s] = await t<{ paused: boolean; starts: number; replays: number }[]>`
        select paused,
          (select count(*)::int from api_call where endpoint = 'POST /tryons'
             and created_at > now() - interval '61 seconds') as starts,
          (select count(*)::int from render where source = 'replay'
             and started_at > now() - ${env.replayMs / 5} * interval '1 millisecond') as replays
        from engine_state`;
      const room = !s!.paused && !env.demoMode && s!.starts + this.unstarted.size < env.maxStartsPerMinute;
      const [r] = await t<{ id: string; source: string }[]>`
        select id, source from render r where status = 'queued'
          and ((source = 'api' and ${room}) or (source = 'replay' and ${s!.replays === 0}))
          and not exists (select 1 from queue_claim q where q.render_id = r.id)
        order by queue_position limit 1 for update skip locked`;
      if (!r) return null;
      await t`insert into queue_claim (render_id, worker_id) values (${r.id}, ${this.id})`;
      await t`update render set status = 'starting', started_at = now() where id = ${r.id}`;
      return r.id;
    });
  }

  private launch(id: string) {
    if (this.running.has(id)) return;
    this.unstarted.add(id);
    const p = this.process(id)
      .catch((e) => {
        // Not an answer about the render, so leave the claim to go stale and be tried again.
        if (!(e instanceof LostClaim)) console.error(`[worker] render ${id}`, e);
      })
      .finally(() => {
        this.running.delete(id);
        this.unstarted.delete(id);
      });
    this.running.set(id, p);
  }

  private async process(id: string) {
    const [job] = await db()<Job[]>`
      select r.*, d.title_for_api, d.garment_storage_key, p.storage_key as photo_key
      from render r join design d on d.id = r.design_id left join photo p on p.id = r.photo_id
      join queue_claim q on q.render_id = r.id and q.worker_id = ${this.id}
      where r.id = ${id}`;
    if (!job) throw new LostClaim();
    try {
      if (job.source === "replay") return await this.replay(job);
      const tryOnId = job.clothsy_tryon_id ?? (await this.create(job));
      this.unstarted.delete(id);
      const done = await this.poll(job, tryOnId);
      await this.succeed(job, await this.copyResult(job, done.resultUrl!));
    } catch (e) {
      if (e instanceof EnginePaused) await this.putBack(job);
      else if (e instanceof RenderFailure) await this.fail(job, e);
      else if (!(e instanceof LostClaim) && job.started_at && Date.now() - +job.started_at > GIVE_UP_MS) {
        // Our own fault, and it keeps happening. Don't hold the cell and the credit forever.
        console.error(`[worker] giving up on render ${id}`, e);
        await this.fail(job, new RenderFailure("START_UNCONFIRMED", "Something went wrong on our side.", "hold"));
      } else throw e;
    }
  }

  // --- the Clothsy side -------------------------------------------------------------------

  /** Starts the try-on, retrying with the same key. Returns the try-on id, already stored. */
  private async create(job: Job): Promise<string> {
    let ambiguous = false;
    let reuploaded = false;
    for (let attempt = 1; ; attempt++) {
      if (this.stopping) throw new LostClaim();
      try {
        const person = await this.imageId("photo", job.photo_id, job.photo_key);
        const garment = await this.imageId("design", job.design_id, job.garment_storage_key);
        await this.own(job, (t) => t`update render set attempts = attempts + 1 where id = ${job.id}`);
        const started = await callClothsy("POST /tryons", job.id, (c) =>
          c.tryons.create({
            person: { imageId: person },
            garment: { imageId: garment },
            title: job.title_for_api,
            consent: true, // render.consent_event_id is not null: the member's own agreement is on record
            idempotencyKey: job.idempotency_key,
          }),
        );
        await this.own(job, (t) => t`
          update render set status = 'polling', clothsy_tryon_id = ${started.id} where id = ${job.id}`);
        return started.id;
      } catch (e) {
        if (!(e instanceof ClothsyError)) throw e;
        const status = e.status ?? 0;
        // No answer, or a 500: Clothsy may have started it. Only the same key can find out.
        if (e instanceof ConnectionError || status === 500 || status === 504) ambiguous = true;

        if (e.code === "INVALID_API_KEY" || e.code === "MISSING_API_KEY" || e.code === "INSUFFICIENT_CREDITS") {
          // Nothing is wrong with this render. Stop everything and keep it in the queue.
          await setPaused(true, e.code === "INSUFFICIENT_CREDITS"
            ? "The Clothsy account has no credits left."
            : "Clothsy refused the API key.");
          forgetAccountCredits();
          throw new EnginePaused(e.code);
        }
        if (e.code === "INVALID_IMAGE_ID" && !reuploaded) {
          reuploaded = true;
          await db()`delete from clothsy_image where photo_id = ${job.photo_id} or design_id = ${job.design_id}`;
          continue;
        }
        const retryable = e instanceof ConnectionError || status === 429 || status >= 500;
        if (!retryable) throw new RenderFailure(e.code, e.message, ambiguous ? "hold" : "refund");
        if (attempt >= CREATE_ATTEMPTS) {
          throw ambiguous
            ? new RenderFailure("START_UNCONFIRMED", e.message, "hold")
            : new RenderFailure(e.code, e.message, "refund");
        }
        await sleep(retryAfterMs(e) ?? env.retryBaseMs * 2 ** (attempt - 1));
      }
    }
  }

  private async poll(job: Job, tryOnId: string): Promise<TryOn> {
    const deadline = Date.now() + env.renderDeadlineMs;
    let gap = env.pollMs;
    for (;;) {
      if (this.stopping) throw new LostClaim();
      await sleep(gap);
      let t: TryOn;
      try {
        t = await callClothsy("GET /tryons/{id}", job.id, (c) => c.tryons.retrieve(tryOnId));
      } catch (e) {
        if (!(e instanceof ClothsyError)) throw e;
        if (e.status === 404) throw new RenderFailure("NOT_FOUND", e.message, "refund");
        if (e.code === "INVALID_API_KEY") await setPaused(true, "Clothsy refused the API key.");
        // A failed poll says nothing about the try-on. Keep asking until the deadline.
        if (Date.now() > deadline) throw new RenderFailure("TRYON_TIMEOUT", e.message, "hold");
        gap = Math.max(retryAfterMs(e) ?? 5000, env.pollMs);
        continue;
      }
      if (t.status === "success" && t.resultUrl) return t;
      if (t.status === "failed") {
        const e = new TryOnFailedError(t.message || "The try-on did not finish.", t.id);
        throw new RenderFailure("TRYON_FAILED", e.message, "refund");
      }
      if (Date.now() > deadline) throw new RenderFailure("TRYON_TIMEOUT", "No result in time.", "hold");
      // Share the per-minute poll allowance between everything in flight.
      gap = Math.max(env.pollMs, (this.running.size * 60_000) / env.maxPollsPerMinute);
    }
  }

  /** The URL dies in 24 hours. Keep the bytes exactly as sent: re-encoding would strip the AI label. */
  private async copyResult(job: Job, url: string): Promise<{ key: string; type: string }> {
    let last = "";
    for (let attempt = 0; attempt < 3; attempt++) {
      if (attempt) await sleep(env.retryBaseMs * 2 ** attempt);
      try {
        const res = await fetch(url, { signal: AbortSignal.timeout(30_000) });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const bytes = new Uint8Array(await res.arrayBuffer());
        const type = sniffType(bytes);
        if (!type || bytes.byteLength > MAX_RESULT_BYTES) throw new Error("not a usable image");
        const key = `results/${job.group_id}/${job.id}.${type.slice(6)}`;
        await storage.put(key, bytes, type);
        return { key, type };
      } catch (e) {
        last = e instanceof Error ? e.message : String(e);
      }
    }
    throw new RenderFailure("RESULT_COPY_FAILED", last, "spend");
  }

  /** One upload per image per 24 hours, shared by every render that needs it. */
  private imageId(kind: "photo" | "design", ownerId: string | null, key: string | null): Promise<string> {
    if (!ownerId || !key) throw new RenderFailure("PHOTO_REMOVED", "The photo was removed.", "refund");
    const slot = `${kind}:${ownerId}`;
    const pending = this.uploads.get(slot);
    if (pending) return pending;
    const p = this.uploadOnce(kind, ownerId, key).finally(() => this.uploads.delete(slot));
    this.uploads.set(slot, p);
    return p;
  }

  private async uploadOnce(kind: "photo" | "design", ownerId: string, key: string): Promise<string> {
    const col = kind === "photo" ? "photo_id" : "design_id";
    const [hit] = await db()<{ clothsy_image_id: string }[]>`
      select clothsy_image_id from clothsy_image where ${db()(col)} = ${ownerId}
        and expires_at > now() + interval '10 minutes' order by expires_at desc limit 1`;
    if (hit) return hit.clothsy_image_id;
    const bytes = await storage.get(key);
    if (!bytes) throw new RenderFailure("PHOTO_REMOVED", "The image is no longer stored.", "refund");
    const up = await callClothsy("POST /images", null, (c) => c.images.upload(bytes, { filename: "photo.jpg" }));
    await db()`insert into clothsy_image (${db()(col)}, clothsy_image_id, expires_at)
               select ${ownerId}, ${up.id}, ${up.expiresAt}
               where exists (select 1 from ${db()(kind)} where id = ${ownerId})`;
    return up.id;
  }

  private async replay(job: Job) {
    await this.own(job, (t) => t`update render set status = 'polling' where id = ${job.id}`);
    await sleep(env.replayMs);
    const [src] = await db()<{ result_storage_key: string | null; result_type: string }[]>`
      select result_storage_key, result_type from render where id = ${job.replay_of}`;
    if (!src?.result_storage_key) throw new RenderFailure("NO_RECORDING", "Nothing stored to replay.", "refund");
    await this.succeed(job, { key: src.result_storage_key, type: src.result_type });
  }

  // --- the database side ------------------------------------------------------------------

  /** Runs a write only while this worker holds the claim. */
  private own<T>(job: Job, write: (t: Tx) => Promise<T>): Promise<T> {
    return tx(async (t) => {
      const [c] = await t`
        select 1 from queue_claim where render_id = ${job.id} and worker_id = ${this.id} for update`;
      if (!c) throw new LostClaim();
      return write(t);
    });
  }

  private finish(job: Job, write: (t: Tx) => Promise<void>): Promise<void> {
    return tx(async (t) => {
      await lock(t, LOCK.ledger);
      const [c] = await t`delete from queue_claim where render_id = ${job.id} and worker_id = ${this.id} returning 1`;
      if (!c) throw new LostClaim();
      await write(t);
      await refreshMember(t, job.member_id);
    });
  }

  private async succeed(job: Job, result: { key: string; type: string }) {
    try {
      await this.finish(job, async (t) => {
        await t`
          update render r set status = 'success', result_storage_key = ${result.key}, result_type = ${result.type},
            error_code = null, error_message = null, finished_at = now(),
            delete_after = coalesce((select delete_after from render where id = r.replay_of),
                                    now() + ${RETENTION_DAYS} * interval '1 day')
          where id = ${job.id}`;
        if (job.source === "api") await settle(t, job.group_id, job.id, "spend");
      });
    } catch (e) {
      // The member was removed while this was rendering. Her preview must not outlive her row.
      if (e instanceof LostClaim && job.source === "api") {
        const [row] = await db()`select 1 from render where id = ${job.id}`;
        if (!row) await storage.delete(result.key);
      }
      throw e;
    }
    if (job.source === "api") forgetAccountCredits();
  }

  private fail(job: Job, f: RenderFailure) {
    return this.finish(job, async (t) => {
      await t`update render set status = 'failed', error_code = ${f.code}, error_message = ${f.message},
              finished_at = now() where id = ${job.id}`;
      if (job.source === "api" && f.credit !== "hold") await settle(t, job.group_id, job.id, f.credit);

      if (f.code === "GARMENT_REJECTED") {
        await t`update design set status = 'rejected_by_api' where id = ${job.design_id}`;
        await cancelWhere(t, t`design_id = ${job.design_id}`, "This design isn't available for try-on.");
      }
      if (f.code === "PERSON_PHOTO_REJECTED") {
        await cancelWhere(t, t`member_id = ${job.member_id}`, "This photo can't be used.");
        // Reopen her link so she can send another photo without a new one.
        await t`update invite_token set used_at = null where member_id = ${job.member_id} and revoked_at is null`;
      }
    });
  }

  private putBack(job: Job) {
    return this.finish(job, async (t) => {
      await t`update render set status = 'queued', started_at = null where id = ${job.id}`;
    });
  }
}
