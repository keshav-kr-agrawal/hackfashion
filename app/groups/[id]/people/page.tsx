import { notFound } from "next/navigation";
import { People, type Row } from "@/components/people";
import { requireOrganizer } from "@/lib/auth";
import { inviteUrl, listMembers, ownGroup, previewCounts } from "@/lib/groups";

export default async function PeoplePage({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireOrganizer();
  const g = await ownGroup(me.id, (await params).id);
  if (!g) notFound();
  const [members, counts] = await Promise.all([listMembers(g.id), previewCounts(g.id)]);
  const rows: Row[] = members.map((m) => ({
    previews: counts.get(m.id)?.ready ?? 0, answered: counts.get(m.id)?.answered ?? 0,
    id: m.id, name: m.display_name, size: m.size_label ?? "", phone: m.phone ?? "", hasPhoto: m.has_photo, rejected: m.photo_rejected,
    expired: !m.invite_expires_at || m.invite_expires_at < new Date(), used: Boolean(m.invite_used_at), url: m.invite_id ? inviteUrl(m.invite_id) : null,
  }));
  return <People groupId={g.id} groupName={g.name} organizer={me.name} rows={rows} closed={["decided", "ordered"].includes(g.status)} />;
}
