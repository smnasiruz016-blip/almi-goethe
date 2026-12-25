// RR-482 round 3 · a signed-in learner never sees "Try free for 48 hours" (owner, 20 Dec), the AlmiCELPIP way (almi-celpip #32).
// The offer lines stay the owner's own words (OFFER_LINE in ./offer.ts); for someone signed in, or before /api/me has answered,
// the trial clause is taken out and the price remains:
//   "Try free for 48 hours, no card. Then $15/month. Cancel anytime."  →  "$15/month. Cancel anytime."
export const TRIAL_PHRASES = ["Try free for 48 hours", "try free for 48 hours", "Free for 48 hours", "free 48 hours"] as const;

export function withoutTrial(text: string): string {
  return text
    .replace(/\s*[—–-]\s*try free for 48 hours, no card\.\s+Then\s+\$15\/month/g, ". $$15/month")
    .replace(/(Try|try) free for 48 hours, no card\.\s+Then\s+\$15\/month/g, "$$15/month")
    .replace(/Free for 48 hours, no card\.\s+Then\s+\$15\/month/g, "$$15/month")
    .replace(/; the free 48 hours also include one AI-scored Schreiben and one AI-scored Sprechen,/g, ",")
    .replace(/(Try|try) free for 48 hours(, no card)?[.,]?\s*/g, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

/** what a page shows: the trial words only once /api/me has said "signed out" (signedIn === false) */
export function trialTextFor(signedIn: boolean | null, text: string): string {
  return signedIn === false ? text : withoutTrial(text);
}
