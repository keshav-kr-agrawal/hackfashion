"use client";

import { withdrawAction } from "@/app/actions";
import type { Lang } from "@/lib/consent";
import { memberText } from "@/lib/member-text";
import { ActionButton } from "./ui";

export function Withdraw({ token, days, lang }: { token: string; days: number; lang: Lang }) {
  const t = memberText(lang);
  return (
    <section className="mt-10 border-t border-line pt-5">
      <h2>{t.mindTitle}</h2>
      <p className="mb-3 mt-1 text-soft">{t.mindBody(days)}</p>
      <ActionButton action={() => withdrawAction(token)} confirm={t.mindSure}>{t.mindDo}</ActionButton>
    </section>
  );
}
