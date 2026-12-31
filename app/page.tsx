import Link from "next/link";
import { openDemoAction } from "@/app/actions";
import { Footer, Header } from "@/components/chrome";
import { ActionForm, Submit } from "@/components/ui";
import { currentOrganizer } from "@/lib/auth";
import { db } from "@/lib/db";
import { env } from "@/lib/env";

export const dynamic = "force-dynamic";

export default async function Home() {
  const me = await currentOrganizer();
  const garments = await db()<{ id: string; name: string }[]>`
    select id, name from design where slug in ('rani-mirror-dress','marigold-dress','teal-mirror-dress','plum-mirror-dress','sea-green-mirror-dress','bottle-green-dress')
    order by array_position(array['teal-mirror-dress','rani-mirror-dress','marigold-dress','plum-mirror-dress','sea-green-mirror-dress','bottle-green-dress'], slug)`;
  return (
    <>
      <Header me={me} />
      <main className="page pt-8 md:pt-12">
        <div>
          <p className="font-display text-2xl text-bottle" lang="hi">एक जैसा</p>
          <h1 className="mt-2 text-4xl sm:text-5xl">See everyone in it before you buy six.</h1>
          <p className="mt-5 max-w-[34rem] text-lg text-soft">
            Buying one outfit for the whole family or team? Send each person a link. They add a photo, and you see everyone standing together in every design you're considering.
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            {me && <Link className="btn btn-main" href="/groups">{me.is_demo ? "Back to the demo" : "Your groups"}</Link>}
            {!me && (
              <>
                <ActionForm action={openDemoAction}><Submit busy="Opening the demo">Try the demo</Submit></ActionForm>
                <Link className="btn" href="/login?new=1">Start a group</Link>
                <Link className="btn" href="/login">Sign in</Link>
              </>
            )}
            {env.exampleBoardUrl && <a className="btn" href={env.exampleBoardUrl}>See a finished board</a>}
          </div>
          {!me && <p className="hint mt-3">The demo needs no account. You get a finished group of your own to play with.</p>}
        </div>
        <figure className="mt-10">
          <img src="/group.jpg" width={1600} height={1072} alt="Five women of different ages and builds standing together. Three wear a pink embroidered dress and two wear a yellow one." className="w-full" />
          <figcaption className="hint mt-2">Two of them said no to the pink dress and two said no to the yellow one. This is the mix nobody said no to. These five people are AI-generated, and what they wear are real Clothsy AI try-ons.</figcaption>
        </figure>
        <ul className="mt-10 grid grid-cols-3 bg-[#aaa6a2] sm:grid-cols-6">
          {garments.map((g) => (
            <li key={g.id}><img src={`/api/img/design/${g.id}?w=480`} alt={g.name} className="aspect-[3/4] w-full object-cover" /></li>
          ))}
        </ul>
        <ol className="mt-8 grid gap-x-8 gap-y-6 sm:grid-cols-2 lg:grid-cols-4">
          {[
            ["Each person sends one photo", "Their link works on any phone. No account and no app."],
            ["You see them together", "One picture of everyone, and the outfits change at a tap. Each person tells you privately if they'd wear it."],
            ["Not everyone likes it? Mix", "Alike doesn't have to mean identical. See the fewest designs that nobody said no to."],
            ["The shop gets the order", "One page with who wears what, the sizes and the previews you agreed on."],
          ].map(([t, d]) => (
            <li key={t}><h2 className="text-lg">{t}</h2><p className="mt-1 text-soft">{d}</p></li>
          ))}
        </ol>
      </main>
      <Footer />
    </>
  );
}
