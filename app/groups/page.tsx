import type { Metadata } from "next";
import Link from "next/link";
import { Footer, Header } from "@/components/chrome";
import { requireOrganizer } from "@/lib/auth";
import { longDate, people } from "@/lib/format";
import { listGroups } from "@/lib/groups";

export const metadata: Metadata = { title: "Your groups" };

const STATUS = { draft: "Collecting photos", collecting: "Collecting photos", rendering: "Comparing", decided: "Design chosen", ordered: "Order sheet made", archived: "Archived" };

export default async function Groups() {
  const me = await requireOrganizer();
  const groups = await listGroups(me.id);
  return (
    <>
      <Header me={me} />
      <main className="page pt-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h1>Your groups</h1>
          {groups.length > 0 && <Link className="btn btn-main" href="/groups/new">New group</Link>}
        </div>
        {groups.length === 0 ? (
          <div className="mt-6 rounded-lg bg-cloth px-5 py-10">
            <h2>No groups yet</h2>
            <p className="mt-1 text-soft">A group is everyone who will wear the same outfit.</p>
            <Link className="btn btn-main mt-5" href="/groups/new">Start a group</Link>
          </div>
        ) : (
          <ul className="mt-6 divide-y divide-line border-y border-line">
            {groups.map((g) => (
              <li key={g.id}>
                <Link href={g.status === "collecting" ? `/groups/${g.id}/people` : `/groups/${g.id}`} className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 py-4 hover:bg-cloth">
                  <span className="text-lg font-semibold">{g.name}</span>
                  <span className="text-soft">
                    {people(g.members)}, {g.photos} {g.photos === 1 ? "photo" : "photos"} in{g.event_date && `, ${longDate(g.event_date)}`}
                  </span>
                  <span className="w-full text-sm text-soft">{STATUS[g.status]}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </main>
      <Footer />
    </>
  );
}
