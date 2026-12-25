/** Runs once when the server boots. The queue worker lives in this process: see lib/engine/worker.ts. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { boot } = await import("./lib/boot");
  await boot();
}
