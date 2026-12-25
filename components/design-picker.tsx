"use client";

import { useState } from "react";
import { toggleDesignAction } from "@/app/actions";
import { rupees } from "@/lib/format";
import { ErrorNote, useRun } from "./ui";

interface Item { id: string; name: string; price: number | null; fabric: string | null; sample: boolean; chosen: boolean; refused: boolean; rendered: number }

export function DesignPicker({ groupId, designs, full, closed }: { groupId: string; designs: Item[]; full: boolean; closed: boolean }) {
  const { pending, error, run } = useRun();
  const [at, setAt] = useState<string>();
  return (
    <>
      <ErrorNote>{error}</ErrorNote>
      <ul className="mt-5 grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-3 lg:grid-cols-4">
        {designs.map((d) => (
          <li key={d.id} className="flex flex-col">
            <img src={`/api/img/design/${d.id}?w=480`} alt={d.name} loading="lazy"
              className={`aspect-square w-full object-contain object-bottom ${d.chosen ? "border-b-4 border-rani" : "border-b-4 border-transparent"} ${d.refused ? "opacity-40" : ""}`} />
            <h2 className="mt-2 text-base">{d.name}</h2>
            <p className="text-sm text-soft">{d.fabric}</p>
            {d.price !== null && <p className="text-sm">{rupees(d.price)}{d.sample && <span className="text-soft"> (sample price)</span>}</p>}
            <p className="mb-2 text-sm text-soft">{d.refused ? "The try-on service refused this one" : d.rendered === 0 ? "Not tried on anyone yet" : `Tried on ${d.rendered} ${d.rendered === 1 ? "time" : "times"}`}</p>
            {!d.refused && !closed && (
              <button className={`btn btn-small mt-auto ${d.chosen ? "" : full ? "" : "btn-main"}`} aria-pressed={d.chosen}
                disabled={(pending && at === d.id) || (full && !d.chosen)}
                onClick={() => { setAt(d.id); run(() => toggleDesignAction(groupId, d.id, !d.chosen)); }}>
                {d.chosen ? "Take off the board" : "Put on the board"}
              </button>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}
