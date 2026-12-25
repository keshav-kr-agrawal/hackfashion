import Link from "next/link";
import { notFound } from "next/navigation";
import { issueSheetAction } from "@/app/actions";
import { OrderSheet } from "@/components/order-sheet";
import { ActionButton, CopyButton, PrintButton } from "@/components/ui";
import { requireOrganizer } from "@/lib/auth";
import { listMembers, ownGroup } from "@/lib/groups";
import { currentDecision, latestSheet, sheetUrl } from "@/lib/orders";

export default async function OrderPage({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireOrganizer();
  const g = await ownGroup(me.id, (await params).id);
  if (!g) notFound();
  const open = !["decided", "ordered"].includes(g.status);
  const [sheet, decision, members] = await Promise.all([latestSheet(g.id), currentDecision(g.id), listMembers(g.id)]);
  if (open || !decision) {
    return (
      <div className="rounded-lg bg-cloth px-5 py-10">
        <h2>Choose a design first</h2>
        <p className="mt-1 text-soft">The order sheet is made from the design you choose on the board.</p>
        <Link className="btn btn-main mt-5" href={`/groups/${g.id}`}>Go to the board</Link>
      </div>
    );
  }
  const noSize = members.filter((m) => !m.size_label).map((m) => m.display_name);
  const missing = noSize.length > 0 && (
    <p className="mb-4 rounded-md bg-marigold/15 px-3 py-2">No size for {noSize.join(", ")}. <Link className="link" href={`/groups/${g.id}/people`}>Add sizes</Link></p>
  );
  const issue = issueSheetAction.bind(null, g.id);
  if (!sheet || g.status !== "ordered") {
    return (
      <>
        {missing}
        <h2>Make the order sheet</h2>
        <p className="mb-4 mt-1 max-w-prose text-soft">One page with the design, everyone's size and their preview. It's fixed when you make it, so you and the shop are looking at the same thing.</p>
        <ActionButton className="btn btn-main" action={issue}>Make the order sheet</ActionButton>
      </>
    );
  }
  const url = sheetUrl(sheet.id);
  return (
    <>
      <div className="no-print">
        {missing}
        <div className="mb-3 flex flex-wrap gap-3">
          <PrintButton />
          <a className="btn" target="_blank" rel="noreferrer" href={`https://wa.me/?text=${encodeURIComponent(`Order for ${g.name}: ${url}`)}`}>Send to the shop</a>
          <CopyButton text={url}>Copy shop link</CopyButton>
          <ActionButton action={issue} confirm="Make a new version from the current names and sizes? The shop link for this version stops working.">Make a new version</ActionButton>
        </div>
        <p className="hint mb-6">The shop's copy leaves out phone numbers. Names and sizes you change later appear only in a new version.</p>
      </div>
      <OrderSheet sheet={sheet} phones={Object.fromEntries(members.map((m) => [m.id, m.phone]))} />
    </>
  );
}
