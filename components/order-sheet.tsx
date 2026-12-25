import { db } from "@/lib/db";
import { longDate, rupees } from "@/lib/format";
import type { Sheet } from "@/lib/orders";

/** The document a shop keeps. `phones` is only passed on the organizer's own copy. */
export async function OrderSheet({ sheet, phones, token }: { sheet: Sheet; phones?: Record<string, string | null>; token?: string }) {
  const s = sheet.snapshot;
  const ids = s.members.flatMap((m) => m.renderId ?? []);
  // Previews can be gone by now: deleted by the person, or past the 30 days.
  const alive = new Set((await db()<{ id: string }[]>`select id from render where id = any(${ids}::uuid[]) and status = 'success'`).map((r) => r.id));
  const q = (w: number) => `?w=${w}${token ? `&o=${token}` : ""}`;
  const sizes = new Map<string, number>();
  for (const m of s.members) sizes.set(m.size ?? "Not given", (sizes.get(m.size ?? "Not given") ?? 0) + 1);
  const n = s.members.length;
  const cols = n <= 6 ? "grid-cols-3" : n <= 12 ? "grid-cols-4" : "grid-cols-5";
  const height = `sheet-preview ${n <= 3 ? "aspect-[3/4]" : "aspect-[4/5]"}`;
  // On paper the previews share what is left of one A4 page. Past 15 people it runs to a second.
  const rows = Math.ceil(n / (n <= 6 ? 3 : n <= 12 ? 4 : 5));
  const printHeight = `${Math.max(28, Math.min(85, Math.floor(146 / rows) - 21))}mm`;

  return (
    <article className="sheet mx-auto max-w-3xl border border-line bg-white p-5 sm:p-8">
      <div className="hem" />
      <header className="mt-4 flex flex-wrap items-start justify-between gap-x-8 gap-y-2">
        <div>
          <p className="text-soft">Group order</p>
          <h1 className="break-words !text-3xl">{s.groupName}</h1>
          <p>For {s.organizerName}{s.eventDate && <>, needed for {longDate(s.eventDate)}</>}</p>
        </div>
        <p className="text-sm text-soft">
          Order {sheet.group_id.slice(0, 6).toUpperCase()}, version {sheet.version}<br />
          Design chosen {longDate(sheet.decided_at)}<br />Issued {longDate(sheet.created_at)}
        </p>
      </header>

      <section className="sheet-item mt-5 grid grid-cols-[6.5rem_1fr] gap-5 border-y border-line py-4 sm:grid-cols-[7.5rem_1fr_auto]">
        <img src={`/api/img/design/${s.design.id}${q(480)}`} alt={s.design.name} className="stage aspect-square w-full object-contain p-1" />
        <div>
          <h2 className="!text-2xl">{s.design.name}</h2>
          <p>{s.design.garment}</p>
          {s.design.fabric && <p className="text-soft">{s.design.fabric}</p>}
          {s.design.priceInr !== null && (
            <p className="mt-1">{rupees(s.design.priceInr)} each, {rupees(s.design.priceInr * n)} for {n}{s.design.sample && <span className="text-soft"> (sample prices)</span>}</p>
          )}
        </div>
        <table className="col-span-2 self-start text-left sm:col-span-1">
          <caption className="sr-only">Pieces by size</caption>
          <thead><tr className="border-b border-ink"><th scope="col" className="pr-8 font-semibold">Size</th><th scope="col" className="text-right font-semibold">Pieces</th></tr></thead>
          <tbody>
            {[...sizes].map(([size, count]) => <tr key={size}><td className="pr-8">{size}</td><td className="text-right tabular-nums">{count}</td></tr>)}
            <tr className="border-t border-line font-semibold"><td className="pr-8">Total</td><td className="text-right tabular-nums">{n}</td></tr>
          </tbody>
        </table>
      </section>

      <ul className={`mt-5 grid ${cols} gap-x-4 gap-y-4`} style={{ "--print-h": printHeight } as React.CSSProperties}>
        {s.members.map((m) => (
          <li key={m.memberId} className="sheet-item">
            {m.renderId && alive.has(m.renderId) ? (
              <figure>
                <img src={`/api/img/render/${m.renderId}${q(480)}`} alt={`AI-generated preview of ${m.name} wearing the ${s.design.name}`} className={`stage ${height} w-full object-cover object-top`} />
                <figcaption className="whitespace-nowrap text-[0.7rem] leading-tight text-soft">AI-generated try-on</figcaption>
              </figure>
            ) : (
              <div className={`stage flex ${height} items-center justify-center px-2 text-center text-sm text-soft`}>{m.renderId ? "Preview deleted" : "No preview"}</div>
            )}
            <p className="mt-1 break-words font-semibold leading-tight">{m.name}</p>
            <p>Size: {m.size ?? "not given"}</p>
            {phones?.[m.memberId] && <p className="text-sm text-soft">+{phones[m.memberId]}</p>}
          </li>
        ))}
      </ul>
      <p className="mt-5 border-t border-line pt-3 text-sm text-soft">
        Previews are AI-generated from each person's photo. They show drape and colour, and may differ from the real garment. Sizes were given by the organizer, not worked out from the previews.
      </p>
    </article>
  );
}
