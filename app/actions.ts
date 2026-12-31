"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { openDemo, requireOrganizer, signIn, signOut, signUp } from "@/lib/auth";
import { setPaused } from "@/lib/clothsy";
import { ruleOut, toggleDesign, uploadDesign } from "@/lib/designs";
import { cancelQueued, enqueueMissing, type QueueOrder, replayGroup, retryRender } from "@/lib/engine/queue";
import { UserError } from "@/lib/errors";
import {
  addMember, createGroup, isUuid, type NewMember, ownGroup, raiseBudget, react, reissueInvite, removeMember, setSharing, updateMember, withdraw,
} from "@/lib/groups";
import { decide, issueSheet, reopen } from "@/lib/orders";

export type Result = { error?: string; ok?: string };

/** Turns a message meant for the person into a result. Anything else is logged, not shown. */
async function run(fn: () => Promise<string | void>): Promise<Result> {
  try {
    return { ok: (await fn()) ?? "" };
  } catch (e) {
    if (e instanceof UserError) return { error: e.message };
    if (e instanceof Error && "digest" in e && String(e.digest).startsWith("NEXT_")) throw e; // redirect
    console.error("[action]", e);
    return { error: "Something went wrong. Try again." };
  }
}

const NOT_IN_DEMO = "That's switched off in the demo. Everything you can do with previews that already exist works.";

/** Runs an action on a group this organizer owns, then refreshes its pages. The demo refuses anything not marked for it. */
async function onGroup(groupId: string, fn: (organizerId: string) => Promise<string | void>, inDemo = false): Promise<Result> {
  const me = await requireOrganizer();
  return run(async () => {
    if (me.is_demo && !inDemo) throw new UserError(NOT_IN_DEMO);
    if (!(await ownGroup(me.id, groupId))) throw new UserError("That group doesn't exist.");
    const out = await fn(me.id);
    revalidatePath(`/groups/${groupId}`, "layout");
    return out;
  });
}
const uuid = (s: string) => {
  if (!isUuid(s)) throw new UserError("Something went wrong. Reload the page.");
  return s;
};
const text = (f: FormData, k: string) => String(f.get(k) ?? "");

export async function signInAction(_: Result, f: FormData): Promise<Result> {
  const r = await run(() => signIn(text(f, "email"), text(f, "password")));
  return r.error ? r : redirect("/groups");
}
export async function signUpAction(_: Result, f: FormData): Promise<Result> {
  const r = await run(() => signUp({ email: text(f, "email"), name: text(f, "name"), password: text(f, "password"), code: text(f, "code") }));
  return r.error ? r : redirect("/groups/new");
}
export async function openDemoAction(): Promise<Result> {
  const r = await run(() => openDemo());
  return r.error ? r : redirect(`/groups/${r.ok}`);
}
export async function signOutAction() {
  await signOut();
  redirect("/");
}

export async function createGroupAction(_: Result, f: FormData): Promise<Result> {
  const me = await requireOrganizer();
  if (me.is_demo) return { error: NOT_IN_DEMO };
  const names = f.getAll("memberName").map(String);
  const sizes = f.getAll("memberSize").map(String);
  const phones = f.getAll("memberPhone").map(String);
  const members: NewMember[] = names.map((name, i) => ({ name, size: sizes[i], phone: phones[i] })).filter((m) => m.name.trim());
  const r = await run(() => createGroup(me.id, { name: text(f, "name"), date: text(f, "date") || null, budget: Number(text(f, "budget")), members }));
  return r.error ? r : redirect(`/groups/${r.ok}/people`);
}
export const addMemberAction = async (g: string, m: NewMember) => onGroup(g, async () => void (await addMember(g, m)));
export const updateMemberAction = async (g: string, id: string, m: NewMember) => onGroup(g, () => updateMember(g, uuid(id), m));
export const removeMemberAction = async (g: string, id: string) => onGroup(g, () => removeMember(g, uuid(id)));
export const reissueInviteAction = async (g: string, id: string) => onGroup(g, () => reissueInvite(g, uuid(id)));
export const toggleDesignAction = async (g: string, id: string, on: boolean) => onGroup(g, (me) => toggleDesign(me, g, uuid(id), on));

export async function uploadDesignAction(g: string, _: Result, f: FormData): Promise<Result> {
  return onGroup(g, async (me) => {
    const file = f.get("garment");
    if (!(file instanceof File) || file.size === 0) throw new UserError("Choose a garment image.");
    const price = text(f, "price").trim();
    if (price && !/^\d{1,7}$/.test(price)) throw new UserError("Enter the price in whole rupees.");
    await uploadDesign(me, {
      name: text(f, "name"), title: text(f, "title"), price: price ? Number(price) : null,
      fabric: text(f, "fabric").trim().slice(0, 80) || null, rights: f.get("rights") === "on", bytes: new Uint8Array(await file.arrayBuffer()),
    });
    return "Added.";
  });
}

export const enqueueAction = async (g: string, order: QueueOrder, expected: number, only: string[]) =>
  onGroup(g, async () => void (await enqueueMissing(g, order === "member" ? "member" : "design", expected, only.map(uuid))));
export const ruleOutAction = async (g: string, id: string, out: boolean) => onGroup(g, () => ruleOut(g, uuid(id), out), true);
export const retryAction = async (g: string, id: string) => onGroup(g, () => retryRender(g, uuid(id)));
export const cancelAction = async (g: string) => onGroup(g, async () => void (await cancelQueued(g)));
export const replayAction = async (g: string) => onGroup(g, async () => void (await replayGroup(g)), true);
export const raiseBudgetAction = async (g: string, by: number) => onGroup(g, () => raiseBudget(g, by));
export const shareAction = async (g: string, on: boolean) => onGroup(g, () => setSharing(g, on), true);
export const decideAction = async (g: string, designId: string, wear: Record<string, string> = {}) =>
  onGroup(g, (me) => decide(g, me, uuid(designId), Object.fromEntries(Object.entries(wear).map(([m, d]) => [uuid(m), uuid(d)]))), true);
export const reopenAction = async (g: string) => onGroup(g, () => reopen(g), true);
export const issueSheetAction = async (g: string) => onGroup(g, async () => void (await issueSheet(g)), true);

/** Called from the member's page. Her link is her permission. */
export async function withdrawAction(token: string): Promise<Result> {
  const r = await run(() => withdraw(token));
  revalidatePath(`/m/${token}`);
  return r;
}

export async function reactAction(token: string, designId: string, verdict: "yes" | "no", note: string): Promise<Result> {
  const r = await run(() => react(token, uuid(designId), verdict === "yes" ? "yes" : "no", String(note)));
  revalidatePath(`/m/${token}`);
  return r;
}

export async function setPausedAction(paused: boolean): Promise<Result> {
  const me = await requireOrganizer();
  return run(async () => {
    if (!me.is_admin) throw new UserError("Only an operator can do that.");
    await setPaused(paused, "Switched off by the operator.");
    revalidatePath("/admin");
  });
}
