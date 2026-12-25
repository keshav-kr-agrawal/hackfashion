"use client";

import { withdrawAction } from "@/app/actions";
import { ActionButton } from "./ui";

export function Withdraw({ token, days }: { token: string; days: number }) {
  return (
    <section className="mt-10 border-t border-line pt-5">
      <h2>Changed your mind?</h2>
      <p className="mb-3 mt-1 text-soft">Your photo and previews are deleted after {days} days anyway. Keep this link if you may want them gone sooner.</p>
      <ActionButton action={() => withdrawAction(token)} confirm="Delete your photo and every preview of you? This can't be undone.">Delete my photo and previews</ActionButton>
    </section>
  );
}
