import { describe, expect, it } from "vitest";
import { accountCredits } from "@/lib/clothsy";
import { db } from "@/lib/db";
import { cancelQueued, enqueueMissing, replayGroup, retryRender } from "@/lib/engine/queue";
import { Worker } from "@/lib/engine/worker";
import { groupCredits } from "@/lib/ledger";
import { listMembers, removeMember } from "@/lib/groups";
import { storage } from "@/lib/storage";
import { ctx, idle, readyGroup, renders, sendPhoto, sleep, until, useApp, withWorker } from "./helpers";

useApp();

describe("the render engine", () => {
  it("completes eighteen renders in order, one start and one credit each", async () => {
    const { groupId, members, designs } = await readyGroup(6, 3);
    expect(await enqueueMissing(groupId, "design", 18)).toBe(18);
    expect(await groupCredits(db(), groupId)).toEqual({ budget: 20, spent: 0, held: 18, available: 2 });
    await withWorker(() => idle(groupId));

    const rows = await renders(groupId);
    expect(rows.every((r) => r.status === "success" && r.result_storage_key)).toBe(true);
    // Design by design, and in the order they were queued.
    expect(rows.map((r) => r.design_id)).toEqual(designs.flatMap((d) => members.map(() => d.id)));
    const started = [...rows].sort((a, b) => +a.started_at - +b.started_at).map((r) => r.id);
    expect(started).toEqual(rows.map((r) => r.id));

    expect(new Set(ctx.mock.state.creates.map((c) => c.key)).size).toBe(18);
    expect(ctx.mock.state.creates).toHaveLength(18);
    expect(ctx.mock.state.credits).toBe(82);
    expect(ctx.mock.state.uploads).toBe(9); // six people and three garments, once each
    expect(await groupCredits(db(), groupId)).toEqual({ budget: 20, spent: 18, held: 0, available: 2 });
    expect((await listMembers(groupId)).every((m) => m.state === "ready")).toBe(true);
    const [calls] = await db()`select count(*)::int as n from api_call where endpoint = 'POST /tryons' and http_status = 202`;
    expect(calls!.n).toBe(18);
  });

  it("retries a 500 with the same key and spends once", async () => {
    const { groupId } = await readyGroup(1, 1);
    ctx.mock.state.nextCreates = [500, 503];
    await enqueueMissing(groupId, "design", 1);
    await withWorker(() => idle(groupId));
    const [r] = await renders(groupId);
    expect(r!.status).toBe("success");
    expect(ctx.mock.state.creates.map((c) => c.key)).toEqual(Array(3).fill(r!.idempotency_key));
    expect(ctx.mock.state.credits).toBe(99);
    expect((await groupCredits(db(), groupId)).spent).toBe(1);
  });

  it("picks up a try-on whose answer was lost, without a second charge", async () => {
    const { groupId } = await readyGroup(1, 1);
    ctx.mock.state.nextCreates = ["accept-then-drop"];
    await enqueueMissing(groupId, "design", 1);
    await withWorker(() => idle(groupId));
    expect((await renders(groupId))[0]!.status).toBe("success");
    expect(ctx.mock.state.tryons.size).toBe(1);
    expect(ctx.mock.state.credits).toBe(99);
  });

  it("holds the credit when it can't tell, and a retry reuses the key", async () => {
    const { groupId } = await readyGroup(1, 1);
    ctx.mock.state.nextCreates = [500, 500, 500, 500, 500];
    await enqueueMissing(groupId, "design", 1);
    await withWorker(async () => {
      await idle(groupId);
      let [r] = await renders(groupId);
      expect(r!.error_code).toBe("START_UNCONFIRMED");
      expect(await groupCredits(db(), groupId)).toMatchObject({ spent: 0, held: 1 });
      await retryRender(groupId, r!.id);
      await idle(groupId);
      const rows = await renders(groupId);
      expect(rows).toHaveLength(1);
      expect(rows[0]!.status).toBe("success");
      expect(new Set(ctx.mock.state.creates.map((c) => c.key)).size).toBe(1);
      expect(await groupCredits(db(), groupId)).toMatchObject({ spent: 1, held: 0 });
    });
  });

  it("marks a refused garment, refunds, and stops trying it", async () => {
    const { groupId, designs } = await readyGroup(3, 2);
    process.env.QUEUE_MAX_STARTS_PER_MINUTE = "1"; // so the rest are still queued when the answer comes
    ctx.mock.state.rejectTitles.set(designs[0]!.title_for_api, "GARMENT_REJECTED");
    await enqueueMissing(groupId, "design", 6);
    await withWorker(async () => {
      await until(async () => (await renders(groupId)).some((r) => r.status === "failed"), "the refusal");
      process.env.QUEUE_MAX_STARTS_PER_MINUTE = "1000";
      await idle(groupId);
    });
    const [d] = await db()`select status from design where id = ${designs[0]!.id}`;
    expect(d!.status).toBe("rejected_by_api");
    expect((await renders(groupId)).map((r) => r.status)).toEqual(["failed", "cancelled", "cancelled", "success", "success", "success"]);
    expect(ctx.mock.state.creates.filter((c) => c.title === designs[0]!.title_for_api)).toHaveLength(1);
    expect(await groupCredits(db(), groupId)).toMatchObject({ spent: 3, held: 0, available: 17 });
    await expect(retryRender(groupId, (await renders(groupId))[0]!.id)).rejects.toThrow(/won't help/);
  });

  it("reopens the link when the photo is refused, and a new photo starts clean", async () => {
    const { groupId, members } = await readyGroup(1, 1);
    ctx.mock.state.nextCreates = [{ status: 422, code: "PERSON_PHOTO_REJECTED" }];
    await enqueueMissing(groupId, "design", 1);
    await withWorker(async () => {
      await idle(groupId);
      expect(await listMembers(groupId)).toMatchObject([{ state: "failed", photo_rejected: true, invite_used_at: null }]);
      await sendPhoto(members[0]!.id);
      expect(await listMembers(groupId)).toMatchObject([{ state: "photo_ready", photo_rejected: false }]);
      await enqueueMissing(groupId, "design", 1);
      await idle(groupId);
    });
    expect((await renders(groupId)).map((r) => r.status)).toEqual(["success"]);
    expect(await groupCredits(db(), groupId)).toMatchObject({ spent: 1, held: 0, available: 19 });
  });

  it("refunds a try-on that fails later, and a retry is a new key", async () => {
    const { groupId, designs } = await readyGroup(1, 1);
    ctx.mock.state.failTitles.add(designs[0]!.title_for_api);
    await enqueueMissing(groupId, "design", 1);
    await withWorker(async () => {
      await idle(groupId);
      expect(await groupCredits(db(), groupId)).toMatchObject({ spent: 0, held: 0, available: 20 });
      ctx.mock.state.failTitles.clear();
      await retryRender(groupId, (await renders(groupId))[0]!.id);
      await idle(groupId);
    });
    const rows = await renders(groupId);
    expect(rows.map((r) => [r.epoch, r.status])).toEqual([[1, "failed"], [2, "success"]]);
    expect(rows[0]!.idempotency_key).not.toBe(rows[1]!.idempotency_key);
    expect(ctx.mock.state.credits).toBe(99);
  });

  it("does not call a result a success until the bytes are stored, and re-copies for free", async () => {
    const { groupId } = await readyGroup(1, 1);
    ctx.mock.state.brokenResults = true;
    await enqueueMissing(groupId, "design", 1);
    await withWorker(async () => {
      await idle(groupId);
      const [r] = await renders(groupId);
      expect(r).toMatchObject({ status: "failed", error_code: "RESULT_COPY_FAILED", result_storage_key: null });
      ctx.mock.state.brokenResults = false;
      await retryRender(groupId, r!.id);
      await idle(groupId);
    });
    const [r] = await renders(groupId);
    expect(r!.status).toBe("success");
    expect(await storage.get(r!.result_storage_key!)).toBeTruthy();
    expect(ctx.mock.state.creates).toHaveLength(1);
    expect(await groupCredits(db(), groupId)).toMatchObject({ spent: 1, held: 0 });
  });

  it("switches itself off when the account runs dry and keeps the queue", async () => {
    const { groupId } = await readyGroup(2, 1);
    await enqueueMissing(groupId, "design", 2);
    ctx.mock.state.credits = 0;
    await withWorker(async () => {
      const paused = async () => (await db()`select paused from engine_state`)[0]!.paused as boolean;
      await until(paused, "the switch");
      await until(async () => (await renders(groupId)).every((r) => r.status === "queued"), "renders back in the queue");
      const sent = ctx.mock.state.creates.length;
      await sleep(600);
      expect(ctx.mock.state.creates).toHaveLength(sent); // off means off
      ctx.mock.state.credits = 5;
      await db()`update engine_state set paused = false`;
      await idle(groupId);
    });
    expect((await renders(groupId)).every((r) => r.status === "success")).toBe(true);
    expect(await groupCredits(db(), groupId)).toMatchObject({ spent: 2, held: 0 });
  });

  it("recovers renders left behind by a crashed worker", async () => {
    const { groupId } = await readyGroup(2, 1);
    ctx.mock.state.renderMs = 1500;
    await enqueueMissing(groupId, "design", 2);
    const crashed = new Worker().start();
    await until(async () => (await renders(groupId)).every((r) => r.status === "polling"), "both to start");
    await crashed.stop();
    await withWorker(() => idle(groupId));
    expect((await renders(groupId)).every((r) => r.status === "success")).toBe(true);
    expect(ctx.mock.state.creates).toHaveLength(2);
    expect(ctx.mock.state.credits).toBe(98);
  });

  it("never starts more than the limit in a minute", async () => {
    const { groupId } = await readyGroup(5, 1);
    process.env.QUEUE_MAX_STARTS_PER_MINUTE = "3";
    try {
      await enqueueMissing(groupId, "design", 5);
      await withWorker(async () => {
        await until(async () => (await renders(groupId)).filter((r) => r.status === "success").length === 3, "three");
        await sleep(800);
      });
      expect(ctx.mock.state.creates).toHaveLength(3);
      expect((await renders(groupId)).map((r) => r.status)).toEqual(["success", "success", "success", "queued", "queued"]);
      expect(await cancelQueued(groupId)).toBe(2);
      expect(await groupCredits(db(), groupId)).toMatchObject({ spent: 3, held: 0, available: 17 });
    } finally {
      process.env.QUEUE_MAX_STARTS_PER_MINUTE = "1000";
    }
  });

  it("refuses to queue past the group budget, the app budget or the live balance", async () => {
    const { groupId } = await readyGroup(3, 2, 5);
    await expect(enqueueMissing(groupId, "design", 6)).rejects.toThrow(/group has 5 left/);
    await expect(enqueueMissing(groupId, "design", 4)).rejects.toThrow(/now 6 credits/);
    const big = await readyGroup(3, 2, 20);
    ctx.mock.state.credits = 4;
    await accountCredits(0);
    await expect(enqueueMissing(big.groupId, "design", 6)).rejects.toThrow(/Clothsy account has 4 free/);
    process.env.CREDIT_BUDGET = "1";
    await expect(enqueueMissing(big.groupId, "design", 6)).rejects.toThrow(/left overall/);
    process.env.CREDIT_BUDGET = "60";
    expect(await renders(big.groupId)).toHaveLength(0);
    expect(ctx.mock.state.creates).toHaveLength(0);
  });

  it("replays stored renders in demo mode with no API call and no credit", async () => {
    const { groupId } = await readyGroup(2, 2);
    await enqueueMissing(groupId, "design", 4);
    await withWorker(() => idle(groupId));
    const calls = async () => (await db()`select count(*)::int as n from api_call`)[0]!.n as number;
    const before = await calls();
    process.env.DEMO_MODE = "true";
    await expect(enqueueMissing(groupId, "design", 0)).rejects.toThrow(/Demo mode/);
    for (let i = 0; i < 2; i++) {
      expect(await replayGroup(groupId)).toBe(4);
      await withWorker(() => idle(groupId));
    }
    const rows = await renders(groupId);
    expect(rows.filter((r) => r.source === "replay" && r.status === "success")).toHaveLength(4);
    expect(await calls()).toBe(before);
    expect(await groupCredits(db(), groupId)).toMatchObject({ spent: 4, held: 0, available: 16 });
  });

  it("discards a preview that lands after its member was removed", async () => {
    const { groupId, members } = await readyGroup(1, 1);
    ctx.mock.state.renderMs = 700;
    await enqueueMissing(groupId, "design", 1);
    await withWorker(async () => {
      await until(async () => (await renders(groupId))[0]?.status === "polling", "the start");
      const [r] = await renders(groupId);
      await removeMember(groupId, members[0]!.id);
      await sleep(1200);
      expect(await storage.get(`results/${groupId}/${r!.id}.jpeg`)).toBeNull();
    });
    expect(await renders(groupId)).toHaveLength(0);
    // Clothsy finished it, so it was paid for.
    expect(await groupCredits(db(), groupId)).toMatchObject({ spent: 1, held: 0 });
  });
});
