import type { Metadata } from "next";
import Link from "next/link";
import { Header } from "@/components/chrome";
import { MemberForm } from "@/components/member-form";
import { Withdraw } from "@/components/withdraw";
import { CONSENT_VERSION, CONSENT_WORDING, RETENTION_DAYS } from "@/lib/consent";
import { findInvite } from "@/lib/groups";

export const metadata: Metadata = { title: "Add your photo" };
export const dynamic = "force-dynamic";

export default async function MemberPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const i = await findInvite(token);
  const takesPhoto = i && !i.expired && !i.used && !i.closed;
  return (
    <>
      <Header />
      <main className="page max-w-lg pb-12 pt-6">
        {!i ? (
          <>
            <h1>This link doesn't work</h1>
            <p className="mt-3">It may have been replaced by a newer one. Ask the person who sent it for a new link.</p>
          </>
        ) : takesPhoto ? (
          <>
            <h1>Hi {i.display_name}, add one photo</h1>
            <p className="mt-3 text-lg">
              {i.organizer_name} is choosing the outfit for {i.group_name} and wants to see each design on you.
            </p>
            {i.photo_rejected && <p className="mt-4 rounded-md bg-rust/10 px-3 py-2 text-rust">Your last photo couldn't be used. It needs to show only you, clearly, from head to toe.</p>}
            {i.has_photo && !i.photo_rejected && <p className="mt-4 rounded-md bg-cloth px-3 py-2">You already sent a photo. A new one replaces it and the previews made from it.</p>}
            <MemberForm token={token} version={CONSENT_VERSION} wording={CONSENT_WORDING.split("\n")} />
          </>
        ) : i.has_photo ? (
          <>
            <h1>Thanks, {i.display_name}. Your photo is in.</h1>
            <p className="mt-3 text-lg">{i.organizer_name} will show you how everyone looks. You can close this page.</p>
          </>
        ) : (
          <>
            <h1>{i.expired ? "This link has expired" : "This group has already chosen"}</h1>
            <p className="mt-3">{i.expired ? `Ask ${i.organizer_name} for a new link.` : "No more photos are needed."}</p>
          </>
        )}
        {i?.has_photo && <Withdraw token={token} days={RETENTION_DAYS} />}
        <p className="hint mt-10"><Link className="underline underline-offset-2" href="/privacy">How your photo is handled</Link></p>
      </main>
    </>
  );
}
