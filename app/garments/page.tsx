import type { Metadata } from "next";
import { Footer, Header } from "@/components/chrome";
import { currentOrganizer } from "@/lib/auth";
import { db } from "@/lib/db";

export const metadata: Metadata = { title: "About the garments" };
export const dynamic = "force-dynamic";

export default async function Garments() {
  const rows = await db()<{ id: string; name: string; licence_source: string }[]>`
    select id, name, licence_source from design where slug is not null order by name`;
  return (
    <>
      <Header me={await currentOrganizer()} />
      <main className="page pt-8">
        <h1>About the garments</h1>
        <p className="mt-3 max-w-prose">
          The designs that come with Ek Jaisa are photographs from the open collection of The Cleveland Museum of Art, released under CC0. They were made in India between the 1700s and the early 1900s. They aren't for sale here, and their prices are samples.
        </p>
        <ul className="mt-6 grid grid-cols-2 gap-5 sm:grid-cols-4 lg:grid-cols-5">
          {rows.map((r) => {
            const url = r.licence_source.split(", ").at(-1)!;
            return (
              <li key={r.id}>
                <img src={`/api/img/design/${r.id}?w=480`} alt="" loading="lazy" className="aspect-square w-full object-contain object-bottom" />
                <p className="mt-1 font-medium">{r.name}</p>
                <a className="link text-sm" href={url} rel="noreferrer" target="_blank">Museum record {url.split("/").at(-1)}</a>
              </li>
            );
          })}
        </ul>
      </main>
      <Footer />
    </>
  );
}
