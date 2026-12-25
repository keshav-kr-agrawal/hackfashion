import { canSeeGroup } from "@/lib/access";
import { db } from "@/lib/db";
import { isUuid } from "@/lib/groups";
import { notFound, serveImage } from "@/lib/serve-image";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) return notFound();
  const [r] = await db()<{ group_id: string; result_storage_key: string; cutout_key: string | null }[]>`
    select r.group_id, r.result_storage_key, o.cutout_key from render r join render o on o.id = coalesce(r.replay_of, r.id)
    where r.id = ${id} and r.status = 'success'`;
  if (!r || !(await canSeeGroup(req, r.group_id, id))) return notFound();
  if (new URL(req.url).searchParams.has("cut")) return r.cutout_key ? serveImage(r.cutout_key, req) : notFound();
  return serveImage(r.result_storage_key, req);
}
