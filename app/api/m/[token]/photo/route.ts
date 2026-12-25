import { clientIp, throttle } from "@/lib/auth";
import { UserError } from "@/lib/errors";
import { acceptPhoto } from "@/lib/groups";
import { MAX_UPLOAD_BYTES } from "@/lib/images";

/** A route, not a server action, so the page can show real upload progress. */
export async function POST(req: Request, { params }: { params: Promise<{ token: string }> }) {
  try {
    const ip = await clientIp();
    throttle(`photo:${ip}`, 30, 10 * 60_000);
    if (Number(req.headers.get("content-length") ?? 0) > MAX_UPLOAD_BYTES + 100_000) throw new UserError("That image is larger than 4 MB.");
    const form = await req.formData();
    const file = form.get("photo");
    if (!(file instanceof File)) throw new UserError("Choose a photo first.");
    await acceptPhoto((await params).token, {
      version: String(form.get("version") ?? ""),
      agreed: form.get("agreed") === "yes",
      bytes: new Uint8Array(await file.arrayBuffer()),
      ip,
      userAgent: req.headers.get("user-agent"),
    });
    return Response.json({ ok: true });
  } catch (e) {
    if (e instanceof UserError) return Response.json({ error: e.message }, { status: 400 });
    console.error("[photo]", e);
    return Response.json({ error: "Your photo didn't go through. Try again." }, { status: 500 });
  }
}
