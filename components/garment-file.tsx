"use client";

import { useState } from "react";
import { shrinkPhoto } from "@/lib/shrink";

export function GarmentFile() {
  const [note, setNote] = useState<string>();
  return (
    <div className="sm:col-span-2">
      <label className="label" htmlFor="garment">Garment photo</label>
      <input id="garment" name="garment" type="file" accept="image/*" required className="block w-full text-sm file:mr-3 file:min-h-11 file:cursor-pointer file:rounded-md file:border file:border-solid file:border-line file:bg-white file:px-4 file:font-medium"
        onChange={async (e) => {
          const input = e.currentTarget;
          const file = input.files?.[0];
          if (!file) return;
          try {
            const small = await shrinkPhoto(file);
            const swap = new DataTransfer();
            swap.items.add(new File([small], "garment.jpg", { type: "image/jpeg" }));
            input.files = swap.files;
            setNote(undefined);
          } catch (err) {
            input.value = "";
            setNote((err as Error).message);
          }
        }} />
      <p role="alert" className="text-sm text-rust">{note}</p>
    </div>
  );
}
