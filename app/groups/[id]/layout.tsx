import { notFound } from "next/navigation";
import { Footer, Header } from "@/components/chrome";
import { Tabs } from "@/components/tabs";
import { requireOrganizer } from "@/lib/auth";
import { longDate } from "@/lib/format";
import { ownGroup } from "@/lib/groups";

export default async function GroupLayout({ children, params }: { children: React.ReactNode; params: Promise<{ id: string }> }) {
  const me = await requireOrganizer();
  const g = await ownGroup(me.id, (await params).id);
  if (!g) notFound();
  return (
    <>
      <Header me={me} />
      <div className="no-print border-b border-line">
        <div className="page pt-5">
          <h1 className="break-words">{g.name}</h1>
          {g.event_date && <p className="text-soft">{longDate(g.event_date)}</p>}
          <div className="mt-2"><Tabs groupId={g.id} /></div>
        </div>
      </div>
      <main className="page pt-6">{children}</main>
      <Footer />
    </>
  );
}
