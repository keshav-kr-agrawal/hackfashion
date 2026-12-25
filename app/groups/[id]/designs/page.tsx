import Link from "next/link";
import { notFound } from "next/navigation";
import { uploadDesignAction } from "@/app/actions";
import { DesignPicker } from "@/components/design-picker";
import { GarmentFile } from "@/components/garment-file";
import { ActionForm, Submit } from "@/components/ui";
import { requireOrganizer } from "@/lib/auth";
import { listDesigns, MAX_DESIGNS } from "@/lib/designs";
import { people } from "@/lib/format";
import { listMembers, ownGroup } from "@/lib/groups";

export default async function DesignsPage({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireOrganizer();
  const g = await ownGroup(me.id, (await params).id);
  if (!g) notFound();
  const [designs, members] = await Promise.all([listDesigns(me.id, g.id), listMembers(g.id)]);
  const chosen = designs.filter((d) => d.chosen).length;
  const closed = ["decided", "ordered"].includes(g.status);
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-lg" role="status">
          {chosen === 0 ? `Choose up to ${MAX_DESIGNS} to compare.` : `${chosen} of ${MAX_DESIGNS} chosen. ${people(members.length)} in ${chosen === 1 ? "it" : "each"} is ${members.length * chosen} ${members.length * chosen === 1 ? "credit" : "credits"}.`}
        </p>
        {chosen > 0 && <Link className="btn btn-main" href={`/groups/${g.id}`}>Go to the board</Link>}
      </div>
      {closed && <p className="mt-2 text-soft">You've already chosen a design for this group. To compare again, change the choice on the board.</p>}
      <DesignPicker groupId={g.id} full={chosen >= MAX_DESIGNS} closed={closed}
        designs={designs.map((d) => ({ id: d.id, name: d.name, price: d.price_inr, fabric: d.fabric_note, sample: d.slug !== null, chosen: d.chosen, refused: d.status === "rejected_by_api", rendered: d.rendered }))} />

      <section className="mt-12 max-w-2xl border-t border-line pt-6">
        <h2>Add your own design</h2>
        <p className="mt-1 text-soft">Use a photo of one garment laid flat on a plain background. Photos of a model, layered outfits and busy backgrounds often come out wrong or get refused.</p>
        <ActionForm action={uploadDesignAction.bind(null, g.id)} className="mt-5 grid gap-4 sm:grid-cols-2">
          <GarmentFile />
          <div>
            <label className="label" htmlFor="d-name">Name</label>
            <input className="field" id="d-name" name="name" required maxLength={80} placeholder="Shop design 14" />
          </div>
          <div>
            <label className="label" htmlFor="d-title">What kind of garment is it?</label>
            <input className="field" id="d-title" name="title" required maxLength={120} placeholder="Long red cotton kurta" aria-describedby="d-title-hint" />
          </div>
          <p className="hint -mt-2 sm:col-span-2" id="d-title-hint">Describe the garment plainly. The try-on uses these words to place it.</p>
          <div>
            <label className="label" htmlFor="d-price">Price each, in rupees (optional)</label>
            <input className="field" id="d-price" name="price" inputMode="numeric" pattern="[0-9]*" maxLength={7} />
          </div>
          <div>
            <label className="label" htmlFor="d-fabric">Fabric (optional)</label>
            <input className="field" id="d-fabric" name="fabric" maxLength={80} />
          </div>
          <label className="flex items-start gap-3 sm:col-span-2">
            <input type="checkbox" name="rights" required className="mt-1 size-5 shrink-0 accent-rani" />
            <span>I have the right to use this image.</span>
          </label>
          <div><Submit busy="Adding" className="btn">Add design</Submit></div>
        </ActionForm>
      </section>
    </>
  );
}
