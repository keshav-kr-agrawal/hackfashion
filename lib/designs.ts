import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { db, lock, LOCK, tx } from "./db";
import { UserError } from "./errors";
import { cleanPhoto } from "./images";
import { cancelWhere } from "./engine/queue";
import { storage } from "./storage";

export const MAX_DESIGNS = 3;

export interface Design {
  id: string; slug: string | null; name: string; title_for_api: string; price_inr: number | null;
  fabric_note: string | null; licence_source: string; status: "ready" | "rejected_by_api" | "retired";
  /** How many real renders of this garment have come back. */
  rendered: number;
  chosen: boolean;
}

interface CatalogueEntry {
  slug: string; name: string; title_for_api: string; price_inr: number; fabric_note: string; accession: string;
}

/** Updates the text of shipped designs but never their status: that is what the API told us. */
export async function seedCatalogue(root = process.cwd()) {
  const list = JSON.parse(await readFile(path.join(root, "catalogue/catalogue.json"), "utf8")) as CatalogueEntry[];
  for (const d of list) {
    await db()`
      insert into design (slug, name, title_for_api, price_inr, fabric_note, garment_storage_key, licence_source)
      values (${d.slug}, ${d.name}, ${d.title_for_api}, ${d.price_inr}, ${d.fabric_note}, ${`catalogue/${d.slug}.jpg`},
              ${`CC0, The Cleveland Museum of Art, https://clevelandart.org/art/${d.accession}`})
      on conflict (slug) do update set name = excluded.name, title_for_api = excluded.title_for_api,
        price_inr = excluded.price_inr, fabric_note = excluded.fabric_note, licence_source = excluded.licence_source`;
  }
}

/** The shipped catalogue plus the organizer's own uploads, marked with what this group chose. */
export async function listDesigns(organizerId: string, groupId: string): Promise<Design[]> {
  return db()<Design[]>`
    select d.*, gd.group_id is not null as chosen,
           (select count(*)::int from render r where r.design_id = d.id and r.source = 'api'
              and r.status in ('success','expired')) as rendered
    from design d left join group_design gd on gd.design_id = d.id and gd.group_id = ${groupId}
    where d.status <> 'retired' and (d.slug is not null or d.organizer_id = ${organizerId})
    order by d.organizer_id is null, d.created_at desc, d.name`;
}

export async function toggleDesign(organizerId: string, groupId: string, designId: string, on: boolean) {
  await tx(async (t) => {
    await lock(t, LOCK.ledger);
    if (!on) {
      const [r] = await t`select 1 from render where group_id = ${groupId} and design_id = ${designId}
                          and status in ('starting','polling','success')`;
      if (r) throw new UserError("This design already has previews on the board, so it stays.");
      await cancelWhere(t, t`group_id = ${groupId} and design_id = ${designId}`, "The design was taken off the board.");
      await t`delete from group_design where group_id = ${groupId} and design_id = ${designId}`;
      return;
    }
    const [d] = await t`select 1 from design where id = ${designId} and status = 'ready'
                        and (slug is not null or organizer_id = ${organizerId})`;
    if (!d) throw new UserError("That design isn't available.");
    const [n] = await t<{ n: number }[]>`
      select count(*)::int as n from group_design where group_id = ${groupId} and design_id <> ${designId}`;
    if (n!.n >= MAX_DESIGNS) throw new UserError(`Compare up to ${MAX_DESIGNS} designs. Take one off first.`);
    await t`insert into group_design (group_id, design_id, position)
            values (${groupId}, ${designId}, (select coalesce(max(position), 0) + 1 from group_design where group_id = ${groupId}))
            on conflict do nothing`;
  });
}

/** Stops spending on a design without losing what it already showed. Queued previews are refunded. */
export async function ruleOut(groupId: string, designId: string, out: boolean) {
  await tx(async (t) => {
    await lock(t, LOCK.ledger);
    await t`update group_design set ruled_out = ${out} where group_id = ${groupId} and design_id = ${designId}`;
    if (out) await cancelWhere(t, t`group_id = ${groupId} and design_id = ${designId}`, "This design was ruled out.");
  });
}

export async function uploadDesign(
  organizerId: string,
  input: { name: string; title: string; price: number | null; fabric: string | null; bytes: Uint8Array; rights: boolean },
): Promise<string> {
  if (!input.rights) throw new UserError("Confirm that you may use this garment image.");
  const name = input.name.trim().slice(0, 80);
  const title = input.title.trim();
  if (!name) throw new UserError("Give the design a name.");
  if (!title || title.length > 120) throw new UserError("Say what kind of garment it is, in up to 120 characters.");
  const img = await cleanPhoto(input.bytes);
  const id = randomUUID();
  const key = `garments/${organizerId}/${id}.jpg`;
  await storage.put(key, img.bytes, "image/jpeg");
  await db()`
    insert into design (id, organizer_id, name, title_for_api, price_inr, fabric_note, garment_storage_key, licence_source)
    values (${id}, ${organizerId}, ${name}, ${title}, ${input.price}, ${input.fabric}, ${key},
            'Uploaded by the organizer, who confirmed they have the right to use it')`;
  return id;
}
