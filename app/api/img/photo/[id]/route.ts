import { currentOrganizer } from "@/lib/auth";
import { db } from "@/lib/db";
import { isUuid } from "@/lib/groups";
import { notFound, serveImage } from "@/lib/serve-image";

/** A member's own photo, by member id. Only the organizer of her group can see it. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const me = await currentOrganizer();
  if (!me || !isUuid(id)) return notFound();
  const [p] = await db()<{ storage_key: string }[]>`
    select p.storage_key from photo p join member m on m.id = p.member_id join "group" g on g.id = m.group_id
    where m.id = ${id} and m.deleted_at is null and g.organizer_id = ${me.id}`;
  return p ? serveImage(p.storage_key, req) : notFound();
}
