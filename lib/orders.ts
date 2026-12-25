import { randomUUID } from "node:crypto";
import { db, tx } from "./db";
import { env } from "./env";
import { UserError } from "./errors";
import { linkToken, sha256 } from "./tokens";

const SHEET_DAYS = 90;

/** What was agreed when the sheet was issued. No phone numbers, ever: this is what the shop reads. */
export interface SheetSnapshot {
  groupName: string;
  eventDate: string | null;
  organizerName: string;
  design: { id: string; name: string; garment: string; fabric: string | null; priceInr: number | null; sample: boolean };
  members: { memberId: string; name: string; size: string | null; renderId: string | null }[];
}
export interface Sheet { id: string; group_id: string; version: number; snapshot: SheetSnapshot; created_at: Date; decided_at: Date }

export async function currentDecision(groupId: string) {
  const [d] = await db()<{ id: string; design_id: string; decided_at: Date }[]>`
    select id, design_id, decided_at from decision where group_id = ${groupId} order by decided_at desc limit 1`;
  return d ?? null;
}

export async function decide(groupId: string, organizerId: string, designId: string) {
  await tx(async (t) => {
    const [d] = await t`select 1 from group_design where group_id = ${groupId} and design_id = ${designId}`;
    if (!d) throw new UserError("That design isn't on this board.");
    const [r] = await t`select 1 from render where group_id = ${groupId} and design_id = ${designId} and status = 'success'`;
    if (!r) throw new UserError("Preview this design on at least one person before choosing it.");
    await t`insert into decision (group_id, design_id, decided_by) values (${groupId}, ${designId}, ${organizerId})`;
    await t`update "group" set status = 'decided' where id = ${groupId}`;
  });
}

/** Back to comparing. The decision rows stay as history; the status says it is open again. */
export async function reopen(groupId: string) {
  await db()`update "group" set status = 'rendering' where id = ${groupId} and status in ('decided','ordered')`;
}

export async function issueSheet(groupId: string): Promise<string> {
  return tx(async (t) => {
    const [g] = await t<{ name: string; event_date: string | null; status: string; organizer: string }[]>`
      select g.name, to_char(g.event_date, 'YYYY-MM-DD') as event_date, g.status, o.name as organizer
      from "group" g join organizer o on o.id = g.organizer_id where g.id = ${groupId} for update of g`;
    const [dec] = await t<{ id: string; design_id: string }[]>`
      select id, design_id from decision where group_id = ${groupId} order by decided_at desc limit 1`;
    if (!g || !dec || !["decided", "ordered"].includes(g.status)) throw new UserError("Choose a design first.");
    const [d] = await t<{ name: string; title_for_api: string; fabric_note: string | null; price_inr: number | null; slug: string | null }[]>`
      select * from design where id = ${dec.design_id}`;
    const members = await t<{ memberId: string; name: string; size: string | null; renderId: string | null }[]>`
      select m.id as "memberId", m.display_name as name, m.size_label as size,
        (select r.id from render r where r.member_id = m.id and r.design_id = ${dec.design_id} and r.status = 'success'
           and r.source = 'api' order by r.epoch desc limit 1) as "renderId"
      from member m where m.group_id = ${groupId} and m.deleted_at is null order by m.position, m.created_at`;
    const snapshot: SheetSnapshot = {
      groupName: g.name, eventDate: g.event_date, organizerName: g.organizer,
      design: { id: dec.design_id, name: d!.name, garment: d!.title_for_api, fabric: d!.fabric_note, priceInr: d!.price_inr, sample: d!.slug !== null },
      members: [...members],
    };
    const id = randomUUID();
    await t`update order_sheet set revoked_at = now() where group_id = ${groupId} and revoked_at is null`;
    await t`
      insert into order_sheet (id, group_id, decision_id, version, snapshot, public_token_hash, expires_at)
      values (${id}, ${groupId}, ${dec.id}, (select coalesce(max(version), 0) + 1 from order_sheet where group_id = ${groupId}),
              ${t.json(snapshot as never)}, ${sha256(linkToken("sheet", id))}, now() + ${SHEET_DAYS} * interval '1 day')`;
    await t`update "group" set status = 'ordered' where id = ${groupId}`;
    return id;
  });
}

const COLS = () => db()`s.id, s.group_id, s.version, s.snapshot, s.created_at, d.decided_at`;

export async function latestSheet(groupId: string): Promise<Sheet | null> {
  const [s] = await db()<Sheet[]>`select ${COLS()} from order_sheet s join decision d on d.id = s.decision_id
    where s.group_id = ${groupId} order by s.version desc limit 1`;
  return s ?? null;
}

export async function findSheet(token: string): Promise<Sheet | null> {
  const [s] = await db()<Sheet[]>`select ${COLS()} from order_sheet s join decision d on d.id = s.decision_id
    where s.public_token_hash = ${sha256(token)} and s.revoked_at is null and s.expires_at > now()`;
  return s ?? null;
}

export const sheetUrl = (sheetId: string) => `${env.baseUrl}/o/${linkToken("sheet", sheetId)}`;
export const sheetToken = (sheetId: string) => linkToken("sheet", sheetId);
