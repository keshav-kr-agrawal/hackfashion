import { randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import postgres from "postgres";
import sharp from "sharp";
import { afterAll, beforeAll, beforeEach } from "vitest";
import { forgetAccountCredits } from "@/lib/clothsy";
import { consentFor } from "@/lib/consent";
import { closeDb, db } from "@/lib/db";
import { toggleDesign } from "@/lib/designs";
import { Worker } from "@/lib/engine/worker";
import { acceptPhoto, createGroup, listMembers } from "@/lib/groups";
import { migrate } from "@/lib/migrate";
import { hashPassword, linkToken } from "@/lib/tokens";
import { type Mock, startMock } from "./mock-clothsy";

const ADMIN = process.env.TEST_DATABASE_URL ?? "postgres://postgres@127.0.0.1:5432/postgres";

export const ctx = {} as { mock: Mock; organizerId: string; photo: Uint8Array; storageDir: string };

/** A fresh database, storage folder and mock API for this test file. */
export function useApp() {
  const name = `ej_test_${randomUUID().slice(0, 8)}`;
  const admin = postgres(ADMIN, { max: 1, onnotice: () => {} });
  beforeAll(async () => {
    await admin.unsafe(`create database ${name}`);
    ctx.storageDir = await mkdtemp(path.join(tmpdir(), "ej-"));
    const url = new URL(ADMIN);
    url.pathname = `/${name}`;
    Object.assign(process.env, {
      DATABASE_URL: url.toString(), APP_SECRET: "test-secret-".repeat(4), CLOTHSY_API_KEY: "clothsy_live_test",
      STORAGE_DIR: ctx.storageDir, CREDIT_BUDGET: "60", QUEUE_MAX_STARTS_PER_MINUTE: "1000",
      QUEUE_MAX_POLLS_PER_MINUTE: "100000", QUEUE_MAX_UPLOADS_PER_MINUTE: "1000", QUEUE_POLL_MS: "20",
      QUEUE_RETRY_BASE_MS: "5", REPLAY_RENDER_MS: "20", CUTOUTS: "off", APP_BASE_URL: "http://test.local",
    });
    await migrate();
    const [o] = await db()<{ id: string }[]>`
      insert into organizer (email, name, password_hash) values ('ananya@example.com', 'Ananya', ${hashPassword("password1")}) returning id`;
    ctx.organizerId = o!.id;
    ctx.photo = new Uint8Array(await sharp({ create: { width: 600, height: 900, channels: 3, background: "#b98" } }).jpeg().toBuffer());
  });
  beforeEach(async () => {
    await ctx.mock?.close();
    ctx.mock = await startMock(0, { credits: 100 });
    process.env.CLOTHSY_BASE_URL = ctx.mock.url;
    delete process.env.DEMO_MODE;
    forgetAccountCredits();
    await db()`update engine_state set paused = false, reason = null`;
    await db()`update design set status = 'ready'`;
    await db()`delete from clothsy_image`;
    await db()`delete from api_call`;
  });
  afterAll(async () => {
    await ctx.mock?.close();
    await closeDb();
    await admin.unsafe(`drop database if exists ${name} with (force)`);
    await admin.end();
    await rm(ctx.storageDir, { recursive: true, force: true });
  });
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function until(check: () => Promise<boolean>, what: string, ms = 15_000) {
  const end = Date.now() + ms;
  while (!(await check())) {
    if (Date.now() > end) throw new Error(`Timed out waiting for: ${what}`);
    await sleep(25);
  }
}

export async function sendPhoto(memberId: string) {
  const [i] = await db()<{ id: string }[]>`select id from invite_token where member_id = ${memberId} and revoked_at is null`;
  await acceptPhoto(linkToken("invite", i!.id), {
    version: consentFor("en").version, agreed: true, bytes: ctx.photo, ip: "10.0.0.1", userAgent: "test",
  });
  return linkToken("invite", i!.id);
}

/** A group whose members have all sent a photo and whose designs are chosen. */
export async function readyGroup(people: number, designs: number, budget = 20) {
  const groupId = await createGroup(ctx.organizerId, {
    name: "Sangeet", date: "2027-02-01", budget,
    members: Array.from({ length: people }, (_, i) => ({ name: `Person ${i + 1}`, size: "M", phone: "9876543210" })),
  });
  const members = await listMembers(groupId);
  for (const m of members) await sendPhoto(m.id);
  const ds = await db()<{ id: string; title_for_api: string }[]>`select id, title_for_api from design where slug is not null order by slug limit ${designs}`;
  for (const d of ds) await toggleDesign(ctx.organizerId, groupId, d.id, true);
  return { groupId, members, designs: ds };
}

export async function withWorker<T>(fn: (w: Worker) => Promise<T>): Promise<T> {
  const w = new Worker().start();
  try {
    return await fn(w);
  } finally {
    await w.stop();
  }
}

export const idle = (groupId: string) =>
  until(async () => {
    const [r] = await db()`select 1 from render where group_id = ${groupId} and status in ('queued','starting','polling')`;
    return !r;
  }, "the queue to drain");

export const renders = (groupId: string) =>
  db()<{ id: string; status: string; error_code: string | null; idempotency_key: string; epoch: number; member_id: string; design_id: string; result_storage_key: string | null; started_at: Date; queue_position: string; source: string; credits_spent: number }[]>`
    select * from render where group_id = ${groupId} order by queue_position`;
