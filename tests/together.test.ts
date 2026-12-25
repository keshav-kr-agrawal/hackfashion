import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import sharp from "sharp";
import { afterEach, describe, expect, it } from "vitest";
import { GET as getRender } from "@/app/api/img/render/[id]/route";
import { boardData } from "@/lib/board";
import { cutOut } from "@/lib/cutout";
import { db } from "@/lib/db";
import { ruleOut } from "@/lib/designs";
import { enqueueMissing } from "@/lib/engine/queue";
import { removeMember, findInvite, ownGroup, ownPreviews, react } from "@/lib/groups";
import { groupCredits } from "@/lib/ledger";
import { storage } from "@/lib/storage";
import { linkToken } from "@/lib/tokens";
import { ctx, idle, readyGroup, renders, until, useApp, withWorker } from "./helpers";
import { startMock } from "./mock-clothsy";

useApp();
const HAS_MODEL = existsSync("models/ormbg.onnx");
afterEach(() => { process.env.CUTOUTS = "off"; });

const tokenOf = async (memberId: string) => {
  const [i] = await db()<{ id: string }[]>`select id from invite_token where member_id = ${memberId} and revoked_at is null`;
  return linkToken("invite", i!.id);
};
const board = async (groupId: string, organizer: boolean) => boardData((await ownGroup(ctx.organizerId, groupId))!, organizer);

describe("trying on a few people first", () => {
  it("queues only the people picked, and the rest afterwards", async () => {
    const { groupId, members } = await readyGroup(4, 3);
    const two = members.slice(0, 2).map((m) => m.id);
    await expect(enqueueMissing(groupId, "design", 12, two)).rejects.toThrow(/now 6 credits/);
    expect(await enqueueMissing(groupId, "design", 6, two)).toBe(6);
    expect(new Set((await renders(groupId)).map((r) => r.member_id))).toEqual(new Set(two));
    const b = await board(groupId, true);
    expect(b.organizer!.missingBy).toEqual({ [members[2]!.id]: 3, [members[3]!.id]: 3 });
  });

  it("gives back the credits of a ruled-out design and never queues it again", async () => {
    const { groupId, designs } = await readyGroup(3, 2);
    await enqueueMissing(groupId, "design", 6);
    await ruleOut(groupId, designs[1]!.id, true);
    expect(await groupCredits(db(), groupId)).toMatchObject({ available: 17 });
    expect((await board(groupId, true)).organizer!.missing).toBe(0);
    await ruleOut(groupId, designs[1]!.id, false);
    expect((await board(groupId, true)).organizer!.missing).toBe(3);
  });
});

describe("what a wearer says", () => {
  it("reaches the organizer and never the shared board", async () => {
    const { groupId, members, designs } = await readyGroup(2, 1);
    const token = await tokenOf(members[0]!.id);
    await expect(react(token, designs[0]!.id, "no", "")).rejects.toThrow(/isn't here/);
    await enqueueMissing(groupId, "design", 2);
    await withWorker(() => idle(groupId));
    await react(token, designs[0]!.id, "no", "Too short for me");
    const key = `${members[0]!.id}:${designs[0]!.id}`;
    expect((await board(groupId, true)).cells[key]!.says).toEqual({ verdict: "no", note: "Too short for me" });
    expect(JSON.stringify(await board(groupId, false))).not.toContain("Too short");
    expect((await board(groupId, false)).cells[key]!.says).toBeUndefined();
  });

  it("lets a member's link open their own preview and nobody else's", async () => {
    const { groupId, members } = await readyGroup(2, 1);
    await enqueueMissing(groupId, "design", 2);
    await withWorker(() => idle(groupId));
    const token = await tokenOf(members[0]!.id);
    const mine = await ownPreviews((await findInvite(token))!);
    expect(mine).toHaveLength(1);
    const theirs = (await renders(groupId)).find((r) => r.member_id === members[1]!.id)!;
    const get = (id: string) => getRender(new Request(`http://test.local/api/img/render/${id}?m=${token}`), { params: Promise.resolve({ id }) });
    expect((await get(mine[0]!.renderId)).status).toBe(200);
    // Not signed in either, so the only thing that could have let it through is the link.
    const other = await get(theirs.id).then((r) => r.status, () => "refused");
    expect(other).not.toBe(200);
  });
});

describe.skipIf(!HAS_MODEL)("the group picture", () => {
  it("cuts a figure out of a plain background", async () => {
    const cut = (await cutOut(await readFile("catalogue/rani-mirror-dress.jpg")))!;
    const { channels, data, info } = await sharp(cut.bytes).raw().toBuffer({ resolveWithObject: true }).then((o) => ({ ...o, channels: o.info.channels }));
    expect(channels).toBe(4);
    const alpha = (x: number, y: number) => data[(Math.floor(y * info.height) * info.width + Math.floor(x * info.width)) * 4 + 3]!;
    expect(alpha(0.5, 0.5)).toBeGreaterThan(240);
    expect(alpha(0.01, 0.99)).toBeLessThan(30);
    expect((await sharp(cut.bytes).metadata()).xmp?.toString()).toContain("lgorithmicMedia");
  }, 60_000);

  it("cuts out finished previews, serves them, and deletes them with the person", async () => {
    // Oldest first, so clear what earlier tests left waiting.
    await db()`update render set cutout_state = 'none' where cutout_state is null`;
    process.env.CUTOUTS = "on";
    await ctx.mock.close();
    ctx.mock = await startMock(0, { credits: 10, picture: () => readFile("catalogue/rani-mirror-dress.jpg") });
    process.env.CLOTHSY_BASE_URL = ctx.mock.url;
    const { groupId, members, designs } = await readyGroup(1, 1);
    await enqueueMissing(groupId, "design", 1);
    const cut = async () => (await db()<{ id: string; cutout_state: string | null; cutout_key: string | null }[]>`select * from render where group_id = ${groupId}`)[0]!;
    await withWorker(() => until(async () => (await cut()).cutout_state !== null, "the cut-out", 50_000));
    const r = await cut();
    expect(r.cutout_state).toBe("ready");
    expect((await board(groupId, false)).cells[`${members[0]!.id}:${designs[0]!.id}`]!.cut).toBe("ready");
    const token = await tokenOf(members[0]!.id);
    const res = await getRender(new Request(`http://test.local/api/img/render/${r.id}?cut&m=${token}`), { params: Promise.resolve({ id: r.id }) });
    expect(res.headers.get("content-type")).toBe("image/webp");
    await react(token, designs[0]!.id, "yes", "");
    await removeMember(groupId, members[0]!.id);
    expect(await storage.get(r.cutout_key!)).toBeNull();
    expect(await db()`select 1 from reaction where member_id = ${members[0]!.id}`).toHaveLength(0);
  }, 90_000);
});
