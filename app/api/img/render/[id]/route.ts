import { canSeeGroup } from "@/lib/access";
import { db } from "@/lib/db";
import { isUuid } from "@/lib/groups";
import { notFound, serveImage } from "@/lib/serve-image";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) return notFound();
  const [r] = await db()<{ group_id: string; result_storage_key: string }[]>`
    select group_id, result_storage_key from render where id = ${id} and status = 'success'`;
  if (!r || !(await canSeeGroup(req, r.group_id, id))) return notFound();
  return serveImage(r.result_storage_key, req);
}
