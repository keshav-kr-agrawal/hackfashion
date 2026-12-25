import { workerRunning } from "@/lib/boot";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await db()`select 1`;
    return Response.json({ ok: true, worker: workerRunning() });
  } catch {
    return Response.json({ ok: false }, { status: 503 });
  }
}
