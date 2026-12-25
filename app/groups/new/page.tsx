import type { Metadata } from "next";
import { createGroupAction } from "@/app/actions";
import { Footer, Header } from "@/components/chrome";
import { RosterFields } from "@/components/roster-fields";
import { ActionForm, Submit } from "@/components/ui";
import { requireOrganizer } from "@/lib/auth";
import { env } from "@/lib/env";

export const metadata: Metadata = { title: "New group" };

export default async function NewGroup() {
  const me = await requireOrganizer();
  return (
    <>
      <Header me={me} />
      <main className="page max-w-2xl pt-8">
        <h1>New group</h1>
        <ActionForm action={createGroupAction} className="mt-6 space-y-7">
          <div className="grid gap-4 sm:grid-cols-[1fr_12rem]">
            <div>
              <label className="label" htmlFor="name">What is it for?</label>
              <input className="field" id="name" name="name" required maxLength={120} placeholder="Ananya's sangeet" autoComplete="off" />
            </div>
            <div>
              <label className="label" htmlFor="date">Date (optional)</label>
              <input className="field" id="date" name="date" type="date" />
            </div>
          </div>
          <fieldset>
            <legend className="text-lg font-semibold">Who is wearing it?</legend>
            <p className="hint mb-3">Only names are needed. Sizes go on the order sheet, and numbers let you send links on WhatsApp. Everyone must be 18 or older.</p>
            <RosterFields />
          </fieldset>
          <div>
            <label className="label" htmlFor="budget">Credit budget</label>
            <input className="field max-w-28" id="budget" name="budget" type="number" inputMode="numeric" min={1} max={env.creditBudget} defaultValue={env.creditBudget} required aria-describedby="budget-hint" />
            <p className="hint mt-1" id="budget-hint">One preview is one credit. Six people in three designs is 18. This group can't go over the number you set.</p>
          </div>
          <Submit busy="Creating">Create group</Submit>
        </ActionForm>
      </main>
      <Footer />
    </>
  );
}
