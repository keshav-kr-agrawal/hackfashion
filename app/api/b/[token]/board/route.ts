import { boardData } from "@/lib/board";
import { findSharedGroup } from "@/lib/groups";

export async function GET(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  const group = await findSharedGroup((await params).token);
  if (!group) return Response.json({ error: "Not found" }, { status: 404 });
  return Response.json(await boardData(group, false), { headers: { "Cache-Control": "no-store" } });
}
