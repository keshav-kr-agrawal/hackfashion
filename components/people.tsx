"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { addMemberAction, reissueInviteAction, removeMemberAction, updateMemberAction } from "@/app/actions";
import { CopyButton, ErrorNote, useRun } from "./ui";

export interface Row {
  id: string; name: string; size: string; phone: string; hasPhoto: boolean; rejected: boolean; expired: boolean; used: boolean; url: string | null;
  /** Previews they can look at on their link, and how many they have answered about. */
  previews: number; answered: number;
}

export function People({ groupId, groupName, organizer, rows, closed }: {
  groupId: string; groupName: string; organizer: string; rows: Row[]; closed: boolean;
}) {
  const router = useRouter();
  const waiting = rows.filter((r) => !r.hasPhoto || r.rejected).length;
  // Photos arrive from other phones while this page is open.
  useEffect(() => {
    if (!waiting || closed) return;
    const t = setInterval(() => document.visibilityState === "visible" && router.refresh(), 8000);
    return () => clearInterval(t);
  }, [waiting, closed, router]);

  return (
    <div className="max-w-3xl">
      {rows.length > 0 && (
        <p className="mb-4 text-lg">
          {waiting === 0
            ? <>Every photo is in. <Link className="link" href={`/groups/${groupId}`}>Go to the board</Link></>
            : <>{rows.length - waiting} of {rows.length} photos are in. Send each person their own link.</>}
        </p>
      )}
      <ul className="divide-y divide-line border-y border-line">
        {rows.map((r) => <PersonRow key={r.id} {...{ groupId, groupName, organizer, closed }} row={r} />)}
      </ul>
      <AddPerson groupId={groupId} first={rows.length === 0} />
    </div>
  );
}

function PersonRow({ groupId, groupName, organizer, row, closed }: { groupId: string; groupName: string; organizer: string; row: Row; closed: boolean }) {
  const [editing, setEditing] = useState(false);
  const { pending, error, run } = useRun();
  const linkLive = !closed && row.url && !row.expired && !row.used;
  const message = `Hi ${row.name}, we're choosing the outfit for ${groupName}. Please add one full-length photo here so we can see it on you: ${row.url} This link is only for you. ${organizer}`;

  const ask = `Hi ${row.name}, here is how you look in the outfits for ${groupName}. Would you wear them? ${row.url} Only I can see your answer. ${organizer}`;
  const canAsk = !closed && row.url && row.previews > 0 && row.used;

  if (editing) {
    return (
      <li className="py-4">
        <PersonForm initial={row} pending={pending} submit="Save" cancel={() => setEditing(false)}
          onSubmit={(m) => run(() => updateMemberAction(groupId, row.id, m), () => setEditing(false))} />
        <ErrorNote>{error}</ErrorNote>
      </li>
    );
  }
  return (
    <li className="flex gap-4 py-4">
      <div className="stage flex h-20 w-16 shrink-0 items-center justify-center overflow-hidden text-center text-xs text-soft">
        {row.hasPhoto ? <img src={`/api/img/photo/${row.id}?w=480`} alt={`Photo ${row.name} sent`} className="size-full object-cover object-top" /> : "No photo"}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline gap-x-3">
          <h2 className="break-words text-lg">{row.name}</h2>
          <span className="text-soft">{row.size ? `Size ${row.size}` : "No size"}</span>
        </div>
        <p className={row.rejected ? "text-rust" : "text-soft"}>
          {row.rejected ? "The try-on service couldn't use this photo. Ask for one that shows just them, full length."
            : row.hasPhoto ? (linkLive ? "Photo is in. Their link lets them replace it." : "Photo is in") : row.expired ? "Their link has expired" : "Waiting for their photo"}
          {row.previews > 0 && (row.answered >= row.previews ? ". They've answered about every design." : row.answered > 0 ? `. They've answered about ${row.answered} of ${row.previews} designs.` : ". They haven't said what they think yet.")}
        </p>
        <div className="mt-2 flex flex-wrap gap-2">
          {linkLive && (
            <>
              <a className="btn btn-main btn-small" target="_blank" rel="noreferrer" href={`https://wa.me/${row.phone}?text=${encodeURIComponent(message)}`}>
                {row.rejected ? "Ask again on WhatsApp" : "Send on WhatsApp"}
              </a>
              <CopyButton className="btn btn-small" text={row.url!}>Copy link</CopyButton>
            </>
          )}
          {canAsk && (
            <>
              <a className="btn btn-small" target="_blank" rel="noreferrer" href={`https://wa.me/${row.phone}?text=${encodeURIComponent(ask)}`}>Ask what they think</a>
              <CopyButton className="btn btn-small" text={row.url!}>Copy link</CopyButton>
            </>
          )}
          {!closed && (row.expired || row.used) && (
            <button className="btn btn-small" disabled={pending} onClick={() => run(() => reissueInviteAction(groupId, row.id))}>
              {row.hasPhoto ? "Let them change the photo" : "Make a new link"}
            </button>
          )}
          <button className="btn btn-small" onClick={() => setEditing(true)}>Edit<span className="sr-only"> {row.name}</span></button>
          <button className="btn btn-small" disabled={pending} onClick={() =>
            window.confirm(`Remove ${row.name}? Their photo and previews are deleted now and can't be brought back. Credits already spent are not returned.`) &&
            run(() => removeMemberAction(groupId, row.id))}>Remove<span className="sr-only"> {row.name}</span></button>
        </div>
        <ErrorNote>{error}</ErrorNote>
      </div>
    </li>
  );
}

function AddPerson({ groupId, first }: { groupId: string; first: boolean }) {
  const { pending, error, run } = useRun();
  const [n, setN] = useState(0);
  return (
    <section className="mt-6">
      <h2 className="mb-3">{first ? "Who is wearing it?" : "Add someone"}</h2>
      <PersonForm key={n} pending={pending} submit="Add" onSubmit={(m) => run(() => addMemberAction(groupId, m), () => setN(n + 1))} />
      <ErrorNote>{error}</ErrorNote>
    </section>
  );
}

function PersonForm({ initial, submit, pending, onSubmit, cancel }: {
  initial?: { name: string; size: string; phone: string }; submit: string; pending: boolean;
  onSubmit: (m: { name: string; size: string; phone: string }) => void; cancel?: () => void;
}) {
  return (
    <form className="grid grid-cols-[6rem_1fr] items-end gap-2 sm:grid-cols-[1fr_6rem_11rem_auto]"
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        onSubmit({ name: String(f.get("name")), size: String(f.get("size")), phone: String(f.get("phone")) });
      }}>
      <label className="col-span-2 sm:col-span-1"><span className="label">Name</span>
        <input className="field" name="name" required maxLength={60} defaultValue={initial?.name} autoComplete="off" /></label>
      <label><span className="label">Size</span>
        <input className="field" name="size" maxLength={20} defaultValue={initial?.size} autoComplete="off" /></label>
      <label><span className="label">WhatsApp number</span>
        <input className="field" name="phone" type="tel" maxLength={20} defaultValue={initial?.phone} autoComplete="off" /></label>
      <div className="col-span-2 flex gap-2 sm:col-span-1">
        <button className="btn" disabled={pending}>{submit}</button>
        {cancel && <button type="button" className="btn" onClick={cancel}>Cancel</button>}
      </div>
    </form>
  );
}
