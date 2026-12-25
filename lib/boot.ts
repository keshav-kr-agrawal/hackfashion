import { publishConsentTexts } from "./consent";
import { db } from "./db";
import { Worker } from "./engine/worker";
import { env } from "./env";
import { assertStorageConfigured } from "./storage";

const holder = globalThis as unknown as { __ejWorker?: Worker };

export async function boot() {
  if (holder.__ejWorker) return;
  void env.appSecret; // a missing or short secret should stop the boot, not the first request
  assertStorageConfigured();
  await publishConsentTexts(db());
  const worker = (holder.__ejWorker = new Worker().start());
  console.log(`[worker] ${worker.id} started${env.demoMode ? " in demo mode: replays only, no API calls" : ""}`);
  if (!env.clothsyKey && !env.demoMode) console.warn("[worker] CLOTHSY_API_KEY is not set, so new previews can't be made.");
  const bye = () => void worker.stop().catch(() => {}).finally(() => process.exit(0));
  process.once("SIGTERM", bye);
  process.once("SIGINT", bye);
}

export const workerRunning = () => Boolean(holder.__ejWorker);
