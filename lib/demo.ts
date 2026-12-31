import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { db, lock, LOCK, tx } from "./db";
import { post, settle } from "./ledger";
import { hashPassword, linkToken, randomToken, sha256 } from "./tokens";

/**
 * The demo: five people who don't exist, and previews of them that Clothsy really made. Each visitor
 * gets their own copy, so one judge choosing a design doesn't change what the next one sees. The
 * pictures are read from demo/ in the repo and are never copied or deleted.
 */
const DEMO_DAYS = 3;
const NOBODY = "This person was made with AI for the demo. Nobody was photographed and nobody had to agree.";

interface Script {
  group: string; organizer: string; date: string; designs: string[]; ruledOut: string[];
  people: {
    name: string; size: string; width: number; height: number; bytes: number; sha256: string;
    previews: { file: string; design: string; colour: number; madeAt: string; says?: "yes" | "no"; note?: string }[];
  }[];
}

/** Returns the new organizer and group. The caller signs the visitor in. */
export async function createDemo(root = process.cwd()): Promise<{ organizerId: string; groupId: string }> {
  const s = JSON.parse(await readFile(path.join(root, "demo/board.json"), "utf8")) as Script;
  return tx(async (t) => {
    await lock(t, LOCK.ledger);
    const known = await t<{ id: string; slug: string }[]>`select id, slug from design where slug = any(${s.designs})`;
    const design = (slug: string) => known.find((d) => d.slug === slug)!.id;
    await t`insert into consent_text (version, wording) values ('demo', ${NOBODY}) on conflict do nothing`;
    // Nobody can sign in with this: the password is thrown away.
    const [o] = await t<{ id: string }[]>`
      insert into organizer (email, name, password_hash, is_demo)
      values (${`${randomUUID()}@demo.invalid`}, ${s.organizer}, ${hashPassword(randomToken())}, true) returning id`;
    const [g] = await t<{ id: string }[]>`
      insert into "group" (organizer_id, name, event_date, status) values (${o!.id}, ${s.group}, ${s.date}, 'rendering') returning id`;
    for (const [i, slug] of s.designs.entries()) {
      await t`insert into group_design (group_id, design_id, position, ruled_out) values (${g!.id}, ${design(slug)}, ${i}, ${s.ruledOut.includes(slug)})`;
    }
    // The budget is exactly what these previews cost, so there is nothing left to spend.
    await post(t, g!.id, null, "manual_topup", s.people.reduce((n, p) => n + p.previews.length, 0));
    for (const [i, p] of s.people.entries()) {
      const [m] = await t<{ id: string }[]>`
        insert into member (group_id, display_name, size_label, position, state) values (${g!.id}, ${p.name}, ${p.size}, ${i}, 'ready') returning id`;
      const invite = randomUUID();
      await t`insert into invite_token (id, member_id, token_hash, expires_at, used_at)
              values (${invite}, ${m!.id}, ${sha256(linkToken("invite", invite))}, now() + ${DEMO_DAYS} * interval '1 day', now())`;
      const [c] = await t<{ id: string }[]>`
        insert into consent_event (member_id, version, wording) values (${m!.id}, 'demo', ${NOBODY}) returning id`;
      const [photo] = await t<{ id: string }[]>`
        insert into photo (member_id, consent_event_id, storage_key, width, height, bytes, sha256, delete_after)
        values (${m!.id}, ${c!.id}, ${`demo/${p.name.toLowerCase()}.jpg`}, ${p.width}, ${p.height}, ${p.bytes}, ${p.sha256}, now() + ${DEMO_DAYS + 1} * interval '1 day') returning id`;
      for (const v of p.previews) {
        const id = randomUUID();
        await t`
          insert into render (id, group_id, member_id, design_id, consent_event_id, photo_id, idempotency_key, status, result_storage_key,
                              result_type, attempts, started_at, finished_at, cutout_state, cutout_key, colour_match)
          values (${id}, ${g!.id}, ${m!.id}, ${design(v.design)}, ${c!.id}, ${photo!.id}, ${`demo-${id}`}, 'success', ${`demo/${v.file}.jpg`},
                  'image/jpeg', 1, ${v.madeAt}, ${v.madeAt}, 'ready', ${`demo/${v.file}.cut.webp`}, ${v.colour})`;
        await post(t, g!.id, id, "reserve", -1);
        await settle(t, g!.id, id, "spend");
        if (v.says) await t`insert into reaction (member_id, design_id, verdict, note) values (${m!.id}, ${design(v.design)}, ${v.says}, ${v.note ?? null})`;
      }
    }
    return { organizerId: o!.id, groupId: g!.id };
  });
}

/** Runs with the hourly clean-up. */
export async function purgeDemos() {
  await tx(async (t) => {
    await lock(t, LOCK.ledger);
    const old = await t<{ id: string }[]>`select id from organizer where is_demo and created_at < now() - ${DEMO_DAYS} * interval '1 day'`;
    if (!old.length) return;
    const who = old.map((o) => o.id);
    const groups = (await t<{ id: string }[]>`select id from "group" where organizer_id = any(${who})`).map((g) => g.id);
    const members = (await t<{ id: string }[]>`select id from member where group_id = any(${groups})`).map((m) => m.id);
    await t`delete from order_sheet where group_id = any(${groups})`;
    await t`delete from decision_wear where member_id = any(${members})`;
    await t`delete from decision where group_id = any(${groups})`;
    await t`delete from reaction where member_id = any(${members})`;
    await t`delete from credit_ledger where group_id = any(${groups})`;
    await t`delete from render where group_id = any(${groups})`;
    await t`delete from photo where member_id = any(${members})`;
    await t`delete from consent_event where member_id = any(${members})`;
    await t`delete from invite_token where member_id = any(${members})`;
    await t`delete from member where group_id = any(${groups})`;
    await t`delete from group_design where group_id = any(${groups})`;
    await t`delete from "group" where id = any(${groups})`;
    await t`delete from organizer where id = any(${who})`;
  });
}
