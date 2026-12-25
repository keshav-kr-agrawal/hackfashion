import { readdir } from "node:fs/promises";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { consentFor } from "@/lib/consent";
import { db, tx } from "@/lib/db";
import { enqueueMissing } from "@/lib/engine/queue";
import {
  acceptPhoto, boardUrl, createGroup, findInvite, findSharedGroup, listMembers, ownGroup, reissueInvite, removeMember,
  setSharing, withdraw,
} from "@/lib/groups";
import { currentDecision, decide, findSheet, issueSheet, latestSheet, sheetToken } from "@/lib/orders";
import { purgeExpired } from "@/lib/retention";
import { storage } from "@/lib/storage";
import { linkToken } from "@/lib/tokens";
import { ctx, idle, readyGroup, renders, sendPhoto, useApp, withWorker } from "./helpers";

useApp();

const files = async () => (await readdir(ctx.storageDir, { recursive: true, withFileTypes: true })).filter((f) => f.isFile()).length;

async function rendered(people = 2, designs = 1) {
  const g = await readyGroup(people, designs);
  await enqueueMissing(g.groupId, "design", people * designs);
  await withWorker(() => idle(g.groupId));
  return g;
}

describe("consent and photos", () => {
  it("records the exact wording, and refuses a photo without it", async () => {
    const groupId = await createGroup(ctx.organizerId, { name: "G", date: null, budget: 5, members: [{ name: "Meera" }] });
    const [m] = await listMembers(groupId);
    const token = linkToken("invite", m!.invite_id!);
    const base = { version: consentFor("en").version, bytes: ctx.photo, ip: "1.2.3.4", userAgent: "ua" };
    await expect(acceptPhoto(token, { ...base, agreed: false })).rejects.toThrow(/Tick the box/);
    await expect(acceptPhoto(token, { ...base, agreed: true, version: "old" })).rejects.toThrow(/changed/);
    await expect(acceptPhoto(token, { ...base, agreed: true, bytes: new TextEncoder().encode("<svg/>") })).rejects.toThrow(/JPEG or PNG/);
    expect(await db()`select 1 from photo where member_id = ${m!.id}`).toHaveLength(0);
    expect(await db()`select 1 from consent_event where member_id = ${m!.id}`).toHaveLength(0);

    await acceptPhoto(token, { ...base, agreed: true });
    const [c] = await db()`select * from consent_event where member_id = ${m!.id}`;
    expect(c).toMatchObject({ version: consentFor("en").version, wording: consentFor("en").wording, ip: "1.2.3.4", user_agent: "ua" });
    // One use. The database never holds the token itself.
    await expect(acceptPhoto(token, { ...base, agreed: true })).rejects.toThrow(/already used/);
    const [i] = await db()`select token_hash from invite_token where member_id = ${m!.id}`;
    expect(i!.token_hash).not.toBe(token);
  });

  it("strips location data on the server", async () => {
    const groupId = await createGroup(ctx.organizerId, { name: "G", date: null, budget: 5, members: [{ name: "Meera" }] });
    const [m] = await listMembers(groupId);
    const tagged = await sharp(ctx.photo).withExif({ IFD0: { Copyright: "secret" }, IFD3: { GPSLatitude: "22/1 34/1 0/1" } }).jpeg().toBuffer();
    expect((await sharp(tagged).metadata()).exif).toBeTruthy();
    await acceptPhoto(linkToken("invite", m!.invite_id!), { version: consentFor("en").version, agreed: true, bytes: new Uint8Array(tagged), ip: null, userAgent: null });
    const [p] = await db()`select storage_key from photo where member_id = ${m!.id}`;
    expect((await sharp((await storage.get(p!.storage_key))!).metadata()).exif).toBeUndefined();
  });

  it("can't edit a published consent text, or queue a render with no reserved credit", async () => {
    await expect(db()`update consent_text set wording = 'x'`).rejects.toThrow(/append only/);
    const { groupId, members, designs } = await readyGroup(1, 1);
    const [c] = await db()`select id from consent_event where member_id = ${members[0]!.id}`;
    await expect(tx((t) => t`insert into render (group_id, member_id, design_id, consent_event_id, idempotency_key)
      values (${groupId}, ${members[0]!.id}, ${designs[0]!.id}, ${c!.id}, 'no-credit-key')`)).rejects.toThrow(/no reserved credit/);
  });

  it("kills the old link when a new one is made", async () => {
    const groupId = await createGroup(ctx.organizerId, { name: "G", date: null, budget: 5, members: [{ name: "Meera" }] });
    const [before] = await listMembers(groupId);
    await reissueInvite(groupId, before!.id);
    const [after] = await listMembers(groupId);
    expect(await findInvite(linkToken("invite", before!.invite_id!))).toBeNull();
    expect(await findInvite(linkToken("invite", after!.invite_id!))).toBeTruthy();
    expect(await findInvite("nonsense")).toBeNull();
  });
});

describe("deletion", () => {
  it("removing a member deletes her photo and previews and keeps the consent record", async () => {
    const start = await files();
    const { groupId, members, designs } = await rendered();
    await decide(groupId, ctx.organizerId, designs[0]!.id);
    await issueSheet(groupId);
    expect(await files()).toBe(start + 4);
    await removeMember(groupId, members[0]!.id);
    expect(await files()).toBe(start + 2);
    expect(await db()`select 1 from render where member_id = ${members[0]!.id}`).toHaveLength(0);
    expect(await db()`select 1 from photo where member_id = ${members[0]!.id}`).toHaveLength(0);
    expect(await db()`select 1 from clothsy_image where photo_id is not null`).toHaveLength(1);
    const [row] = await db()`select display_name, phone, state from member where id = ${members[0]!.id}`;
    expect(row).toEqual({ display_name: "Removed", phone: null, state: "removed" });
    const [c] = await db()`select withdrawn_at from consent_event where member_id = ${members[0]!.id}`;
    expect(c!.withdrawn_at).toBeTruthy();
    expect((await latestSheet(groupId))!.snapshot.members.map((m) => m.name)).toEqual(["Person 2"]);
  });

  it("lets a member withdraw with her own link, even after it expired", async () => {
    const { groupId, members } = await rendered(1);
    const [i] = await db()`select id from invite_token where member_id = ${members[0]!.id} and revoked_at is null`;
    await db()`update invite_token set expires_at = now() - interval '1 day' where id = ${i!.id}`;
    await withdraw(linkToken("invite", i!.id));
    expect(await renders(groupId)).toHaveLength(0);
    expect(await listMembers(groupId)).toMatchObject([{ state: "invited", has_photo: false, display_name: "Person 1" }]);
    await expect(sendPhoto(members[0]!.id)).rejects.toThrow(/expired/);
  });

  it("purges photos and previews at the end of the window", async () => {
    const { groupId } = await rendered(1);
    const before = await files();
    await db()`update photo set created_at = now() - interval '31 days', delete_after = now() - interval '1 day'
               where member_id in (select id from member where group_id = ${groupId})`;
    await db()`update render set delete_after = now() - interval '1 day' where group_id = ${groupId}`;
    await purgeExpired();
    expect(await files()).toBe(before - 2);
    expect((await renders(groupId))[0]).toMatchObject({ status: "expired", result_storage_key: null });
    await expect(db()`insert into photo (member_id, consent_event_id, storage_key, width, height, bytes, sha256, delete_after)
      select member_id, consent_event_id, 'x', 1, 1, 1, 'x', now() + interval '36 days' from render where group_id = ${groupId}`).rejects.toThrow(/check/);
  });
});

describe("sharing and orders", () => {
  it("keeps groups private and revokes board links for good", async () => {
    const { groupId } = await readyGroup(1, 1);
    expect(await ownGroup("00000000-0000-0000-0000-000000000000", groupId)).toBeNull();
    const url = async () => boardUrl((await ownGroup(ctx.organizerId, groupId))!);
    expect(await url()).toBeNull();
    await setSharing(groupId, true);
    const token = (await url())!.split("/b/")[1]!;
    expect((await findSharedGroup(token))?.id).toBe(groupId);
    expect(await findSharedGroup(`${groupId}.guess`)).toBeNull();
    await setSharing(groupId, false);
    await setSharing(groupId, true);
    expect(await findSharedGroup(token)).toBeNull();
  });

  it("freezes the order when it is issued, with no phone number in it", async () => {
    const { groupId, members, designs } = await rendered(2, 1);
    await expect(issueSheet(groupId)).rejects.toThrow(/Choose a design/);
    await decide(groupId, ctx.organizerId, designs[0]!.id);
    expect((await currentDecision(groupId))!.design_id).toBe(designs[0]!.id);
    const id = await issueSheet(groupId);
    await db()`update member set size_label = 'XL' where id = ${members[0]!.id}`;
    const sheet = await findSheet(sheetToken(id));
    expect(sheet!.snapshot.members[0]).toMatchObject({ name: "Person 1", size: "M" });
    expect(JSON.stringify(sheet!.snapshot)).not.toContain("9876543210");
    const second = await issueSheet(groupId);
    expect(await findSheet(sheetToken(id))).toBeNull();
    expect((await findSheet(sheetToken(second)))!.version).toBe(2);
  });
});
