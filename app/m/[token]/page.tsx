import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { Header } from "@/components/chrome";
import { MemberForm } from "@/components/member-form";
import { Reactions } from "@/components/reactions";
import { Withdraw } from "@/components/withdraw";
import { consentFor, type Lang, RETENTION_DAYS } from "@/lib/consent";
import { findInvite, ownPreviews } from "@/lib/groups";
import { memberText } from "@/lib/member-text";

export const metadata: Metadata = { title: "Your photo" };
export const dynamic = "force-dynamic";

export default async function MemberPage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ lang?: string }> }) {
  const { token } = await params;
  const asked = (await searchParams).lang;
  const phone = (await headers()).get("accept-language") ?? "";
  const lang: Lang = asked === "hi" || (asked !== "en" && /^hi\b/i.test(phone)) ? "hi" : "en";
  const t = memberText(lang);
  const i = await findInvite(token);
  const previews = i ? await ownPreviews(i) : [];
  const takesPhoto = i && !i.expired && !i.used && !i.closed;
  const consent = consentFor(lang);
  return (
    <>
      <Header />
      <main className="page max-w-lg pb-12 pt-4" lang={lang}>
        <p className="mb-4 text-right"><Link className="link inline-flex min-h-9 items-center" replace lang={lang === "hi" ? "en" : "hi"} href={`/m/${token}?lang=${lang === "hi" ? "en" : "hi"}`}>{t.other}</Link></p>
        {!i ? (
          <>
            <h1>{t.badTitle}</h1>
            <p className="mt-3">{t.badBody}</p>
          </>
        ) : takesPhoto ? (
          <>
            <h1>{t.hi(i.display_name)}</h1>
            <p className="mt-3 text-lg">{t.why(i.organizer_name, i.group_name)}</p>
            {i.photo_rejected && <p className="mt-4 rounded-md bg-rust/10 px-3 py-2 text-rust">{t.rejected}</p>}
            {i.has_photo && !i.photo_rejected && <p className="mt-4 rounded-md bg-cloth px-3 py-2">{t.replace}</p>}
            <MemberForm token={token} lang={lang} version={consent.version} wording={consent.wording.split("\n")} />
          </>
        ) : previews.length > 0 ? (
          <>
            <h1>{t.seeTitle(i.display_name)}</h1>
            <p className="mt-3 text-lg">{i.closed ? t.over : t.onlyThem(i.organizer_name)}</p>
            <Reactions token={token} lang={lang} previews={previews} closed={i.closed} />
          </>
        ) : i.has_photo ? (
          <>
            <h1>{t.thanks(i.display_name)}</h1>
            <p className="mt-3 text-lg">{t.next(i.organizer_name)}</p>
          </>
        ) : (
          <>
            <h1>{i.expired ? t.expired : t.closed}</h1>
            <p className="mt-3">{i.expired ? t.askNew(i.organizer_name) : t.noMore}</p>
          </>
        )}
        {i?.has_photo && <Withdraw token={token} lang={lang} days={RETENTION_DAYS} />}
        <p className="hint mt-10"><Link className="underline underline-offset-2" href="/privacy">{t.privacy}</Link></p>
      </main>
    </>
  );
}
