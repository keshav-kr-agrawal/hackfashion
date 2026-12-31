"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { cancelAction, decideAction, enqueueAction, raiseBudgetAction, reopenAction, replayAction, retryAction, ruleOutAction } from "@/app/actions";
import type { BoardData, Cell } from "@/lib/board";
import { describe, fairestMix, type Feeling, type Mix } from "@/lib/mix";
import { canStand, type Look, Together } from "./together";
import { ErrorNote, useRun } from "./ui";

type Design = BoardData["designs"][number];
type Person = BoardData["members"][number];

const rupees = (n: number) => `₹${n.toLocaleString("en-IN")}`;
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function Board({ groupId, initial, feed, token }: {
  groupId: string; initial: BoardData; feed: string; /** Set on the shared, read-only board. */ token?: string;
}) {
  const [data, setData] = useState(initial);
  const [offline, setOffline] = useState(false);
  const [view, setView] = useState<string | null>(null); // a design id: everyone side by side in it
  const [picked, setPicked] = useState<string | null>(null); // a design, or "mix": what the group picture shows
  const [swapped, setSwapped] = useState<Record<string, string>>({}); // her own changes to the suggested mix
  const [open, setOpen] = useState<{ member: string; design: string } | null>(null);
  useEffect(() => setData(initial), [initial]);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch(feed, { cache: "no-store" });
      if (!res.ok) throw new Error();
      setData(await res.json());
      setOffline(false);
    } catch {
      setOffline(true);
    }
  }, [feed]);

  // Quick while cells are landing, slow otherwise: photos arrive while she is looking at this.
  const gap = data.active > 0 || data.cutting ? 1500 : 10_000;
  useEffect(() => {
    const t = setInterval(() => document.visibilityState === "visible" && void refresh(), gap);
    return () => clearInterval(t);
  }, [gap, refresh]);

  const org = data.organizer;
  const cell = (m: string, d: string): Cell => data.cells[`${m}:${d}`] ?? { renderId: null, status: "empty" };
  const done = Object.values(data.cells).filter((c) => c.status === "done").length;
  const img = (c: Cell, w?: 480 | 960) => `/api/img/render/${c.renderId}?${new URLSearchParams({ ...(w && { w: String(w) }), ...(token && { b: token }) })}`;
  const garment = (d: Design) => `/api/img/design/${d.id}?${new URLSearchParams({ w: "480", ...(token && { b: token }) })}`;
  const lined = data.designs.find((d) => d.id === view);
  const cutSrc = (c: Cell) => `${img(c)}${token ? "&" : ""}cut`;
  // The picture opens on the chosen design, or on whichever has the most people in it.
  const standing = (d: Design) => (d.ruledOut ? 0 : data.members.filter((m) => canStand(cell(m.id, d.id))).length);
  const best = data.designs.reduce<Design | undefined>((a, d) => (standing(d) > (a ? standing(a) : 0) ? d : a), undefined);
  const usable = data.designs.filter((d) => !d.ruledOut);
  const feel = (m: string, d: string): Feeling | null => { const c = cell(m, d); return c.status === "done" ? (c.says?.verdict ?? "unasked") : null; };
  const people = data.members.map((m) => m.id);
  const suggest = org && !data.chosenDesignId ? fairestMix(people, usable.map((d) => d.id), feel) : null;
  const settled = Object.keys(data.chosenWear).length > 0
    ? describe(Object.fromEntries(people.filter((m) => cell(m, data.chosenWear[m] ?? data.chosenDesignId!).status === "done").map((m) => [m, data.chosenWear[m] ?? data.chosenDesignId!])), feel) : null;
  // A change of hers holds only while that preview still exists.
  const kept = Object.fromEntries(Object.entries(swapped).filter(([m, d]) => usable.some((x) => x.id === d) && feel(m, d)));
  const mix: Mix | null = settled ?? (suggest && describe({ ...suggest.wear, ...kept }, feel));
  const worn = [picked, data.chosenDesignId].map((id) => data.designs.find((d) => d.id === id)).find((d) => d && standing(d) > 1) ?? (best && standing(best) > 1 ? best : undefined);
  const showMix = mix && worn && usable.length > 1 && (picked === "mix" || (!picked && settled));
  const look: Look | null = showMix ? { kind: "mix", mix } : worn ? { kind: "one", design: worn } : null;
  const swap = (m: string) => {
    const can = usable.filter((d) => feel(m, d.id)).map((d) => d.id);
    const next = can[(can.indexOf(mix!.wear[m]!) + 1) % can.length];
    if (next) setSwapped({ ...kept, [m]: next });
  };
  const lineUp = (id: string) => {
    if (!worn) return setView(id);
    setPicked(id);
    document.getElementById("photo")?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  };
  const deciding = useRun();
  const choose = (d: Design) => {
    const against = data.members.filter((m) => cell(m.id, d.id).says?.verdict === "no").map((m) => m.name);
    if (against.length && !window.confirm(`${against.join(" and ")} told you privately they wouldn't wear this. Choose it anyway?`)) return;
    deciding.run(() => decideAction(groupId, d.id), refresh);
  };
  const chooseMix = (m: Mix) => {
    const names = data.members.filter((x) => m.against.includes(x.id)).map((x) => x.name);
    if (names.length && !window.confirm(`${names.join(" and ")} told you privately they wouldn't wear this. Choose it anyway?`)) return;
    deciding.run(() => decideAction(groupId, m.designs[0]!, m.wear), () => { setPicked(null); void refresh(); });
  };
  const anyReplay = Object.values(data.cells).some((c) => c.replayOf);

  if (data.designs.length === 0 || data.members.length === 0) {
    return (
      <div className="rounded-lg bg-cloth px-5 py-10">
        <h2>The board needs people and designs</h2>
        <p className="mt-1 max-w-prose text-soft">Each person gets a row and each design gets a column. The previews go where they meet.</p>
        {org && (
          <div className="mt-5 flex flex-wrap gap-3">
            {data.members.length === 0 && <Link className="btn btn-main" href={`/groups/${groupId}/people`}>Add people</Link>}
            {data.designs.length === 0 && <Link className="btn btn-main" href={`/groups/${groupId}/designs`}>Choose designs</Link>}
          </div>
        )}
      </div>
    );
  }

  return (
    <div>
      {data.demo && (
        <p className="mb-6 border-l-4 border-bottle bg-bottle/10 px-3 py-2 text-sm">
          <strong className="font-semibold">This is a demo.</strong> These five people don't exist: their photos are AI-generated and their answers are made up. The previews are real ones from the Clothsy try-on API.
          {org && " This copy is yours, so change anything you like. It can't spend credits."}
        </p>
      )}
      {org && <Controls groupId={groupId} data={data} org={org} done={done} refresh={refresh} />}
      {offline && <p role="status" className="mb-3 text-sm text-rust">Can't reach the server. Trying again.</p>}
      {anyReplay && (
        <p className="mb-4 border-l-4 border-marigold bg-marigold/10 px-3 py-2 text-sm">
          This is a replay. These previews were made earlier by the try-on API and are being shown again from storage.
        </p>
      )}

      {lined ? (
        <LineUp {...{ data, design: lined, cell, img, setView }} onOpen={(m) => setOpen({ member: m, design: lined.id })} />
      ) : (
        <>
        {look && (
          <Together {...{ data, cell, cutSrc, look, suggest }} setLook={setPicked}
            onOpen={(m) => setOpen({ member: m, design: look.kind === "one" ? look.design.id : (look.mix.wear[m] ?? look.mix.designs[0]!) })}
            onSwap={org && !data.chosenDesignId && usable.length > 1 ? swap : undefined}
            choose={org && (() => (look.kind === "mix" ? chooseMix(look.mix) : choose(look.design)))} choosing={deciding.pending} />
        )}
        {look && <h2 className="mb-4">One by one</h2>}
        <ErrorNote>{deciding.error}</ErrorNote>
        <Grid {...{ data, cell, img, garment, groupId, refresh, lineUp, choose, standing }} onOpen={(m, d) => setOpen({ member: m, design: d })} />
        </>
      )}

      {open && (
        <Viewer data={data} cell={cell} img={img} garment={garment} at={open} move={setOpen} close={() => setOpen(null)} />
      )}
    </div>
  );
}

// --- spend and queue ------------------------------------------------------------------------

function Controls({ groupId, data, org, done, refresh }: {
  groupId: string; data: BoardData; org: NonNullable<BoardData["organizer"]>; done: number; refresh: () => Promise<void>;
}) {
  const [confirming, setConfirming] = useState(false);
  const [order, setOrder] = useState<"design" | "member">("design");
  const { pending, error, run, clear } = useRun();
  const { credits } = org;
  // People who still need previews. She can leave some out and come back for them.
  const needing = data.members.filter((m) => org.missingBy[m.id]);
  const [skipped, setSkipped] = useState<string[]>([]);
  const chosen = needing.filter((m) => !skipped.includes(m.id));
  const all = org.missing;
  const missing = chosen.reduce((n, m) => n + org.missingBy[m.id]!, 0);
  const untried = needing.length > 2 && data.designs.length > 1 && done === 0;
  const short = missing > credits.available;
  const withPhoto = data.members.filter((m) => m.hasPhoto).length;
  const minutes = Math.max(1, Math.ceil((Math.ceil(missing / Math.max(1, org.maxStarts)) - 1) + 0.6));

  return (
    <section aria-label="Previews and credits" className="mb-6 rounded-lg border border-line p-4 sm:p-5">
      <dl className="grid grid-cols-3 gap-x-4 gap-y-1 sm:flex sm:gap-x-10">
        <Stat label="Photos in" value={`${withPhoto} of ${data.members.length}`} />
        <Stat label="Previews" value={`${done} of ${data.members.length * data.designs.length}`} />
        <Stat label="Credits used" value={`${credits.spent} of ${credits.budget}`} note={credits.held > 0 ? `${credits.held} on hold` : undefined} />
      </dl>

      {org.stopped && !org.demo && (
        <p role="status" className="mt-4 rounded-md bg-rust/10 px-3 py-2 text-rust">
          No new previews are starting. {org.stopped} {data.active > 0 && "Your queue is kept."}
        </p>
      )}

      {data.active > 0 && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <p role="status">
            <strong className="font-semibold">{plural(data.active, "preview")} to go.</strong>{" "}
            {!Object.values(data.cells).some((c) => c.replayOf) && (
              <span className="text-soft">Up to {org.maxStarts} start each minute, and each takes about half a minute.</span>
            )}
          </p>
          {Object.values(data.cells).some((c) => c.status === "queued") && (
            <button className="btn btn-small" disabled={pending} onClick={() => run(() => cancelAction(groupId), refresh)}>Stop the queue</button>
          )}
        </div>
      )}

      {all > 0 && !data.chosenDesignId && !org.demo && (
        confirming ? (
          <div className="mt-4 border-t border-line pt-4">
            {needing.length > 1 && (
              <fieldset className="mb-4">
                <legend className="mb-2 font-medium">Who to make them for</legend>
                <div className="flex flex-wrap gap-2">
                  {needing.map((m) => (
                    <label key={m.id} className="btn btn-small cursor-pointer has-checked:border-ink has-checked:bg-ink has-checked:text-white has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-rani">
                      <input type="checkbox" className="sr-only" checked={!skipped.includes(m.id)}
                        onChange={(e) => setSkipped(e.target.checked ? skipped.filter((x) => x !== m.id) : [...skipped, m.id])} />
                      {m.name}
                    </label>
                  ))}
                </div>
                {untried && (
                  <p className="hint mt-2">
                    <button type="button" className="link" onClick={() => setSkipped(needing.slice(2).map((m) => m.id))}>Start with two people</button>{" "}
                    to see each design worn, rule one out, and make the rest with fewer credits.
                  </p>
                )}
              </fieldset>
            )}
            <p className="font-medium" role="status">
              {plural(missing, "preview")} will use {plural(missing, "credit")}. You have {credits.available} left in this group's budget.
            </p>
            <p className="hint">Takes about {plural(minutes, "minute")}. A preview that fails gives its credit back.</p>
            {short ? (
              <RaiseBudget groupId={groupId} by={missing - credits.available} refresh={refresh} />
            ) : (
              <>
                <fieldset className="mt-3 flex flex-wrap gap-x-5 gap-y-1">
                  <legend className="sr-only">Which previews come first</legend>
                  {([["design", "Finish one design at a time"], ["member", "Finish one person at a time"]] as const).map(([v, label]) => (
                    <label key={v} className="flex min-h-9 items-center gap-2">
                      <input type="radio" name="order" className="size-4 accent-rani" checked={order === v} onChange={() => setOrder(v)} />
                      <span className="pt-0.5">{label}</span>
                    </label>
                  ))}
                </fieldset>
                <div className="mt-3 flex flex-wrap gap-3">
                  <button className="btn btn-main" disabled={pending || missing === 0}
                    onClick={() => run(() => enqueueAction(groupId, order, missing, chosen.map((m) => m.id)), () => { setConfirming(false); setSkipped([]); void refresh(); })}>
                    {pending ? "Starting" : `Use ${plural(missing, "credit")}`}
                  </button>
                  <button className="btn" onClick={() => { setConfirming(false); clear(); }}>Not yet</button>
                </div>
              </>
            )}
          </div>
        ) : (
          <button className="btn btn-main mt-4" onClick={() => setConfirming(true)}>
            Make {plural(all, "preview")} for {plural(all, "credit")}
          </button>
        )
      )}
      {withPhoto === 0 && (
        <p className="mt-4 text-soft">Nobody has sent a photo yet. <Link className="link" href={`/groups/${groupId}/people`}>Send their links</Link></p>
      )}
      {org.canReplay && (
        <p className="mt-3 text-sm text-soft">
          <button className="link" disabled={pending} onClick={() => run(() => replayAction(groupId), refresh)}>Replay the board</button>{" "}
          from stored previews. Uses no credits.
        </p>
      )}
      <ErrorNote>{error}</ErrorNote>
    </section>
  );
}

function Stat({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div>
      <dt className="text-sm text-soft">{label}</dt>
      <dd className="text-xl font-semibold tabular-nums">{value}{note && <span className="block text-sm font-normal text-soft sm:ml-2 sm:inline">{note}</span>}</dd>
    </div>
  );
}

function RaiseBudget({ groupId, by, refresh }: { groupId: string; by: number; refresh: () => Promise<void> }) {
  const { pending, error, run } = useRun();
  return (
    <div className="mt-3">
      <button className="btn" disabled={pending} onClick={() => run(() => raiseBudgetAction(groupId, by), refresh)}>
        Raise this group's budget by {plural(by, "credit")}
      </button>
      <p className="hint mt-2">Or take a design off the board.</p>
      <ErrorNote>{error}</ErrorNote>
    </div>
  );
}

// --- the grid -------------------------------------------------------------------------------

function Grid({ data, cell, img, garment, groupId, refresh, lineUp, choose, standing, onOpen }: {
  data: BoardData; cell: (m: string, d: string) => Cell; img: (c: Cell, w?: 480) => string; garment: (d: Design) => string;
  groupId: string; refresh: () => Promise<void>; lineUp: (d: string) => void; choose: (d: Design) => void; standing: (d: Design) => number;
  onOpen: (m: string, d: string) => void;
}) {
  const { pending, error, run } = useRun();
  const org = Boolean(data.organizer);
  const cols = { gridTemplateColumns: `repeat(${data.designs.length}, minmax(0, 1fr))` };
  const mixed = Object.keys(data.chosenWear).length > 0;
  const has = (m: string, d: string) => (data.chosenWear[m] ?? data.chosenDesignId) === d;
  const dim = (d: Design, m?: string) => ((data.chosenDesignId ? !(m ? has(m, d.id) : data.members.some((x) => has(x.id, d.id))) : d.ruledOut) ? "opacity-30 transition-opacity" : "transition-opacity");
  const said = (d: Design, v: "yes" | "no") => data.members.filter((m) => cell(m.id, d.id).says?.verdict === v).length;
  const doneIn = (d: Design) => data.members.filter((m) => cell(m.id, d.id).status === "done").length;

  return (
    <div className="max-w-3xl">
      <ErrorNote>{error}</ErrorNote>
      <div className="grid items-end gap-2 sm:gap-4 md:pl-36" style={cols}>
        {data.designs.map((d) => (
          <div key={d.id} className="flex h-full flex-col">
            <img src={garment(d)} alt="" className={`${dim(d)} h-24 w-full object-contain object-left-bottom sm:h-32`} />
            <h3 className="mt-2 text-sm leading-tight sm:text-base">{d.name}</h3>
            {d.price !== null && <p className="text-xs text-soft sm:text-sm">{rupees(d.price)}{d.sample && " (sample)"}</p>}
            {d.refused && <p className="text-xs text-rust">Not available for try-on</p>}
            {d.ruledOut && <p className="text-xs text-soft sm:text-sm">Ruled out</p>}
            {said(d, "yes") + said(d, "no") > 0 && <p className="text-xs sm:text-sm">{said(d, "yes") > 0 && `${said(d, "yes")} would wear it`}{said(d, "yes") > 0 && said(d, "no") > 0 && ", "}{said(d, "no") > 0 && <strong className="font-semibold text-rust">{said(d, "no")} wouldn't{said(d, "yes") === 0 && " wear it"}</strong>}</p>}
            <div className="mt-auto pt-2">
              {data.chosenDesignId && data.members.some((m) => has(m.id, d.id)) ? (
                <p className="flex min-h-9 items-center text-sm font-semibold text-bottle">Chosen{mixed && ` for ${data.members.filter((m) => has(m.id, d.id)).length}`}</p>
              ) : doneIn(d) > 0 && !d.ruledOut && (standing(d) > 1 || data.designs.every((x) => standing(x) < 2)) && (
                <button className="btn btn-small w-full px-1" onClick={() => lineUp(d.id)}>
                  <span className="sm:hidden">Together</span><span className="hidden sm:inline">See them together</span>
                </button>
              )}
              {org && !data.chosenDesignId && data.designs.length > 1 && (d.ruledOut || doneIn(d) > 0) && (
                <button className="min-h-9 w-full text-sm text-soft underline underline-offset-2 hover:text-ink" disabled={pending}
                  onClick={() => run(() => ruleOutAction(groupId, d.id, !d.ruledOut), refresh)}>{d.ruledOut ? "Bring back" : "Rule out"}<span className="sr-only"> {d.name}</span></button>
              )}
            </div>
          </div>
        ))}
      </div>

      <ul className="mt-4 space-y-5 md:space-y-4">
        {data.members.map((m) => (
          <li key={m.id} className="md:flex md:items-start">
            <div className="mb-1 flex items-baseline gap-2 md:mb-0 md:block md:w-36 md:shrink-0 md:pr-3">
              <h3 className="break-words">{m.name}</h3>
              {!m.hasPhoto && <p className="text-sm text-soft">No photo yet</p>}
            </div>
            <div className="grid flex-1 gap-2 sm:gap-4" style={cols}>
              {data.designs.map((d) => (
                <div key={d.id} className={`min-w-0 ${dim(d, m.id)}`}>
                  <CellBox cell={cell(m.id, d.id)} person={m} design={d} src={img(cell(m.id, d.id), 480)} onOpen={() => onOpen(m.id, d.id)}
                    retry={org && !data.chosenDesignId && !d.ruledOut ? (id) => run(() => retryAction(groupId, id), refresh) : undefined} busy={pending} />
                </div>
              ))}
            </div>
          </li>
        ))}
      </ul>

      {org && doneInAny(data, doneIn) && (
        <div className="sticky bottom-0 mt-6 border-t border-line bg-white/95 py-3 md:pl-36">
          {data.chosenDesignId ? (
            <div className="flex flex-wrap gap-3">
              <Link className="btn btn-main" href={`/groups/${groupId}/order`}>{data.status === "ordered" ? "See the order sheet" : "Make the order sheet"}</Link>
              <button className="btn" disabled={pending} onClick={() => run(() => reopenAction(groupId), refresh)}>Change the choice</button>
            </div>
          ) : (
            <div className="grid gap-2 sm:gap-4" style={cols}>
              {data.designs.map((d) => (
                <button key={d.id} className="btn btn-main btn-small px-1 leading-tight" disabled={pending || d.ruledOut || doneIn(d) === 0} aria-label={`Choose ${d.name}`}
                  onClick={() => choose(d)}>
                  <span className="sm:hidden">Choose</span><span className="hidden sm:inline">Choose this design</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
const doneInAny = (data: BoardData, doneIn: (d: Design) => number) => data.designs.some((d) => doneIn(d) > 0);

const LABEL = "AI-generated try-on";
const altText = (p: Person, d: Design) => `AI-generated preview of ${p.name} wearing the ${d.name}`;

function CellBox({ cell, person, design, src, onOpen, retry, busy }: {
  cell: Cell; person: Person; design: Design; src: string; onOpen: () => void; retry?: (id: string) => void; busy: boolean;
}) {
  const box = "stage flex aspect-[4/5] w-full flex-col items-center justify-center gap-1 overflow-hidden px-1.5 text-center text-xs leading-snug sm:text-sm";
  if (cell.status === "done") {
    return (
      <figure>
        <button className="stage block aspect-[4/5] w-full overflow-hidden" onClick={onOpen}>
          <img key={cell.renderId} src={src} alt={altText(person, design)} className="land size-full object-cover object-top" />
        </button>
        <figcaption className="mt-0.5 text-[0.7rem] leading-tight text-soft sm:text-xs">{LABEL}</figcaption>
        {cell.looksOff && <p className="mt-1 text-xs leading-snug sm:text-sm">The colour looks off. Compare it with the garment.</p>}
        {cell.says && (
          <p className={`mt-1 break-words text-xs leading-snug sm:text-sm ${cell.says.verdict === "no" ? "font-medium text-rust" : "text-bottle"}`}>
            {cell.says.verdict === "no" ? "Wouldn't wear it" : "Would wear it"}{cell.says.note && <span className="block font-normal text-ink">“{cell.says.note}”</span>}
          </p>
        )}
      </figure>
    );
  }
  if (cell.status === "rendering") return <div className={`${box} rendering`}><span className="font-medium">Making it</span></div>;
  if (cell.status === "queued") {
    return <div className={`${box} text-soft`}><span className="text-lg font-semibold tabular-nums text-ink">{cell.queuePosition}</span>in the queue</div>;
  }
  if (cell.status === "failed") {
    return (
      <div className={`${box} border-2 border-rust/50 !bg-white`}>
        <strong className="text-rust">Didn't work</strong>
        {cell.message && <span className="hidden sm:block">{cell.message}</span>}
        {retry && cell.renderId && (cell.retry === "resume" || cell.retry === "new") && (
          <button className="btn btn-small mt-1 min-h-9 px-2 text-xs" disabled={busy} onClick={() => retry(cell.renderId!)}>
            {cell.retry === "resume" ? "Try again, free" : "Try again, 1 credit"}
          </button>
        )}
      </div>
    );
  }
  if (cell.status === "expired") return <div className={`${box} text-soft`}>Deleted after 30 days</div>;
  if (design.ruledOut) return <div className={`${box} border border-dashed border-line !bg-white text-soft`}>Not made</div>;
  return <div className={`${box} border border-dashed border-[#bdb6c2] !bg-white text-soft`}>{person.hasPhoto ? "Not made yet" : "Waiting for a photo"}</div>;
}

// --- everyone side by side in one design ----------------------------------------------------

function LineUp({ data, design, cell, img, setView, onOpen }: {
  data: BoardData; design: Design; cell: (m: string, d: string) => Cell; img: (c: Cell, w?: 480) => string;
  setView: (d: string | null) => void; onOpen: (m: string) => void;
}) {
  const shown = data.members.filter((m) => cell(m.id, design.id).status === "done");
  const rest = data.members.length - shown.length;
  return (
    <section aria-labelledby="lineup">
      <div className="flex flex-wrap items-center gap-2">
        <button className="btn btn-small" onClick={() => setView(null)}>Back to the board</button>
        {data.designs.filter((d) => data.members.some((m) => cell(m.id, d.id).status === "done")).map((d) => (
          <button key={d.id} className={`btn btn-small ${d.id === design.id ? "border-ink bg-ink text-white hover:bg-ink" : ""}`}
            aria-pressed={d.id === design.id} onClick={() => setView(d.id)}>{d.name}</button>
        ))}
      </div>
      <h2 id="lineup" className="mt-5 font-display text-2xl">Everyone in the {design.name.toLowerCase()}</h2>
      {/* No gaps: this is how they will stand in the photograph. */}
      <ul className="stage mt-3 flex overflow-x-auto">
        {shown.map((m) => (
          <li key={m.id} className="min-w-28 flex-1 basis-0">
            <button className="block aspect-[1/2] w-full overflow-hidden" onClick={() => onOpen(m.id)}>
              <img src={img(cell(m.id, design.id), 480)} alt={altText(m, design)} className="size-full object-cover object-top" />
            </button>
            <p className="truncate bg-white pr-2 pt-1 text-sm font-medium">{m.name}</p>
          </li>
        ))}
      </ul>
      <p className="hint mt-2">
        AI-generated try-ons. Each was made on its own, so heights are not to scale.
        {rest > 0 && ` ${plural(rest, "person has", "people have")} no preview in this design yet.`}
      </p>
    </section>
  );
}

// --- one preview, full size -----------------------------------------------------------------

function Viewer({ data, cell, img, garment, at, move, close }: {
  garment: (d: Design) => string;
  data: BoardData; cell: (m: string, d: string) => Cell; img: (c: Cell, w?: 960) => string;
  at: { member: string; design: string }; move: (to: { member: string; design: string }) => void; close: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  const person = data.members.find((m) => m.id === at.member);
  const design = data.designs.find((d) => d.id === at.design);
  const c = cell(at.member, at.design);
  // The same person in the other designs, then the same design on the others.
  const people = data.members.filter((m) => cell(m.id, at.design).status === "done");
  const i = people.findIndex((m) => m.id === at.member);
  const step = (by: number) => {
    const next = people[(i + by + people.length) % people.length];
    if (next) move({ member: next.id, design: at.design });
  };
  const gone = !person || !design || c.status !== "done";
  useEffect(() => { if (gone) close(); }, [gone, close]);
  if (gone) return null;
  return (
    <dialog ref={ref} onClose={close} onClick={(e) => e.target === ref.current && ref.current?.close()} aria-label={altText(person, design)}
      onKeyDown={(e) => { if (e.key === "ArrowRight") step(1); if (e.key === "ArrowLeft") step(-1); }}
      className="max-h-[94dvh] w-[min(94vw,34rem)] rounded-lg p-0 backdrop:bg-ink/75">
      <div className="flex items-center justify-between gap-3 px-4 py-2">
        <div>
          <p className="font-semibold">{person.name}</p>
          <p className="text-sm text-soft">{design.name}</p>
        </div>
        <button className="btn btn-small" onClick={() => ref.current?.close()}>Close</button>
      </div>
      <div className="stage relative">
        <img src={img(c, 960)} alt={altText(person, design)} className="max-h-[62dvh] w-full object-contain" />
        <img src={garment(design)} alt={`The real ${design.name}, to compare`} className="absolute bottom-2 right-2 w-[22%] border-2 border-white" />
      </div>
      {c.looksOff && <p className="bg-marigold/15 px-4 py-2">Very little of the garment's own colour is in this preview. The try-on may have gone wrong.</p>}
      <div className="px-4 pb-4 pt-2">
        <p className="text-sm text-soft">
          {LABEL}. It shows drape and colour, not how a size fits.
          {c.replayOf && ` Made on ${new Date(c.replayOf).toLocaleDateString("en-IN", { day: "numeric", month: "long", timeZone: "Asia/Kolkata" })} and replayed from storage.`}
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          {data.designs.length > 1 && data.designs.filter((d) => cell(at.member, d.id).status === "done").map((d) => (
            <button key={d.id} className={`btn btn-small ${d.id === at.design ? "border-ink bg-ink text-white hover:bg-ink" : ""}`} aria-pressed={d.id === at.design}
              onClick={() => move({ member: at.member, design: d.id })}>{d.name}</button>
          ))}
        </div>
        {people.length > 1 && (
          <div className="mt-3 flex justify-between gap-2">
            <button className="btn btn-small" onClick={() => step(-1)}>Previous person</button>
            <button className="btn btn-small" onClick={() => step(1)}>Next person</button>
          </div>
        )}
      </div>
    </dialog>
  );
}
