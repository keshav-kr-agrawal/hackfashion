import type { Q } from "./db";

/**
 * Photos and previews are deleted this long after they arrive. It is part of the wording below,
 * so it can't be an environment variable: change both together, under a new version.
 */
export const RETENTION_DAYS = 30;

/** Never edit a published version. Add a new one and point CONSENT_VERSION at it. */
const TEXTS: Record<string, string> = {
  "2026-12-25": [
    "I am 18 or older and I am the person in this photo.",
    "I agree that Ek Jaisa sends my photo to Clothsy AI, a virtual try-on service, to make AI-generated previews of me in the outfits this group is choosing between.",
    "The organizer can see my photo. The organizer, anyone they share the board with, and the shop that gets the order can see my previews.",
    `Ek Jaisa deletes my photo and previews after ${RETENTION_DAYS} days, or as soon as I ask using this link. Clothsy AI deletes its copy of the photo within 35 days.`,
    "A record that I agreed is kept after that.",
  ].join("\n"),
};

export const CONSENT_VERSION = "2026-12-25";
export const CONSENT_WORDING = TEXTS[CONSENT_VERSION]!;

export async function publishConsentTexts(q: Q) {
  for (const [version, wording] of Object.entries(TEXTS)) {
    await q`insert into consent_text (version, wording) values (${version}, ${wording}) on conflict do nothing`;
    const [row] = await q<{ wording: string }[]>`select wording from consent_text where version = ${version}`;
    if (row!.wording !== wording) {
      throw new Error(`Consent text ${version} was edited after publishing. Add a new version instead.`);
    }
  }
}
