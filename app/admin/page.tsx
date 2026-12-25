import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { setPausedAction } from "@/app/actions";
import { Footer, Header } from "@/components/chrome";
import { ActionButton } from "@/components/ui";
import { requireOrganizer } from "@/lib/auth";
import { accountCredits } from "@/lib/clothsy";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { appCreditsLeft } from "@/lib/ledger";

export const metadata: Metadata = { title: "Operator" };
export const dynamic = "force-dynamic";

export default async function Admin() {
  const me = await requireOrganizer();
  if (!me.is_admin) notFound();
  const q = db();
  const [live, left, [s], failures, calls] = await Promise.all([
    accountCredits(10_000),
    appCreditsLeft(q),
    q<{ paused: boolean; reason: string | null; starts: number; polls: number; queued: number; running: number }[]>`
      select paused, reason,
        (select count(*)::int from api_call where endpoint = 'POST /tryons' and created_at > now() - interval '1 minute') as starts,
        (select count(*)::int from api_call where endpoint = 'GET /tryons/{id}' and created_at > now() - interval '1 minute') as polls,
        (select count(*)::int from render where status = 'queued') as queued,
        (select count(*)::int from render where status in ('starting','polling')) as running
      from engine_state`,
    q<{ code: string; n: number; last: Date }[]>`
      select error_code as code, count(*)::int as n, max(finished_at) as last from render where status = 'failed' group by 1 order by 2 desc`,
    q<{ id: string; endpoint: string; http_status: number | null; code: string | null; latency_ms: number | null; created_at: Date }[]>`
      select * from api_call order by id desc limit 40`,
  ]);
  const stats: [string, string][] = [
    ["Clothsy account", live === null ? "Can't read" : `${live} credits`],
    ["Left under CREDIT_BUDGET", `${left} of ${env.creditBudget}`],
    ["Started in the last minute", `${s!.starts} of ${env.maxStartsPerMinute}`],
    ["Polls in the last minute", `${s!.polls} of ${env.maxPollsPerMinute}`],
    ["Waiting", String(s!.queued)],
    ["Running", String(s!.running)],
  ];
  return (
    <>
      <Header me={me} />
      <main className="page pt-8">
        <h1>Operator</h1>
        {env.demoMode && <p className="mt-3 bg-marigold/15 px-3 py-2">Demo mode is on. Only replays run, and nothing is sent to Clothsy.</p>}
        <section className="mt-5 flex flex-wrap items-center justify-between gap-4 rounded-lg border border-line p-4">
          <div>
            <h2>{s!.paused ? "Spending is off" : "Spending is on"}</h2>
            <p className="text-soft">{s!.paused ? `${s!.reason ?? ""} The queue is kept.` : "Turning it off stops new try-ons at once. Ones already started still finish."}</p>
          </div>
          <ActionButton className={`btn ${s!.paused ? "btn-main" : "border-rust text-rust"}`} action={setPausedAction.bind(null, !s!.paused)}>
            {s!.paused ? "Turn spending on" : "Stop all spending"}
          </ActionButton>
        </section>
        <dl className="mt-6 grid grid-cols-2 gap-5 sm:grid-cols-3">
          {stats.map(([k, v]) => <div key={k}><dt className="text-sm text-soft">{k}</dt><dd className="text-xl font-semibold tabular-nums">{v}</dd></div>)}
        </dl>

        <h2 className="mt-10">Failed previews by code</h2>
        {failures.length === 0 ? <p className="mt-1 text-soft">None.</p> : (
          <ul className="mt-2">{failures.map((f) => <li key={f.code} className="flex justify-between gap-4 border-b border-line py-2"><code>{f.code}</code><span className="tabular-nums">{f.n}</span></li>)}</ul>
        )}

        <h2 className="mt-10">Latest API calls</h2>
        <div className="mt-2 overflow-x-auto">
          <table className="w-full min-w-[34rem] text-left text-sm">
            <thead><tr className="border-b border-ink">{["Time (UTC)", "Call", "Status", "Code", "Took"].map((h) => <th key={h} scope="col" className="py-2 pr-4 font-semibold">{h}</th>)}</tr></thead>
            <tbody>
              {calls.map((c) => (
                <tr key={c.id} className="border-b border-line">
                  <td className="py-1.5 pr-4 tabular-nums">{c.created_at.toISOString().slice(5, 19).replace("T", " ")}</td>
                  <td className="pr-4"><code>{c.endpoint}</code></td>
                  <td className="pr-4 tabular-nums">{c.http_status === null ? "running" : c.http_status || "no answer"}</td>
                  <td className="pr-4">{c.code}</td>
                  <td className="tabular-nums">{c.latency_ms !== null && `${c.latency_ms} ms`}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </main>
      <Footer />
    </>
  );
}
