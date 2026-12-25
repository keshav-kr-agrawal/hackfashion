import type { Metadata } from "next";
import { Board } from "@/components/board";
import { Footer, Header } from "@/components/chrome";
import { boardData } from "@/lib/board";
import { longDate } from "@/lib/format";
import { findSharedGroup } from "@/lib/groups";

export const metadata: Metadata = { title: "Group board" };
export const dynamic = "force-dynamic";

export default async function SharedBoard({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const g = await findSharedGroup(token);
  return (
    <>
      <Header />
      <main className="page pt-4">
        {g ? (
          <>
            <h1 className="break-words">{g.name}</h1>
            <p className="mb-6 text-soft">{g.event_date && `${longDate(g.event_date)}. `}Everyone, in every design being considered.</p>
            <Board groupId={g.id} initial={await boardData(g, false)} feed={`/api/b/${token}/board`} token={token} />
          </>
        ) : (
          <>
            <h1>This board isn't shared</h1>
            <p className="mt-3">The link was turned off or has expired. Ask the organizer for a new one.</p>
          </>
        )}
      </main>
      <Footer />
    </>
  );
}
