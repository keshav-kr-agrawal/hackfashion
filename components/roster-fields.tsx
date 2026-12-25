"use client";

import { useRef, useState } from "react";

/** Rows of name, size and phone. Enter in a name moves on to the next row. */
export function RosterFields() {
  const [rows, setRows] = useState([0, 1, 2, 3, 4, 5]);
  const box = useRef<HTMLDivElement>(null);
  const names = () => Array.from(box.current!.querySelectorAll<HTMLInputElement>('[name="memberName"]'));
  const add = () => {
    setRows((r) => [...r, Math.max(-1, ...r) + 1]);
    setTimeout(() => names().at(-1)?.focus());
  };
  return (
    <div ref={box}>
      <div aria-hidden className="mb-1 hidden grid-cols-[1fr_6rem_12rem] gap-2 text-sm font-medium sm:grid">
        <span>Name</span><span>Size</span><span>WhatsApp number</span>
      </div>
      <div className="space-y-4 sm:space-y-2">
        {rows.map((id, i) => (
          <div key={id} role="group" aria-label={`Person ${i + 1}`} className="grid grid-cols-[6rem_1fr] gap-2 sm:grid-cols-[1fr_6rem_12rem]">
            <input name="memberName" className="field col-span-2 sm:col-span-1" placeholder={`Person ${i + 1}`} aria-label="Name" maxLength={60} autoComplete="off"
              onKeyDown={(e) => {
                if (e.key !== "Enter") return;
                e.preventDefault();
                const next = names()[i + 1];
                if (next) next.focus();
                else add();
              }} />
            <input name="memberSize" className="field" placeholder="Size" aria-label="Size, optional" maxLength={20} autoComplete="off" />
            <input name="memberPhone" className="field" placeholder="WhatsApp" aria-label="WhatsApp number, optional" type="tel" maxLength={20} autoComplete="off" />
          </div>
        ))}
      </div>
      <button type="button" className="btn btn-small mt-3" onClick={add} disabled={rows.length >= 30}>Add another person</button>
    </div>
  );
}
