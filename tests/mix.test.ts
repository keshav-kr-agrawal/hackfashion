import { readFile } from "node:fs/promises";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { colourMatch, LOOKS_OFF, mainColours } from "@/lib/colour";
import { db } from "@/lib/db";
import { enqueueMissing } from "@/lib/engine/queue";
import { findInvite, ownPreviews, removeMember } from "@/lib/groups";
import { fairestMix, type Feeling } from "@/lib/mix";
import { currentDecision, decide, findSheet, issueSheet, sheetToken } from "@/lib/orders";
import { linkToken } from "@/lib/tokens";
import { ctx, idle, readyGroup, useApp, withWorker } from "./helpers";

const from = (table: Record<string, Record<string, Feeling>>) => (p: string, d: string) => table[p]?.[d] ?? null;

describe("the fairest mix", () => {
  it("keeps one design when nobody minds it, even if another got a no", () => {
    const m = fairestMix(["a", "b"], ["X", "Y"], from({ a: { X: "no", Y: "unasked" }, b: { X: "yes", Y: "unasked" } }))!;
    expect(m).toMatchObject({ designs: ["Y"], against: [], wear: { a: "Y", b: "Y" } });
  });
  it("splits only as far as it must when every design has a no", () => {
    const feel = from({ a: { X: "no", Y: "yes", Z: "yes" }, b: { X: "yes", Y: "no", Z: "yes" }, c: { X: "yes", Y: "yes", Z: "no" }, d: { X: "yes", Y: "unasked", Z: "unasked" } });
    const m = fairestMix(["a", "b", "c", "d"], ["X", "Y", "Z"], feel)!;
    expect(m.against).toEqual([]);
    expect(m.designs).toHaveLength(2);
    expect(m.designs[0]).toBe("X"); // the biggest group is as big as it can be
    expect(Object.values(m.wear).filter((d) => d === "X")).toHaveLength(3);
  });
  it("says so when somebody said no to everything, and leaves out people with no preview", () => {
    const m = fairestMix(["a", "b", "c"], ["X", "Y"], from({ a: { X: "no", Y: "no" }, b: { X: "yes", Y: "yes" } }))!;
    expect(m.against).toEqual(["a"]);
    expect(m.designs).toHaveLength(1);
    expect(m.wear).not.toHaveProperty("c");
    expect(fairestMix(["c"], ["X"], () => null)).toBeNull();
  });
});

describe("choosing a mix", () => {
  useApp();
  it("puts each person's own design on the order, and takes it off with them", async () => {
    const { groupId, members, designs } = await readyGroup(3, 2);
    const [x, y] = designs.map((d) => d.id) as [string, string];
    const last = members[2]!.id;
    await enqueueMissing(groupId, "design", 6);
    await withWorker(() => idle(groupId));
    // Nobody can be put in something they were never shown in.
    const [off] = await db()<{ id: string }[]>`select id from design where id <> all(${[x, y]}::uuid[]) limit 1`;
    await expect(decide(groupId, ctx.organizerId, x, { [last]: off!.id })).rejects.toThrow(/changed/);
    await decide(groupId, ctx.organizerId, x, { [members[0]!.id]: x, [last]: y });
    expect((await currentDecision(groupId))!).toMatchObject({ design_id: x, wear: { [last]: y } });

    const sheet = (await findSheet(sheetToken(await issueSheet(groupId))))!.snapshot;
    expect(sheet.designs.map((d) => d.id)).toEqual([x, y]);
    const line = sheet.members.find((m) => m.memberId === last)!;
    expect(line.designId).toBe(y);
    const [r] = await db()`select design_id from render where id = ${line.renderId}`;
    expect(r!.design_id).toBe(y);

    const [i] = await db()<{ id: string }[]>`select id from invite_token where member_id = ${last} and revoked_at is null`;
    const own = await ownPreviews((await findInvite(linkToken("invite", i!.id)))!);
    expect(own.filter((p) => p.chosen).map((p) => p.designId)).toEqual([y]);

    await removeMember(groupId, last);
    expect((await currentDecision(groupId))!.wear).toEqual({});
  });
});

describe("the colour check", () => {
  const cloth = (hex: string) => sharp({ create: { width: 160, height: 240, channels: 4, background: hex } }).png().toBuffer().then((b) => new Uint8Array(b));
  it("knows the garment's colour in a darker room, and notices when it isn't there", async () => {
    const pink = await mainColours(await cloth("#c2185b"));
    expect(await colourMatch(await cloth("#a3154d"), pink)).toBeGreaterThan(0.9);
    expect(await colourMatch(await cloth("#1d5a43"), pink)).toBeLessThan(LOOKS_OFF);
    expect(await colourMatch(await cloth("#1d5a43"), [])).toBeNull();
    expect((await mainColours(await readFile("catalogue/marigold-dress.jpg"))).length).toBeGreaterThan(0);
  });
});
