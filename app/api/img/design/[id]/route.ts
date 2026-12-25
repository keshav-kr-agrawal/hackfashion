import { canSeeGroup } from "@/lib/access";
import { currentOrganizer } from "@/lib/auth";
import { db } from "@/lib/db";
import { isUuid } from "@/lib/groups";
import { notFound, serveImage } from "@/lib/serve-image";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) return notFound();
  const [d] = await db()<{ slug: string | null; organizer_id: string | null; garment_storage_key: string }[]>`
    select slug, organizer_id, garment_storage_key from design where id = ${id}`;
  if (!d) return notFound();
  if (d.slug) return serveImage(d.garment_storage_key, req, "public");
  if ((await currentOrganizer())?.id === d.organizer_id) return serveImage(d.garment_storage_key, req);
  for (const g of await db()<{ group_id: string }[]>`select group_id from group_design where design_id = ${id}`) {
    if (await canSeeGroup(req, g.group_id)) return serveImage(d.garment_storage_key, req);
  }
  return notFound();
}
