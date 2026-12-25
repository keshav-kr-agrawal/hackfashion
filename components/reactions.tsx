"use client";

import { useState } from "react";
import { reactAction } from "@/app/actions";
import type { Lang } from "@/lib/consent";
import type { OwnPreview } from "@/lib/groups";
import { memberText } from "@/lib/member-text";
import { ErrorNote, useRun } from "./ui";

/** A member's own previews, and a private yes or no about each. */
export function Reactions({ token, lang, previews, closed }: { token: string; lang: Lang; previews: OwnPreview[]; closed: boolean }) {
  return (
    <ul className="mt-6 space-y-10">
      {previews.map((p) => <One key={p.renderId} {...{ token, lang, closed, p }} />)}
    </ul>
  );
}

function One({ token, lang, p, closed }: { token: string; lang: Lang; p: OwnPreview; closed: boolean }) {
  const t = memberText(lang);
  const { pending, error, run } = useRun();
  const [verdict, setVerdict] = useState(p.verdict);
  const [note, setNote] = useState(p.note ?? "");
  const [done, setDone] = useState("");
  const say = (v: "yes" | "no", message: string) => run(() => reactAction(token, p.designId, v, note), () => { setVerdict(v); setDone(message); });
  return (
    <li>
      <h2 lang="en">{p.design}</h2>
      {p.chosen && <p className="font-medium text-bottle">{t.chosen}</p>}
      <img src={`/api/img/render/${p.renderId}?w=960&m=${token}`} alt={`${p.design}. ${t.ai}`} className="stage mt-2 max-h-[70dvh] w-full object-contain" />
      <p className="hint mt-1">{t.ai}</p>
      <div className="mt-3 grid grid-cols-2 gap-3">
        {(["yes", "no"] as const).map((v) => (
          <button key={v} className={`btn min-h-12 text-lg ${verdict === v ? "border-ink bg-ink text-white hover:bg-ink" : ""}`} aria-pressed={verdict === v} disabled={pending || closed} onClick={() => say(v, t.saved)}>{v === "yes" ? t.yes : t.no}</button>
        ))}
      </div>
      {verdict && !closed && (
        <form className="mt-3" onSubmit={(e) => { e.preventDefault(); say(verdict, t.noteDone); }}>
          <label className="label" htmlFor={`n-${p.designId}`}>{t.noteLabel}</label>
          <div className="flex gap-2">
            <input className="field" id={`n-${p.designId}`} value={note} maxLength={140} placeholder={t.noteHint} onChange={(e) => setNote(e.target.value)} />
            <button className="btn shrink-0" disabled={pending}>{t.noteSend}</button>
          </div>
        </form>
      )}
      <p role="status" className="mt-2 text-bottle">{!pending && !error && done}</p>
      <ErrorNote>{error}</ErrorNote>
    </li>
  );
}
