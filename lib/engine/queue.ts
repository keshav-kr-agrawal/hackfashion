import { accountCredits } from "../clothsy";
import { db, lock, LOCK, type Q, type Tx, tx } from "../db";
import { env } from "../env";
import { describeFailure, UserError } from "../errors";
import { appCreditsLeft, groupCredits, post, settle } from "../ledger";

export type QueueOrder = "design" | "member";

interface Pair { member_id: string; design_id: string; photo_id: string; consent_event_id: string; epoch: number }

/**
 * Pairs that have nothing to show and nothing under way. A failed cell is not here: it is
 * retried on its own, so a bulk action can never spend twice on something that keeps failing.
 */
async function missingPairs(q: Q, groupId: string, order: QueueOrder, only?: string[]): Promise<Pair[]> {
  return q<Pair[]>`
    select m.id as member_id, d.id as design_id, p.id as photo_id, p.consent_event_id,
           coalesce(last.epoch, 0) + 1 as epoch
    from member m
    join photo p on p.member_id = m.id
    join consent_event c on c.id = p.consent_event_id and c.withdrawn_at is null
    join group_design gd on gd.group_id = m.group_id
    join design d on d.id = gd.design_id and d.status = 'ready'
    left join lateral (
      select epoch, status from render r where r.member_id = m.id and r.design_id = d.id
      order by epoch desc limit 1
    ) last on true
    where m.group_id = ${groupId} and m.deleted_at is null and not gd.ruled_out
      ${only ? q`and m.id = any(${only}::uuid[])` : q``}
      and (last.status is null or last.status in ('cancelled','expired'))
    order by ${order === "member"
      ? q`m.position, m.created_at, gd.position, d.id`
      : q`gd.position, d.id, m.position, m.created_at`}`;
}

/** How many previews each person still needs. */
export async function countMissing(groupId: string): Promise<Record<string, number>> {
  const by: Record<string, number> = {};
  for (const p of await missingPairs(db(), groupId, "design")) by[p.member_id] = (by[p.member_id] ?? 0) + 1;
  return by;
}

async function insertRender(t: Tx, groupId: string, p: Pair) {
  // Deterministic, and stored before anything is sent. A retry after a timeout reuses it.
  const key = `ej-${p.member_id}-${p.design_id}-${p.epoch}`;
  const [r] = await t<{ id: string }[]>`
    insert into render (group_id, member_id, design_id, photo_id, consent_event_id, epoch, idempotency_key)
    values (${groupId}, ${p.member_id}, ${p.design_id}, ${p.photo_id}, ${p.consent_event_id}, ${p.epoch}, ${key})
    returning id`;
  await post(t, groupId, r!.id, "reserve", -1);
}

async function assertAffordable(t: Tx, groupId: string, n: number, live: number | null) {
  const { available } = await groupCredits(t, groupId);
  if (n > available) {
    throw new UserError(`This needs ${credits(n)} and the group has ${available} left in its budget.`);
  }
  const app = await appCreditsLeft(t);
  if (n > app) throw new UserError(`This needs ${credits(n)} and only ${Math.max(0, app)} are left overall.`);
  if (live !== null) {
    // Credits already promised to other cells but not yet taken by Clothsy.
    const [r] = await t<{ n: number }[]>`
      select count(*)::int as n from render where status in ('queued','starting') and source = 'api'`;
    if (n > live - r!.n) {
      throw new UserError(`This needs ${credits(n)} and the Clothsy account has ${Math.max(0, live - r!.n)} free.`);
    }
  }
}
const credits = (n: number) => `${n} credit${n === 1 ? "" : "s"}`;

/**
 * Queues every missing preview. `expected` is the number the organizer was shown: if the group
 * changed since, nothing is queued and she is told the new number. `only` limits it to some people,
 * so she can try a design on two of them before paying for everyone.
 */
export async function enqueueMissing(groupId: string, order: QueueOrder, expected: number, only?: string[]): Promise<number> {
  if (env.demoMode) throw new UserError("Demo mode is on. You can replay stored previews but not make new ones.");
  const live = await accountCredits();
  return tx(async (t) => {
    await lock(t, LOCK.ledger);
    const pairs = await missingPairs(t, groupId, order, only);
    if (pairs.length === 0) throw new UserError("There is nothing new to preview.");
    if (pairs.length !== expected) {
      throw new UserError(`The group changed: this is now ${credits(pairs.length)}. Check and confirm again.`);
    }
    await assertAffordable(t, groupId, pairs.length, live);
    for (const p of pairs) await insertRender(t, groupId, p);
    await t`update "group" set status = 'rendering' where id = ${groupId} and status in ('draft','collecting')`;
    for (const id of new Set(pairs.map((p) => p.member_id))) await refreshMember(t, id);
    return pairs.length;
  });
}

/** One action per failed cell. See RetryKind for what it costs. */
export async function retryRender(groupId: string, renderId: string): Promise<void> {
  if (env.demoMode) throw new UserError("Demo mode is on. You can't retry here.");
  const live = await accountCredits();
  await tx(async (t) => {
    await lock(t, LOCK.ledger);
    const [r] = await t<{
      member_id: string; design_id: string; epoch: number; status: string; error_code: string | null;
      photo_id: string | null; consent_event_id: string; design_status: string; latest: number;
    }[]>`
      select r.*, d.status as design_status,
             (select max(epoch) from render x where x.member_id = r.member_id and x.design_id = r.design_id)::int as latest
      from render r join design d on d.id = r.design_id
      where r.id = ${renderId} and r.group_id = ${groupId} for update of r`;
    if (!r || r.status !== "failed" || r.epoch !== r.latest) throw new UserError("That preview is no longer waiting for a retry.");
    const { retry } = describeFailure(r.error_code);
    if (retry === "none" || r.design_status !== "ready") throw new UserError("Retrying this one won't help.");
    if (retry === "resume") {
      await t`update render set status = 'queued', error_code = null, error_message = null, finished_at = null,
              started_at = null, attempts = 0, queued_at = now() where id = ${renderId}`;
    } else {
      if (!r.photo_id) throw new UserError("This person's photo is gone. Ask for a new one.");
      await assertAffordable(t, groupId, 1, live);
      await insertRender(t, groupId, { ...r, photo_id: r.photo_id, epoch: r.epoch + 1 });
    }
    await refreshMember(t, r.member_id);
  });
}

/** Stops everything not yet sent and returns the credits. Previews already running finish. */
export async function cancelQueued(groupId: string): Promise<number> {
  return tx(async (t) => {
    await lock(t, LOCK.ledger);
    return cancelWhere(t, t`group_id = ${groupId}`, null);
  });
}

/** The caller holds LOCK.ledger. */
export async function cancelWhere(t: Tx, where: ReturnType<Tx>, note: string | null): Promise<number> {
  // A resumed render already has a try-on, or may have one, so it is not free to cancel.
  const rows = await t<{ id: string; group_id: string; member_id: string; source: string }[]>`
    select id, group_id, member_id, source from render
    where status = 'queued' and clothsy_tryon_id is null and not exists (
      select 1 from api_call a where a.render_id = render.id and a.endpoint = 'POST /tryons'
        and (a.http_status is null or a.http_status not between 400 and 499))
      and not exists (select 1 from queue_claim q where q.render_id = render.id)
      and ${where} for update skip locked`;
  for (const r of rows) {
    if (r.source === "replay") {
      // Removing the replay brings the real render it was replaying back onto the board.
      await t`delete from render where id = ${r.id}`;
    } else {
      await t`update render set status = 'cancelled', error_message = ${note}, finished_at = now() where id = ${r.id}`;
      await settle(t, r.group_id, r.id, "refund");
    }
  }
  for (const id of new Set(rows.map((r) => r.member_id))) await refreshMember(t, id);
  return rows.length;
}

/**
 * Plays the board again from the stored bytes of real renders. No API call, no credits. Each
 * replayed cell points at the render it replays and is labelled as a replay on the board.
 */
export async function replayGroup(groupId: string): Promise<number> {
  return tx(async (t) => {
    await lock(t, LOCK.ledger);
    const [busy] = await t`select 1 from render where group_id = ${groupId} and status in ('queued','starting','polling')`;
    if (busy) throw new UserError("Wait for the current previews to finish first.");
    await t`delete from render where group_id = ${groupId} and source = 'replay'`;
    const rows = await t<{ id: string; member_id: string }[]>`
      insert into render (group_id, member_id, design_id, consent_event_id, photo_id, epoch, source, replay_of,
                          idempotency_key, credits_reserved)
      select r.group_id, r.member_id, r.design_id, r.consent_event_id, r.photo_id, r.epoch + 1, 'replay', r.id,
             'replay-' || r.id, 0
      from render r
      join member m on m.id = r.member_id and m.deleted_at is null
      join group_design gd on gd.group_id = r.group_id and gd.design_id = r.design_id
      where r.group_id = ${groupId} and r.status = 'success' and r.source = 'api'
        and r.epoch = (select max(epoch) from render x where x.member_id = r.member_id and x.design_id = r.design_id)
      order by gd.position, r.design_id, m.position, m.created_at
      returning id, member_id`;
    if (rows.length === 0) throw new UserError("There are no finished previews to replay yet.");
    for (const id of new Set(rows.map((r) => r.member_id))) await refreshMember(t, id);
    return rows.length;
  });
}

/** member.state is a summary of consent, photo and the latest render per design. */
export async function refreshMember(t: Tx, memberId: string) {
  await t`
    with latest as (
      select distinct on (design_id) status from render
      where member_id = ${memberId} order by design_id, epoch desc
    )
    update member set state = case
        when exists (select 1 from latest where status in ('queued','starting','polling')) then 'rendering'
        when exists (select 1 from latest where status = 'failed') then 'failed'
        when exists (select 1 from latest where status = 'success') then 'ready'
        when exists (select 1 from photo where member_id = ${memberId}) then 'photo_ready'
        when exists (select 1 from consent_event where member_id = ${memberId} and withdrawn_at is null) then 'consented'
        else 'invited' end
    where id = ${memberId} and deleted_at is null`;
}
