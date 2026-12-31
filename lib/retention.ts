import { db, type Tx } from "./db";
import { purgeDemos } from "./demo";
import { settle } from "./ledger";
import { storage } from "./storage";

/**
 * Deletes a member's photo, her Clothsy image ids and every preview made from it. Returns the
 * storage keys: the caller deletes the objects after commit. The caller holds LOCK.ledger.
 */
export async function erasePhotoAndRenders(t: Tx, memberId: string): Promise<string[]> {
  const renders = await t<{ id: string; group_id: string; status: string; source: string; started: boolean; key: string | null; cutout_key: string | null }[]>`
    select r.id, r.group_id, r.status, r.source, r.result_storage_key as key, r.cutout_key,
           (r.clothsy_tryon_id is not null or exists (
             select 1 from api_call a where a.render_id = r.id and a.endpoint = 'POST /tryons'
               and (a.http_status is null or a.http_status not between 400 and 499))) as started
    from render r where r.member_id = ${memberId} for update`;
  for (const r of renders) {
    // Once a start was sent, Clothsy will most likely charge for it, so count it as spent.
    if (r.source === "api") await settle(t, r.group_id, r.id, r.started ? "spend" : "refund");
  }
  await t`delete from decision_wear where member_id = ${memberId}`;
  await t`delete from reaction where member_id = ${memberId}`;
  await t`delete from render where member_id = ${memberId}`;
  const photos = await t<{ storage_key: string }[]>`delete from photo where member_id = ${memberId} returning storage_key`;
  return [...new Set([...photos.map((p) => p.storage_key), ...renders.flatMap((r) => [r.key ?? [], r.cutout_key ?? []].flat())])];
}

export async function deleteObjects(keys: string[]) {
  for (const k of keys) await storage.delete(k);
}

/** Runs hourly in the worker. Objects go first: if that fails, the row stays and is tried again. */
export async function purgeExpired() {
  const photos = await db()<{ id: string; storage_key: string }[]>`
    select id, storage_key from photo p where delete_after < now()
      and not exists (select 1 from render r where r.photo_id = p.id and r.status in ('starting','polling'))`;
  for (const p of photos) {
    await storage.delete(p.storage_key);
    await db()`delete from photo where id = ${p.id}`;
  }
  const renders = await db()<{ id: string; result_storage_key: string; cutout_key: string | null }[]>`
    select id, result_storage_key, cutout_key from render where delete_after < now() and result_storage_key is not null`;
  for (const r of renders) {
    await storage.delete(r.result_storage_key);
    if (r.cutout_key) await storage.delete(r.cutout_key);
    await db()`update render set status = 'expired', result_storage_key = null, cutout_key = null, cutout_state = null where id = ${r.id}`;
  }
  await purgeDemos();
  await db()`delete from clothsy_image where expires_at < now()`;
  await db()`delete from session where expires_at < now()`;
  // Polls are most of the log and only matter while someone is debugging.
  await db()`delete from api_call where endpoint = 'GET /tryons/{id}' and created_at < now() - interval '14 days'`;
  if (photos.length || renders.length) {
    console.log(`[retention] deleted ${photos.length} photos and ${renders.length} previews`);
  }
}

