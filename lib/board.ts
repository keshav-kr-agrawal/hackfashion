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
}
export interface BoardData {
  status: Group["status"];
  designs: { id: string; name: string; price: number | null; sample: boolean; refused: boolean }[];
  members: { id: string; name: string; state: MemberState; hasPhoto: boolean }[];
  /** `${memberId}:${designId}` */
  cells: Record<string, Cell>;
  chosenDesignId: string | null;
  active: number;
  /** Only the organizer gets this part. */
  organizer?: {
    credits: GroupCredits; missing: number; stopped: string | null; startsLastMinute: number; maxStarts: number;
    demo: boolean; canReplay: boolean;
  };
}

export async function boardData(group: Group, forOrganizer: boolean): Promise<BoardData> {
  const q = db();
  const [designs, members, rows, decision] = await Promise.all([
    q<{ id: string; name: string; price_inr: number | null; slug: string | null; status: string }[]>`
      select d.* from group_design gd join design d on d.id = gd.design_id where gd.group_id = ${group.id} order by gd.position, d.id`,
    q<{ id: string; display_name: string; state: MemberState; has_photo: boolean }[]>`
      select m.id, m.display_name, m.state, exists (select 1 from photo p where p.member_id = m.id) as has_photo
      from member m where m.group_id = ${group.id} and m.deleted_at is null order by m.position, m.created_at`,
    q<{ id: string; member_id: string; design_id: string; status: string; error_code: string | null; made_at: Date | null; ahead: number }[]>`
      select distinct on (r.member_id, r.design_id) r.id, r.member_id, r.design_id, r.status, r.error_code,
        (select o.finished_at from render o where o.id = r.replay_of) as made_at,
        case when r.status = 'queued' then (select count(*)::int from render a where a.status = 'queued'
          and a.queue_position < r.queue_position) else 0 end as ahead
      from render r where r.group_id = ${group.id} order by r.member_id, r.design_id, r.epoch desc`,
    currentDecision(group.id),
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
    if (r.made_at) cell.replayOf = r.made_at.toISOString();
    if (cell.status === "queued" || cell.status === "rendering") active++;
    cells[`${r.member_id}:${r.design_id}`] = cell;
  }

  const data: BoardData = {
    status: group.status,
    designs: designs.map((d) => ({ id: d.id, name: d.name, price: d.price_inr, sample: d.slug !== null, refused: d.status === "rejected_by_api" })),
    members: members.map((m) => ({ id: m.id, name: m.display_name, state: m.state, hasPhoto: m.has_photo })),
    cells,
    chosenDesignId: decision && ["decided", "ordered"].includes(group.status) ? decision.design_id : null,
    active,
  };
  if (forOrganizer) {
    const [[engine], credits, missing] = await Promise.all([
      q<{ paused: boolean; reason: string | null; starts: number; replayable: boolean }[]>`
        select paused, reason,
          (select count(*)::int from api_call where endpoint = 'POST /tryons' and created_at > now() - interval '1 minute') as starts,
          exists (select 1 from render where group_id = ${group.id} and source = 'api' and status = 'success') as replayable
        from engine_state`,
      groupCredits(q, group.id),
      countMissing(group.id),
    ]);
    data.organizer = {
      credits, missing, startsLastMinute: engine!.starts, maxStarts: env.maxStartsPerMinute, demo: env.demoMode,
      stopped: engine!.paused ? (engine!.reason ?? "New previews are switched off.") : null,
      canReplay: engine!.replayable && active === 0,
    };
  }
  return data;
}
