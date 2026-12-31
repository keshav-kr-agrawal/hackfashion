import type { Q, Tx } from "./db";
import { env } from "./env";

type Reason = "reserve" | "spend" | "refund" | "manual_topup" | "adjustment";

/** The caller must hold LOCK.ledger. The table refuses a negative balance_after. */
export async function post(t: Tx, groupId: string, renderId: string | null, reason: Reason, delta: number) {
  await t`
    insert into credit_ledger (group_id, render_id, delta, reason, balance_after)
    select ${groupId}::uuid, ${renderId}::uuid, ${delta}::int, ${reason},
           coalesce(sum(delta), 0)::int + ${delta}::int
    from credit_ledger where group_id = ${groupId}`;
}

/** Closes a reservation once. Safe to call again: a settled render is left alone. */
export async function settle(t: Tx, groupId: string, renderId: string, outcome: "spend" | "refund") {
  const [open] = await t`
    select 1 from credit_ledger r where r.render_id = ${renderId} and r.reason = 'reserve'
      and not exists (select 1 from credit_ledger s where s.render_id = r.render_id and s.reason in ('spend','refund'))`;
  if (!open) return;
  await post(t, groupId, renderId, outcome, outcome === "refund" ? 1 : 0);
  if (outcome === "spend") await t`update render set credits_spent = 1 where id = ${renderId}`;
}

export interface GroupCredits {
  budget: number;
  spent: number;
  /** Reserved for previews that are queued, running or unconfirmed. */
  held: number;
  available: number;
}

export async function groupCredits(q: Q, groupId: string): Promise<GroupCredits> {
  const [r] = await q<GroupCredits[]>`
    select coalesce(sum(delta) filter (where reason in ('manual_topup','adjustment')), 0)::int as budget,
           (count(*) filter (where reason = 'spend'))::int as spent,
           (count(*) filter (where reason = 'reserve') - count(*) filter (where reason in ('spend','refund')))::int as held,
           coalesce(sum(delta), 0)::int as available
    from credit_ledger where group_id = ${groupId}`;
  return r!;
}

/** What the whole app may still reserve under CREDIT_BUDGET. Demo copies show credits that were spent once, long ago. */
export async function appCreditsLeft(q: Q): Promise<number> {
  const [r] = await q<{ used: number }[]>`
    select coalesce(-sum(delta), 0)::int as used from credit_ledger l where reason in ('reserve','refund')
      and not exists (select 1 from "group" g join organizer o on o.id = g.organizer_id where g.id = l.group_id and o.is_demo)`;
  return env.creditBudget - r!.used;
}
