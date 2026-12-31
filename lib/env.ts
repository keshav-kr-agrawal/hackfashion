function int(name: string, fallback: number): number {
  const raw = process.env[name];
  if (raw === undefined || raw === "") return fallback;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 0) throw new Error(`${name} must be a whole number, got "${raw}"`);
  return n;
}

function required(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`${name} is not set. See .env.example.`);
  return v;
}

/** Read lazily so `next build` works without secrets and tests can change values. */
export const env = {
  get databaseUrl() { return required("DATABASE_URL"); },
  get appSecret() {
    const s = required("APP_SECRET");
    if (s.length < 32) throw new Error("APP_SECRET must be at least 32 characters.");
    return s;
  },
  /** Render tells the app its own address, so nobody has to type it in after the first deploy. */
  get baseUrl() { return (process.env.APP_BASE_URL || process.env.RENDER_EXTERNAL_URL || "http://localhost:3000").replace(/\/+$/, ""); },
  get signupCode() { return process.env.SIGNUP_CODE || null; },
  get clothsyKey() { return process.env.CLOTHSY_API_KEY || null; },
  get clothsyBaseUrl() { return process.env.CLOTHSY_BASE_URL || undefined; },
  /** Whole-app ceiling, across every group. */
  get creditBudget() { return int("CREDIT_BUDGET", 20); },
  get maxStartsPerMinute() { return int("QUEUE_MAX_STARTS_PER_MINUTE", 12); },
  /**
   * The vendor docs disagree: the errors page says 600 polls a minute per account, the
   * endpoint page and the SDK say 60. Stay under the lower one.
   */
  get maxPollsPerMinute() { return int("QUEUE_MAX_POLLS_PER_MINUTE", 55); },
  get maxUploadsPerMinute() { return int("QUEUE_MAX_UPLOADS_PER_MINUTE", 28); },
  /** A finished board anyone may look at, linked from the front page. */
  get exampleBoardUrl() { return process.env.EXAMPLE_BOARD_URL || null; },
  /** No call to Clothsy leaves the process. Only replays of stored renders run. */
  get demoMode() { return process.env.DEMO_MODE === "true" || process.env.DEMO_MODE === "1"; },
  /** How long one replayed cell takes to land. */
  get replayMs() { return int("REPLAY_RENDER_MS", 5000); },
  get pollMs() { return int("QUEUE_POLL_MS", 2500); },
  get retryBaseMs() { return int("QUEUE_RETRY_BASE_MS", 1000); },
  get renderDeadlineMs() { return int("QUEUE_RENDER_DEADLINE_MS", 5 * 60_000); },
};
