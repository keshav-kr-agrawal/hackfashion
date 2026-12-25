import { notFound } from "next/navigation";
import { Board } from "@/components/board";
import { SharePanel } from "@/components/share-panel";
import { requireOrganizer } from "@/lib/auth";
import { boardData } from "@/lib/board";
import { boardUrl, ownGroup } from "@/lib/groups";

export default async function BoardPage({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireOrganizer();
  const g = await ownGroup(me.id, (await params).id);
  if (!g) notFound();
  const data = await boardData(g, true);
  return (
    <>
      <Board groupId={g.id} initial={data} feed={`/api/groups/${g.id}/board`} />
      {data.designs.length > 0 && data.members.length > 0 && <SharePanel groupId={g.id} url={boardUrl(g)} name={g.name} />}
    </>
  );
}
