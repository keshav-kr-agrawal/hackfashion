/** An error whose message is written for the person using the app. */
export class UserError extends Error {
  override name = "UserError";
}

/**
 * What a retry of a failed cell does.
 * - resume: the try-on may exist at Clothsy, so the same key is used again. Costs nothing more.
 * - new: that try-on is over and was refunded. A retry is a new try-on and a new credit.
 * - none: retrying the same inputs cannot work.
 */
export type RetryKind = "resume" | "new" | "none";

const FAILURES: Record<string, { text: string; retry: RetryKind }> = {
  PERSON_PHOTO_REJECTED: { text: "The photo must show one adult, clearly. Ask for a new photo.", retry: "none" },
  IMAGE_REJECTED: { text: "One of the two images can't be used for a try-on.", retry: "new" },
  GARMENT_REJECTED: { text: "This design isn't available for try-on.", retry: "none" },
  RESULT_COPY_FAILED: { text: "The preview was made but couldn't be saved here.", retry: "resume" },
  TRYON_TIMEOUT: { text: "The preview is taking too long.", retry: "resume" },
  START_UNCONFIRMED: { text: "The connection dropped while starting this preview.", retry: "resume" },
  TRYON_FAILED: { text: "The try-on didn't finish.", retry: "new" },
  NO_RECORDING: { text: "Nothing is stored to replay for this cell.", retry: "none" },
};

export function describeFailure(code: string | null): { text: string; retry: RetryKind } {
  return FAILURES[code ?? ""] ?? { text: "The try-on couldn't be started.", retry: "new" };
}
