import { expect, it } from "vitest";
import { boardData } from "@/lib/board";
import { db } from "@/lib/db";
import { createDemo, purgeDemos } from "@/lib/demo";
import { enqueueMissing } from "@/lib/engine/queue";
import { acceptPhoto, findInvite, ownGroup, setSharing, withdraw } from "@/lib/groups";
import { appCreditsLeft } from "@/lib/ledger";
import { fairestMix } from "@/lib/mix";
import { decide, issueSheet } from "@/lib/orders";
import { storage } from "@/lib/storage";
import { linkToken } from "@/lib/tokens";
import { ctx, useApp } from "./helpers";

useApp();

const open = async () => {
  const d = await createDemo();
  const group = (await ownGroup(d.organizerId, d.groupId))!;
  return { ...d, group, board: await boardData(group, true) };
};

it("opens a finished board, and every picture it names is in the repo", async () => {
  const { board, groupId } = await open();
  expect(board.demo).toBe(true);
  expect(board.organizer!.missing).toBe(0);
  const rows = await db()<{ k: string; c: string }[]>`select result_storage_key as k, cutout_key as c from render where group_id = ${groupId}`;
  expect(rows).toHaveLength(12);
  for (const r of rows) for (const key of [r.k, r.c]) expect(await storage.get(key), key).toBeTruthy();
  const usable = board.designs.filter((d) => !d.ruledOut).map((d) => d.id);
  const mix = fairestMix(board.members.map((m) => m.id), usable, (m, d) => { const c = board.cells[`${m}:${d}`]; return c?.status === "done" ? (c.says?.verdict ?? "unasked") : null; })!;
  expect(mix.designs).toHaveLength(2);
  expect(mix.against).toEqual([]);
});

it("can't spend a credit and doesn't use up the app's budget", async () => {
  const before = await appCreditsLeft(db());
  const { groupId, board } = await open();
  expect(await appCreditsLeft(db())).toBe(before);
  expect(board.organizer!.credits.available).toBe(0);
  // Even if a preview were missing, the group has nothing to pay for it with.
  const [r] = await db()<{ id: string }[]>`select id from render where group_id = ${groupId} limit 1`;
  await db()`update render set status = 'cancelled' where id = ${r!.id}`;
  await expect(enqueueMissing(groupId, "design", 1)).rejects.toThrow(/left in its budget/);
  expect(ctx.mock.state.tryons.size).toBe(0);
});

it("gives each visitor a separate copy, and deleting a photo there keeps the shipped file", async () => {
  const a = await open(), b = await open();
  await decide(a.groupId, a.organizerId, a.board.designs[0]!.id);
  await issueSheet(a.groupId);
  expect((await ownGroup(b.organizerId, b.groupId))!.status).toBe("rendering");
  const [i] = await db()<{ id: string }[]>`select i.id from invite_token i join member m on m.id = i.member_id where m.group_id = ${b.groupId} order by m.position limit 1`;
  const token = linkToken("invite", i!.id);
  await withdraw(token);
  expect(await storage.get("demo/priya.jpg")).toBeTruthy();
  expect((await findInvite(token))!.has_photo).toBe(false);
  await expect(acceptPhoto(token, { version: "x", agreed: true, bytes: ctx.photo, ip: null, userAgent: null })).rejects.toThrow(/demo/);
});

it("is cleared away after three days, whatever the visitor did with it", async () => {
  const old = await open(), fresh = await open();
  await decide(old.groupId, old.organizerId, old.board.designs[0]!.id, { [old.board.members[1]!.id]: old.board.designs[1]!.id });
  await issueSheet(old.groupId);
  await setSharing(old.groupId, true);
  await db()`update organizer set created_at = now() - interval '4 days' where id = ${old.organizerId}`;
  await purgeDemos();
  expect(await ownGroup(old.organizerId, old.groupId)).toBeNull();
  expect(await ownGroup(fresh.organizerId, fresh.groupId)).not.toBeNull();
  const [real] = await db()`select 1 from organizer where id = ${ctx.organizerId}`;
  expect(real).toBeTruthy();
});
