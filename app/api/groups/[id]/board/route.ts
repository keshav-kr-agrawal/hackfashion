import { currentOrganizer } from "@/lib/auth";
import { boardData } from "@/lib/board";
import { ownGroup } from "@/lib/groups";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const me = await currentOrganizer();
  const group = me && (await ownGroup(me.id, (await params).id));
  if (!group) return Response.json({ error: "Not found" }, { status: 404 });
  return Response.json(await boardData(group, true), { headers: { "Cache-Control": "no-store" } });
}
