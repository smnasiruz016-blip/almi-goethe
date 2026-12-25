"use client";

// RR-482 round 3 · text that carries the 48-hour offer (the AlmiCELPIP way, almi-celpip #32). The home page is static, so this asks
// /api/me (the same one request the header makes, useSignedIn) and shows the trial words only once the answer is "signed out".
// Signed in, or before the answer, the same text is shown without the trial clause ("$15/month. Cancel anytime.").
import { useSignedIn } from "@/components/useSignedIn";
import { trialTextFor } from "@/lib/billing/trial-text";

export function TrialText({ children }: { children: string }) {
  const signedIn = useSignedIn();
  return <>{trialTextFor(signedIn, children)}</>;
}
