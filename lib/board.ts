import { LOOKS_OFF } from "./colour";
import { cutoutsOn } from "./cutout";
import { db } from "./db";
import { countMissing } from "./engine/queue";
import { env } from "./env";
import { describeFailure, type RetryKind } from "./errors";
import type { Group, MemberState } from "./groups";
import { groupCredits, type GroupCredits } from "./ledger";
import { currentDecision } from "./orders";

export type CellStatus = "empty" | "queued" | "rendering" | "done" | "failed" | "expired";
export interface Cell {
  renderId: string | null;
  status: CellStatus;
  /** 1 is next. Counts everyone's renders, because the limit is shared. */
  queuePosition?: number;
  message?: string;
  retry?: RetryKind;
  /** Set when this cell replays a stored render, to the date the real one was made. */
  replayOf?: string;
  /** The person has been cut out of this preview, so they can stand with the others. */
  cut?: "ready" | "cropped" | "none";
  /** The wearer's own answer. Organizer only: they were told nobody else sees it. */
  /** Little of the garment's own colour is in this preview. Organizer only. */
  looksOff?: boolean;
  says?: { verdict: "yes" | "no"; note: string | null };
}
export interface BoardData {
  name: string;
  /** The demo: these people don't exist and what they said is made up. */
  demo: boolean;
  status: Group["status"];
  designs: { id: string; name: string; price: number | null; sample: boolean; refused: boolean; ruledOut: boolean }[];
  members: { id: string; name: string; state: MemberState; hasPhoto: boolean }[];
  /** `${memberId}:${designId}` */
  cells: Record<string, Cell>;
  /** What most of them wear, once she has chosen. */
  chosenDesignId: string | null;
  /** Everyone who wears something else. Empty when it is one design for all. */
  chosenWear: Record<string, string>;
  active: number;
  /** Finished previews are still being cut out for the group picture. */
  cutting: boolean;
  /** Only the organizer gets this part. */
  organizer?: {
    credits: GroupCredits; missing: number;
    /** The same number split by person, so she can start with some of them. */
    missingBy: Record<string, number>;
    stopped: string | null; startsLastMinute: number; maxStarts: number;
    demo: boolean; canReplay: boolean;
  };
}

export async function boardData(group: Group, forOrganizer: boolean): Promise<BoardData> {
  const q = db();
  const [designs, members, rows, decision, says] = await Promise.all([
    q<{ id: string; name: string; price_inr: number | null; slug: string | null; status: string; ruled_out: boolean }[]>`
      select d.*, gd.ruled_out from group_design gd join design d on d.id = gd.design_id where gd.group_id = ${group.id} order by gd.position, d.id`,
    q<{ id: string; display_name: string; state: MemberState; has_photo: boolean }[]>`
      select m.id, m.display_name, m.state, exists (select 1 from photo p where p.member_id = m.id) as has_photo
      from member m where m.group_id = ${group.id} and m.deleted_at is null order by m.position, m.created_at`,
    q<{ id: string; member_id: string; design_id: string; status: string; error_code: string | null; made_at: Date | null; ahead: number; cut: Cell["cut"] | null; colour: number | null }[]>`
      select distinct on (r.member_id, r.design_id) r.id, r.member_id, r.design_id, r.status, r.error_code,
        (select o.finished_at from render o where o.id = r.replay_of) as made_at,
        (select o.cutout_state from render o where o.id = coalesce(r.replay_of, r.id)) as cut,
        (select o.colour_match from render o where o.id = coalesce(r.replay_of, r.id)) as colour,
        case when r.status = 'queued' then (select count(*)::int from render a where a.status = 'queued'
          and a.queue_position < r.queue_position) else 0 end as ahead
      from render r where r.group_id = ${group.id} order by r.member_id, r.design_id, r.epoch desc`,
    currentDecision(group.id),
    forOrganizer ? q<{ member_id: string; design_id: string; verdict: "yes" | "no"; note: string | null }[]>`
      select x.* from reaction x join member m on m.id = x.member_id where m.group_id = ${group.id}` : [],
  ]);

  const cells: BoardData["cells"] = {};
  let active = 0;
  for (const r of rows) {
    const cell: Cell = { renderId: r.id, status: "empty" };
    if (r.status === "queued") Object.assign(cell, { status: "queued", queuePosition: r.ahead + 1 });
    else if (r.status === "starting" || r.status === "polling") cell.status = "rendering";
    else if (r.status === "success") cell.status = "done";
    else if (r.status === "expired") cell.status = "expired";
    else if (r.status === "failed") {
      const f = describeFailure(r.error_code);
      cell.status = "failed";
      if (forOrganizer) Object.assign(cell, { message: f.text, retry: f.retry });
    }
    if (cell.status === "done" && r.cut) cell.cut = r.cut;
    if (forOrganizer && cell.status === "done" && r.colour !== null && r.colour < LOOKS_OFF) cell.looksOff = true;
    if (r.made_at) cell.replayOf = r.made_at.toISOString();
    if (cell.status === "queued" || cell.status === "rendering") active++;
    cells[`${r.member_id}:${r.design_id}`] = cell;
  }

  for (const s of says) {
    const cell = cells[`${s.member_id}:${s.design_id}`];
    if (cell?.status === "done") cell.says = { verdict: s.verdict, note: s.note };
  }

  const settled = decision && ["decided", "ordered"].includes(group.status) ? decision : null;
  const data: BoardData = {
    name: group.name,
    demo: group.is_demo,
    status: group.status,
    designs: designs.map((d) => ({ id: d.id, name: d.name, price: d.price_inr, sample: d.slug !== null, refused: d.status === "rejected_by_api", ruledOut: d.ruled_out })),
    members: members.map((m) => ({ id: m.id, name: m.display_name, state: m.state, hasPhoto: m.has_photo })),
    cells,
    chosenDesignId: settled?.design_id ?? null,
    chosenWear: settled?.wear ?? {},
    active,
    cutting: cutoutsOn() && Object.values(cells).some((c) => c.status === "done" && !c.cut),
  };
  if (forOrganizer) {
    const [[engine], credits, missingBy] = await Promise.all([
      q<{ paused: boolean; reason: string | null; starts: number; replayable: boolean }[]>`
        select paused, reason,
          (select count(*)::int from api_call where endpoint = 'POST /tryons' and created_at > now() - interval '1 minute') as starts,
          exists (select 1 from render where group_id = ${group.id} and source = 'api' and status = 'success') as replayable
        from engine_state`,
      groupCredits(q, group.id),
      countMissing(group.id),
    ]);
    data.organizer = {
      credits, missingBy, missing: Object.values(missingBy).reduce((a, n) => a + n, 0), startsLastMinute: engine!.starts, maxStarts: env.maxStartsPerMinute, demo: env.demoMode,
      stopped: engine!.paused ? (engine!.reason ?? "New previews are switched off.") : null,
      canReplay: engine!.replayable && active === 0,
    };
  }
  return data;
}
