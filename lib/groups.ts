import { randomUUID } from "node:crypto";
import { currentConsent, RETENTION_DAYS } from "./consent";
import { db, lock, LOCK, type Q, type Tx, tx } from "./db";
import { refreshMember } from "./engine/queue";
import { env } from "./env";
import { UserError } from "./errors";
import { cleanPhoto } from "./images";
import { post } from "./ledger";
import { deleteObjects, erasePhotoAndRenders } from "./retention";
import { storage } from "./storage";
import { linkToken, sha256 } from "./tokens";

export const INVITE_DAYS = 14;
export const MAX_MEMBERS = 30;

export interface Group {
  id: string; organizer_id: string; name: string; event_date: string | null;
  status: "draft" | "collecting" | "rendering" | "decided" | "ordered" | "archived";
  share_enabled: boolean; share_version: number; share_expires_at: Date | null;
  /** A visitor's copy of the demo. The people in it don't exist. */
  is_demo: boolean;
}
export type MemberState = "invited" | "consented" | "photo_ready" | "rendering" | "ready" | "failed" | "removed";
export interface Member {
  id: string; display_name: string; phone: string | null; size_label: string | null; state: MemberState;
  invite_id: string | null; invite_expires_at: Date | null; invite_used_at: Date | null;
  photo_rejected: boolean; has_photo: boolean;
}
export interface NewMember { name: string; size?: string; phone?: string }

const GROUP_COLS = (q: Q) => q`id, organizer_id, name, to_char(event_date, 'YYYY-MM-DD') as event_date, status,
  share_enabled, share_version, share_expires_at,
  (select o.is_demo from organizer o where o.id = "group".organizer_id) as is_demo`;

/** Every organizer action starts here. Null for someone else's group, same as for no group. */
export async function ownGroup(organizerId: string, groupId: string): Promise<Group | null> {
  if (!isUuid(groupId)) return null;
  const [g] = await db()<Group[]>`select ${GROUP_COLS(db())} from "group" where id = ${groupId} and organizer_id = ${organizerId}`;
  return g ?? null;
}
export const isUuid = (s: string) => /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(s);

export async function listGroups(organizerId: string) {
  return db()<{ id: string; name: string; event_date: string | null; status: Group["status"]; members: number; photos: number }[]>`
    select g.id, g.name, to_char(g.event_date, 'YYYY-MM-DD') as event_date, g.status,
           count(m.id)::int as members, count(p.id)::int as photos
    from "group" g left join member m on m.group_id = g.id and m.deleted_at is null
    left join photo p on p.member_id = m.id
    where g.organizer_id = ${organizerId} group by g.id order by g.created_at desc`;
}

export async function createGroup(
  organizerId: string,
  input: { name: string; date: string | null; budget: number; members: NewMember[] },
): Promise<string> {
  const name = input.name.trim().slice(0, 120);
  if (!name) throw new UserError("Give the group a name.");
  if (input.date && !/^\d{4}-\d{2}-\d{2}$/.test(input.date)) throw new UserError("That date isn't valid.");
  if (!Number.isInteger(input.budget) || input.budget < 1 || input.budget > env.creditBudget) {
    throw new UserError(`The credit budget must be between 1 and ${env.creditBudget}.`);
  }
  return tx(async (t) => {
    await lock(t, LOCK.ledger);
    const [g] = await t<{ id: string }[]>`
      insert into "group" (organizer_id, name, event_date) values (${organizerId}, ${name}, ${input.date}) returning id`;
    await post(t, g!.id, null, "manual_topup", input.budget);
    for (const m of input.members) await insertMember(t, g!.id, m);
    return g!.id;
  });
}

export async function raiseBudget(groupId: string, by: number) {
  if (!Number.isInteger(by) || by < 1 || by > env.creditBudget) throw new UserError("Enter a whole number of credits.");
  await tx(async (t) => {
    await lock(t, LOCK.ledger);
    await post(t, groupId, null, "manual_topup", by);
  });
}

// --- members ------------------------------------------------------------------------------

function cleanPhone(raw?: string): string | null {
  const trimmed = raw?.trim();
  if (!trimmed) return null;
  const digits = trimmed.replace(/\D/g, "");
  if (digits.length < 8 || digits.length > 15) throw new UserError(`"${trimmed}" doesn't look like a phone number.`);
  // A bare ten digit number is an Indian mobile. WhatsApp links need the country code.
  return digits.length === 10 ? `91${digits}` : digits;
}

async function insertMember(t: Tx, groupId: string, m: NewMember) {
  const name = m.name.trim().slice(0, 60);
  if (!name) throw new UserError("Every person needs a name.");
  const [n] = await t<{ n: number }[]>`select count(*)::int as n from member where group_id = ${groupId} and deleted_at is null`;
  if (n!.n >= MAX_MEMBERS) throw new UserError(`A group can have up to ${MAX_MEMBERS} people.`);
  const [row] = await t<{ id: string }[]>`
    insert into member (group_id, display_name, size_label, phone, position)
    values (${groupId}, ${name}, ${m.size?.trim().slice(0, 20) || null}, ${cleanPhone(m.phone)},
            (select coalesce(max(position), 0) + 1 from member where group_id = ${groupId}))
    returning id`;
  await issueInvite(t, row!.id);
  return row!.id;
}

async function issueInvite(t: Tx, memberId: string) {
  await t`update invite_token set revoked_at = now() where member_id = ${memberId} and revoked_at is null`;
  const id = randomUUID();
  await t`insert into invite_token (id, member_id, token_hash, expires_at)
          values (${id}, ${memberId}, ${sha256(linkToken("invite", id))}, now() + ${INVITE_DAYS} * interval '1 day')`;
}

export const addMember = (groupId: string, m: NewMember) => tx((t) => insertMember(t, groupId, m));

export async function updateMember(groupId: string, memberId: string, m: NewMember) {
  const name = m.name.trim().slice(0, 60);
  if (!name) throw new UserError("Every person needs a name.");
  await db()`update member set display_name = ${name}, size_label = ${m.size?.trim().slice(0, 20) || null},
             phone = ${cleanPhone(m.phone)} where id = ${memberId} and group_id = ${groupId} and deleted_at is null`;
}

/** Revokes the old link. Used when it expired, went to the wrong person, or a new photo is wanted. */
export async function reissueInvite(groupId: string, memberId: string) {
  await tx(async (t) => {
    const [m] = await t`select 1 from member where id = ${memberId} and group_id = ${groupId} and deleted_at is null for update`;
    if (!m) throw new UserError("That person is no longer in the group.");
    await issueInvite(t, memberId);
  });
}

/** Removes the person: photo, Clothsy ids, previews, name and phone. The consent record stays. */
export async function removeMember(groupId: string, memberId: string) {
  const keys = await tx(async (t) => {
    await lock(t, LOCK.ledger);
    const [m] = await t`select 1 from member where id = ${memberId} and group_id = ${groupId} and deleted_at is null for update`;
    if (!m) return [];
    const erased = await erasePhotoAndRenders(t, memberId);
    await t`update invite_token set revoked_at = now() where member_id = ${memberId} and revoked_at is null`;
    await t`update consent_event set withdrawn_at = now() where member_id = ${memberId} and withdrawn_at is null`;
    await t`update member set display_name = 'Removed', phone = null, size_label = null, state = 'removed', deleted_at = now()
            where id = ${memberId}`;
    // Issued order sheets are a snapshot, so take her out of those too.
    await t`
      update order_sheet set snapshot = jsonb_set(snapshot, '{members}', coalesce(
        (select jsonb_agg(m) from jsonb_array_elements(snapshot->'members') m where m->>'memberId' <> ${memberId}), '[]'::jsonb))
      where group_id = ${groupId}`;
    return erased;
  });
  await deleteObjects(keys);
}

export async function listMembers(groupId: string): Promise<Member[]> {
  return db()<Member[]>`
    select m.id, m.display_name, m.phone, m.size_label, m.state,
           i.id as invite_id, i.expires_at as invite_expires_at, i.used_at as invite_used_at,
           exists (select 1 from photo p where p.member_id = m.id) as has_photo,
           exists (select 1 from render r where r.member_id = m.id and r.error_code = 'PERSON_PHOTO_REJECTED') as photo_rejected
    from member m left join invite_token i on i.member_id = m.id and i.revoked_at is null
    where m.group_id = ${groupId} and m.deleted_at is null order by m.position, m.created_at`;
}

export const inviteUrl = (inviteId: string) => `${env.baseUrl}/m/${linkToken("invite", inviteId)}`;

// --- the member's own link ----------------------------------------------------------------

export interface Invite {
  member_id: string; group_id: string; display_name: string; group_name: string; organizer_name: string;
  expired: boolean; used: boolean; has_photo: boolean; photo_rejected: boolean; closed: boolean; demo: boolean; state: MemberState;
}

/** Null when the link was never valid or was revoked. An expired link still allows deletion. */
export async function findInvite(token: string): Promise<Invite | null> {
  const [i] = await db()<Invite[]>`
    select m.id as member_id, m.group_id, m.display_name, m.state, g.name as group_name, o.name as organizer_name, o.is_demo as demo,
           i.expires_at < now() as expired, i.used_at is not null as used,
           g.status in ('decided','ordered','archived') as closed,
           exists (select 1 from photo p where p.member_id = m.id) as has_photo,
           exists (select 1 from render r where r.member_id = m.id and r.error_code = 'PERSON_PHOTO_REJECTED') as photo_rejected
    from invite_token i join member m on m.id = i.member_id and m.deleted_at is null
    join "group" g on g.id = m.group_id join organizer o on o.id = g.organizer_id
    where i.token_hash = ${sha256(token)} and i.revoked_at is null`;
  return i ?? null;
}

/**
 * Records the agreement, then stores the photo. In that order: there is never a photo here that
 * nobody agreed to. A new photo replaces the old one and every preview made from it.
 */
export async function acceptPhoto(
  token: string,
  input: { version: string; agreed: boolean; bytes: Uint8Array; ip: string | null; userAgent: string | null },
) {
  const invite = await findInvite(token);
  if (!invite) throw new UserError("This link no longer works. Ask for a new one.");
  if (invite.expired) throw new UserError("This link has expired. Ask for a new one.");
  if (invite.used) throw new UserError("This link was already used. Ask for a new one to change your photo.");
  if (invite.closed) throw new UserError("This group has already chosen, so it isn't taking photos.");
  if (invite.demo) throw new UserError("This is a demo, so it doesn't take photos.");
  if (!input.agreed) throw new UserError("Tick the box to agree before sending your photo.");
  const wording = currentConsent(input.version);
  if (!wording) throw new UserError("The consent text changed. Reload the page and read it again.");
  const photo = await cleanPhoto(input.bytes);

  const consentId = await tx(async (t) => {
    const [c] = await t<{ id: string }[]>`
      insert into consent_event (member_id, version, wording, ip, user_agent)
      values (${invite.member_id}, ${input.version}, ${wording}, ${input.ip}, ${input.userAgent?.slice(0, 400) ?? null})
      returning id`;
    await refreshMember(t, invite.member_id);
    return c!.id;
  });

  const key = `photos/${invite.member_id}/${randomUUID()}.jpg`;
  await storage.put(key, photo.bytes, "image/jpeg");
  try {
    const old = await tx(async (t) => {
      await lock(t, LOCK.ledger);
      const [live] = await t`
        update invite_token set used_at = now() where token_hash = ${sha256(token)} and used_at is null
          and revoked_at is null and expires_at > now() returning 1`;
      if (!live) throw new UserError("This link was already used. Ask for a new one to change your photo.");
      const erased = await erasePhotoAndRenders(t, invite.member_id);
      await t`
        insert into photo (member_id, consent_event_id, storage_key, width, height, bytes, sha256, delete_after)
        values (${invite.member_id}, ${consentId}, ${key}, ${photo.width}, ${photo.height}, ${photo.bytes.byteLength},
                ${sha256(photo.bytes)}, now() + ${RETENTION_DAYS} * interval '1 day')`;
      await refreshMember(t, invite.member_id);
      return erased;
    });
    await deleteObjects(old);
  } catch (e) {
    await storage.delete(key);
    throw e;
  }
}

/** The member takes it back. She stays on the roster so the order still has her size. */
export async function withdraw(token: string) {
  const invite = await findInvite(token);
  if (!invite) throw new UserError("This link no longer works. Ask the organizer to remove your photo.");
  const keys = await tx(async (t) => {
    await lock(t, LOCK.ledger);
    const erased = await erasePhotoAndRenders(t, invite.member_id);
    await t`update consent_event set withdrawn_at = now() where member_id = ${invite.member_id} and withdrawn_at is null`;
    await t`update invite_token set used_at = null where token_hash = ${sha256(token)}`;
    await refreshMember(t, invite.member_id);
    return erased;
  });
  await deleteObjects(keys);
}

export interface OwnPreview { designId: string; design: string; renderId: string; verdict: "yes" | "no" | null; note: string | null; chosen: boolean }

/** A member's own finished previews, and nobody else's. */
export async function ownPreviews(invite: Invite): Promise<OwnPreview[]> {
  return db()<OwnPreview[]>`
    select distinct on (gd.position, d.id) d.id as "designId", d.name as design, r.id as "renderId", x.verdict, x.note,
      (g.status in ('decided','ordered') and d.id = (
        select coalesce(w.design_id, x.design_id) from decision x left join decision_wear w on w.decision_id = x.id and w.member_id = r.member_id
        where x.group_id = g.id order by x.decided_at desc limit 1)) as chosen
    from render r join design d on d.id = r.design_id join "group" g on g.id = r.group_id
    join group_design gd on gd.group_id = g.id and gd.design_id = d.id and not gd.ruled_out
    left join reaction x on x.member_id = r.member_id and x.design_id = d.id
    where r.member_id = ${invite.member_id} and r.status = 'success' order by gd.position, d.id, r.epoch desc`;
}

/** Who has previews to look at, and how many of them they have answered about. */
export async function previewCounts(groupId: string): Promise<Map<string, { ready: number; answered: number }>> {
  const rows = await db()<{ member_id: string; ready: number; answered: number }[]>`
    select r.member_id, count(distinct r.design_id)::int as ready, count(distinct x.design_id)::int as answered
    from render r join group_design gd on gd.group_id = r.group_id and gd.design_id = r.design_id and not gd.ruled_out
    left join reaction x on x.member_id = r.member_id and x.design_id = r.design_id
    where r.group_id = ${groupId} and r.status = 'success' group by r.member_id`;
  return new Map(rows.map((r) => [r.member_id, r]));
}

/** The wearer's answer about her own preview. Only the organizer ever sees it. */
export async function react(token: string, designId: string, verdict: "yes" | "no", note: string) {
  const invite = await findInvite(token);
  if (!invite) throw new UserError("This link no longer works. Ask for a new one.");
  if (invite.closed) throw new UserError("This group has already chosen.");
  const done = await db()`
    insert into reaction (member_id, design_id, verdict, note)
    select ${invite.member_id}, ${designId}, ${verdict}, ${note.trim().slice(0, 140) || null}
    where exists (select 1 from render where member_id = ${invite.member_id} and design_id = ${designId} and status = 'success')
    on conflict (member_id, design_id) do update set verdict = excluded.verdict, note = excluded.note, updated_at = now() returning 1`;
  if (!done.length) throw new UserError("That preview isn't here any more.");
}

// --- sharing the board --------------------------------------------------------------------

const shareToken = (g: { id: string; share_version: number }) => `${g.id}.${linkToken("board", `${g.id}:${g.share_version}`)}`;
export const boardUrl = (g: Group) => (g.share_enabled ? `${env.baseUrl}/b/${shareToken(g)}` : null);

export async function setSharing(groupId: string, on: boolean) {
  // Turning it off bumps the version, so every link already sent stops working for good.
  await db()`update "group" set share_enabled = ${on}, share_version = share_version + ${on ? 0 : 1},
             share_expires_at = ${on ? db()`now() + ${RETENTION_DAYS} * interval '1 day'` : null} where id = ${groupId}`;
}

export async function findSharedGroup(token: string): Promise<Group | null> {
  const [id = ""] = token.split(".");
  if (!isUuid(id)) return null;
  const [g] = await db()<Group[]>`
    select ${GROUP_COLS(db())} from "group" where id = ${id} and share_enabled and share_expires_at > now()`;
  return g && sha256(shareToken(g)) === sha256(token) ? g : null;
}
