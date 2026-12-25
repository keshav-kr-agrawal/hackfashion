import type { Q } from "./db";

/**
 * Photos and previews are deleted this long after they arrive. It is part of the wording below,
 * so it can't be an environment variable: change both together, under a new version.
 */
export const RETENTION_DAYS = 30;

/** Never edit a published version. Add a new one and point CURRENT at it. */
const TEXTS: Record<string, string> = {
  "2026-12-25-en": [
    "I am 18 or older and I am the person in this photo.",
    "I agree that Ek Jaisa sends my photo to Clothsy AI, a virtual try-on service, to make AI-generated previews of me in the outfits this group is choosing between.",
    "The organizer can see my photo. The organizer, anyone they share the board with, and the shop that gets the order can see my previews, alone or next to the others in the group.",
    `Ek Jaisa deletes my photo and previews after ${RETENTION_DAYS} days, or as soon as I ask using this link. Clothsy AI deletes its copy of the photo within 35 days. If someone saved or forwarded a picture, Ek Jaisa can't delete that copy.`,
    "A record that I agreed is kept after that.",
  ].join("\n"),
  "2026-12-25-hi": [
    "मेरी उम्र 18 साल या उससे ज़्यादा है और इस फ़ोटो में मैं ही हूँ।",
    "मेरी सहमति है कि Ek Jaisa मेरी फ़ोटो Clothsy AI को भेजे, जो कपड़े पहनाकर दिखाने वाली सेवा है, ताकि इस ग्रुप के चुने हुए कपड़ों में AI से मेरी तस्वीरें बनाई जा सकें।",
    "आयोजक मेरी फ़ोटो देख सकते हैं। आयोजक, जिनके साथ वे बोर्ड साझा करें, और जिस दुकान को ऑर्डर मिले, वे AI से बनी मेरी तस्वीरें देख सकते हैं, अकेले या ग्रुप के बाकी लोगों के साथ।",
    `Ek Jaisa मेरी फ़ोटो और AI से बनी तस्वीरें ${RETENTION_DAYS} दिन बाद हटा देता है, या इस लिंक से मेरे कहते ही। Clothsy AI अपने पास की फ़ोटो 35 दिन के अंदर हटा देता है। अगर किसी ने तस्वीर सेव या फ़ॉरवर्ड कर दी हो, तो वह कॉपी Ek Jaisa नहीं हटा सकता।`,
    "मेरी सहमति का रिकॉर्ड उसके बाद भी रखा जाता है।",
  ].join("\n"),
};

export type Lang = "en" | "hi";
const CURRENT: Record<Lang, string> = { en: "2026-12-25-en", hi: "2026-12-25-hi" };

export const consentFor = (lang: Lang) => ({ version: CURRENT[lang], wording: TEXTS[CURRENT[lang]]! });
/** The words behind a version somebody just agreed to, or null when it isn't a current one. */
export const currentConsent = (version: string): string | null =>
  Object.values(CURRENT).includes(version) ? TEXTS[version]! : null;

export async function publishConsentTexts(q: Q) {
  for (const [version, wording] of Object.entries(TEXTS)) {
    await q`insert into consent_text (version, wording) values (${version}, ${wording}) on conflict do nothing`;
    const [row] = await q<{ wording: string }[]>`select wording from consent_text where version = ${version}`;
    if (row!.wording !== wording) {
      throw new Error(`Consent text ${version} was edited after publishing. Add a new version instead.`);
    }
  }
}
